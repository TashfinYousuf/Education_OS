# backend/app/services/email_service.py
"""
EducationOS Production Email Orchestrator, Compliance, Suppression & Webhook Processor.

Responsibilities:
1. Authoritative Template Rendering & Category Separation (Transactional vs Promotional).
2. Explicit Opt-In Marketing Consent & RFC 8058 One-Click Unsubscribe Management
   (Resend Topic: EducationOS Offers & Updates | ID: 0c0c35df-f976-4b17-b3ff-0f13138fcd83).
3. Permanent Hard-Bounce & Spam Complaint Suppression Ledger.
4. Deterministic Idempotency Enforcement on NotificationOutbox.
5. Exponential Backoff + Jitter Retry & Permanent Failure Dead-Lettering.
6. Cryptographically Verified Resend Webhook Processing (Svix HMAC-SHA256).
7. Secure Background Dispatch via FastAPI BackgroundTasks + OutboxWorkerDaemon fallback.
"""
from __future__ import annotations

import base64
import datetime
import hashlib
import hmac
import json
import logging
import os
import random
import re
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

from fastapi import BackgroundTasks
from sqlalchemy import inspect as sa_inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal, engine
from app.models.audit import AuditLog
from app.models.billing import BillingWebhookEvent
from app.models.notification import NotificationOutbox
from app.services.email_providers import (
    EmailAttachment,
    EmailCategory,
    EmailMessage,
    EmailSendResult,
    ResendEmailProvider,
    SmtpEmailProvider,
    MockEmailProvider,
    is_synthetic_internal_email,
    resolve_reply_to_for_category,
    resolve_sender_for_category,
    sanitize_recipient_email,
)
from app.services.email_templates import render_email_template
from app.services.invoice_pdf import InvoicePDFService, UnconfirmedPaymentError

logger = logging.getLogger("educationos.email.service")

EMAIL_IDEMPOTENCY_NAMESPACE = uuid.UUID("6ba7b810-9dad-11d1-80b4-00c04fd430c8")
DEFAULT_OFFERS_TOPIC_ID = "0c0c35df-f976-4b17-b3ff-0f13138fcd83"
DEFAULT_OFFERS_TOPIC_NAME = "EducationOS Offers & Updates"

_TOKEN_REDACT_RE = re.compile(r"(token=|otp=|verification code is\s+)\S+", re.IGNORECASE)


class ConsentRequiredError(PermissionError):
    """Raised when attempting to send promotional email without explicit opt-in consent."""


class SuppressedRecipientError(ValueError):
    """Raised or signaled when recipient is suppressed due to hard bounce or complaint."""


def hash_email_identifier(email: str) -> str:
    clean = (email or "").strip().lower()
    return hashlib.sha256(clean.encode("utf-8")).hexdigest()


def redact_sensitive_text(text: str) -> str:
    """Scrubs tokens/OTPs from text before writing to diagnostic logs or metadata."""
    if not text:
        return ""
    return _TOKEN_REDACT_RE.sub(r"\1[REDACTED]", text)


def _has_table(db: Session, table_name: str) -> bool:
    try:
        bind = db.get_bind()
        if not bind:
            return False
        return table_name in sa_inspect(bind).get_table_names()
    except Exception:
        return False


def _is_sqlite(db: Session) -> bool:
    try:
        bind = db.get_bind()
        return bool(bind and bind.dialect.name == "sqlite")
    except Exception:
        return False


def _utc_now() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


def compute_backoff_seconds(retry_count: int) -> float:
    """Exponential backoff (60s, 180s, 540s, 1620s capped) with up to 25% jitter."""
    base_schedule = [60, 180, 540, 1620]
    idx = min(max(0, retry_count - 1), len(base_schedule) - 1)
    base = float(base_schedule[idx])
    jitter = random.uniform(0.0, 0.25 * base)
    return round(base + jitter, 2)


def get_offers_topic_id() -> str:
    return (getattr(settings, "RESEND_TOPIC_OFFERS_ID", None) or DEFAULT_OFFERS_TOPIC_ID).strip()


def generate_unsubscribe_token(email: str, topic_id: Optional[str] = None) -> str:
    """Creates a stateless HMAC-SHA256 signed token for one-click unsubscribe."""
    clean_email = sanitize_recipient_email(email)
    tid = (topic_id or get_offers_topic_id()).strip()
    payload_dict = {
        "e": clean_email,
        "t": tid,
        "iat": int(_utc_now().timestamp()),
    }
    raw = json.dumps(payload_dict, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64_payload = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(settings.SECRET_KEY.encode("utf-8"), b64_payload.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64_payload}.{sig}"


def verify_unsubscribe_token(token: str) -> Tuple[str, str]:
    """Verifies signed unsubscribe token and returns (email, topic_id)."""
    if not token or "." not in token:
        raise ValueError("Invalid unsubscribe token format.")
    b64_part, sig_part = token.strip().rsplit(".", 1)
    expected_sig = hmac.new(
        settings.SECRET_KEY.encode("utf-8"), b64_part.encode("ascii"), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(expected_sig, sig_part.lower()):
        raise ValueError("Unsubscribe token cryptographic signature invalid.")

    padded = b64_part + "=" * ((4 - len(b64_part) % 4) % 4)
    data = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
    email = sanitize_recipient_email(data["e"])
    topic_id = str(data.get("t") or get_offers_topic_id())
    return email, topic_id


def build_unsubscribe_url(email: str, topic_id: Optional[str] = None) -> str:
    base = (getattr(settings, "APP_PUBLIC_URL", None) or os.getenv("APP_PUBLIC_URL") or "https://educationos.vercel.app").rstrip("/")
    tok = generate_unsubscribe_token(email, topic_id)
    return f"{base}/api/v1/email/unsubscribe?token={tok}"


class EmailComplianceService:
    """
    Manages bounce/complaint suppression and explicit promotional topic consent
    using existing append-only audit_logs without requiring production DB schema changes.
    """

    @staticmethod
    def _write_global_audit(
        db: Session,
        tenant_id: str,
        actor_id: str,
        action_type: str,
        target_entity: str,
        payload: Dict[str, Any],
        risk_level: str = "Low",
    ) -> None:
        if not _has_table(db, "audit_logs"):
            return

        now = _utc_now()
        enriched_payload = dict(payload or {})
        enriched_payload.setdefault("seq_ns", time.time_ns())

        # If inside an RLS-locked PostgreSQL tenant session writing a global record,
        # use an auxiliary global session so RLS does not block cross-tenant suppression state.
        use_aux = (not _is_sqlite(db)) and bool(db.info.get("tenant_id")) and tenant_id == "global"
        if use_aux:
            aux = SessionLocal()
            try:
                aux.add(AuditLog(
                    tenant_id=tenant_id,
                    timestamp=now,
                    actor_id=actor_id,
                    action_type=action_type,
                    target_entity=target_entity,
                    event_payload=enriched_payload,
                    risk_level=risk_level,
                ))
                aux.commit()
            finally:
                aux.close()
        else:
            db.add(AuditLog(
                tenant_id=tenant_id,
                timestamp=now,
                actor_id=actor_id,
                action_type=action_type,
                target_entity=target_entity,
                event_payload=enriched_payload,
                risk_level=risk_level,
            ))

    @staticmethod
    def _latest_global_audit(
        db: Session,
        action_type: str,
        target_entity: str,
    ) -> Optional[AuditLog]:
        if not _has_table(db, "audit_logs"):
            return None

        def _pick_latest(rows: List[AuditLog]) -> Optional[AuditLog]:
            if not rows:
                return None
            def _sort_key(r: AuditLog):
                payload = r.event_payload if isinstance(r.event_payload, dict) else {}
                seq_ns = int(payload.get("seq_ns") or 0)
                ts = r.timestamp
                if ts and ts.tzinfo is None:
                    ts = ts.replace(tzinfo=datetime.timezone.utc)
                ts_val = ts.timestamp() if ts else 0.0
                return (ts_val, seq_ns)
            return max(rows, key=_sort_key)

        use_aux = (not _is_sqlite(db)) and bool(db.info.get("tenant_id"))
        if use_aux:
            aux = SessionLocal()
            try:
                rows = (
                    aux.query(AuditLog)
                    .filter(
                        AuditLog.action_type == action_type,
                        AuditLog.target_entity == target_entity,
                    )
                    .all()
                )
                return _pick_latest(rows)
            finally:
                aux.close()
        rows = (
            db.query(AuditLog)
            .filter(
                AuditLog.action_type == action_type,
                AuditLog.target_entity == target_entity,
            )
            .all()
        )
        return _pick_latest(rows)

    @classmethod
    def record_suppression(
        cls,
        db: Session,
        email: str,
        reason: str,
        provider_event_id: Optional[str] = None,
        tenant_id: str = "global",
    ) -> None:
        clean_email = sanitize_recipient_email(email)
        e_hash = hash_email_identifier(clean_email)
        now_iso = _utc_now().isoformat()
        cls._write_global_audit(
            db=db,
            tenant_id=str(tenant_id or "global"),
            actor_id="resend_webhook",
            action_type="email.suppression",
            target_entity=f"email:{e_hash}",
            payload={
                "email_hash": e_hash,
                "active": True,
                "reason": reason,
                "provider_event_id": provider_event_id,
                "recorded_at": now_iso,
            },
            risk_level="Medium",
        )

    @classmethod
    def is_suppressed(cls, db: Session, email: str) -> Tuple[bool, Optional[str]]:
        try:
            clean_email = sanitize_recipient_email(email)
        except ValueError:
            return False, None
        e_hash = hash_email_identifier(clean_email)
        latest = cls._latest_global_audit(db, "email.suppression", f"email:{e_hash}")
        if latest and isinstance(latest.event_payload, dict) and latest.event_payload.get("active"):
            return True, str(latest.event_payload.get("reason") or "suppressed")
        return False, None

    @classmethod
    def record_marketing_opt_in(
        cls,
        db: Session,
        email: str,
        source: str,
        tenant_id: str = "global",
        actor_id: str = "user",
        topic_id: Optional[str] = None,
        sync_provider: bool = True,
    ) -> Dict[str, Any]:
        clean_email = sanitize_recipient_email(email)
        tid = (topic_id or get_offers_topic_id()).strip()
        e_hash = hash_email_identifier(clean_email)
        now_iso = _utc_now().isoformat()

        payload = {
            "email_hash": e_hash,
            "topic_id": tid,
            "topic_name": DEFAULT_OFFERS_TOPIC_NAME,
            "opted_in": True,
            "consent_timestamp": now_iso,
            "source": (source or "explicit_opt_in").strip()[:100],
        }
        cls._write_global_audit(
            db=db,
            tenant_id=str(tenant_id or "global"),
            actor_id=str(actor_id or "user"),
            action_type="email.marketing_consent",
            target_entity=f"topic:{tid}:email:{e_hash}",
            payload=payload,
            risk_level="Low",
        )
        db.commit()

        sync_res = {"synced": False}
        if sync_provider:
            resend = ResendEmailProvider()
            if resend.is_configured():
                sync_res = resend.sync_contact_topic(clean_email, tid, opt_in=True)

        return {
            "status": "OPTED_IN",
            "topic_id": tid,
            "topic_name": DEFAULT_OFFERS_TOPIC_NAME,
            "consent_timestamp": now_iso,
            "source": payload["source"],
            "provider_sync": sync_res,
        }

    @classmethod
    def unsubscribe_marketing(
        cls,
        db: Session,
        email: str,
        source: str = "unsubscribe_link",
        tenant_id: str = "global",
        actor_id: str = "recipient",
        topic_id: Optional[str] = None,
        sync_provider: bool = True,
    ) -> Dict[str, Any]:
        clean_email = sanitize_recipient_email(email)
        tid = (topic_id or get_offers_topic_id()).strip()
        e_hash = hash_email_identifier(clean_email)
        now_iso = _utc_now().isoformat()

        payload = {
            "email_hash": e_hash,
            "topic_id": tid,
            "topic_name": DEFAULT_OFFERS_TOPIC_NAME,
            "opted_in": False,
            "unsubscribed_at": now_iso,
            "source": (source or "unsubscribe_link").strip()[:100],
        }
        cls._write_global_audit(
            db=db,
            tenant_id=str(tenant_id or "global"),
            actor_id=str(actor_id or "recipient"),
            action_type="email.marketing_consent",
            target_entity=f"topic:{tid}:email:{e_hash}",
            payload=payload,
            risk_level="Low",
        )
        db.commit()

        sync_res = {"synced": False}
        if sync_provider:
            resend = ResendEmailProvider()
            if resend.is_configured():
                sync_res = resend.sync_contact_topic(clean_email, tid, opt_in=False)

        return {
            "status": "UNSUBSCRIBED",
            "topic_id": tid,
            "topic_name": DEFAULT_OFFERS_TOPIC_NAME,
            "unsubscribed_at": now_iso,
            "provider_sync": sync_res,
        }

    @classmethod
    def has_marketing_consent(cls, db: Session, email: str, topic_id: Optional[str] = None) -> bool:
        try:
            clean_email = sanitize_recipient_email(email)
        except ValueError:
            return False
        tid = (topic_id or get_offers_topic_id()).strip()
        e_hash = hash_email_identifier(clean_email)
        latest = cls._latest_global_audit(db, "email.marketing_consent", f"topic:{tid}:email:{e_hash}")
        return bool(latest and isinstance(latest.event_payload, dict) and latest.event_payload.get("opted_in") is True)


def deterministic_outbox_id(tenant_id: str, idempotency_key: str) -> uuid.UUID:
    return uuid.uuid5(EMAIL_IDEMPOTENCY_NAMESPACE, f"{tenant_id}:{idempotency_key}")


def enqueue_templated_email(
    db: Session,
    *,
    tenant_id: str,
    to_email: str,
    template_key: str,
    context: Optional[Dict[str, Any]] = None,
    idempotency_key: Optional[str] = None,
    attachment_spec: Optional[Dict[str, Any]] = None,
    topic_id: Optional[str] = None,
    skip_synthetic: bool = True,
    max_retries: int = 4,
    commit: bool = False,
) -> Optional[NotificationOutbox]:
    """
    Validates recipient, consent (for promotional), suppression, and renders the
    template before atomically enqueueing into NotificationOutbox.

    Uses deterministic UUIDv5 primary key on NotificationOutbox when idempotency_key
    is supplied so duplicate events (retries, double webhooks) cannot create duplicates.
    """
    raw_to = (to_email or "").strip().lower()
    if not raw_to:
        return None
    if skip_synthetic and is_synthetic_internal_email(raw_to):
        logger.info("Email skipped for synthetic internal address domain.")
        return None

    clean_to = sanitize_recipient_email(raw_to)
    ctx = dict(context or {})

    # Render template first so category & sender identity are enforced strictly
    if template_key == "promotional_offer":
        effective_topic = (topic_id or get_offers_topic_id()).strip()
        if not EmailComplianceService.has_marketing_consent(db, clean_to, effective_topic):
            raise ConsentRequiredError(
                f"Recipient has not explicitly opted in to topic '{effective_topic}'."
            )
        ctx.setdefault("topic_name", DEFAULT_OFFERS_TOPIC_NAME)
        ctx.setdefault("unsubscribe_url", build_unsubscribe_url(clean_to, effective_topic))

    rendered = render_email_template(template_key, ctx)

    suppressed, sup_reason = EmailComplianceService.is_suppressed(db, clean_to)
    if suppressed:
        logger.warning("Email enqueue blocked due to suppression reason=%s", sup_reason)
        raise SuppressedRecipientError(f"Recipient suppressed due to {sup_reason}.")

    tid = str(tenant_id)
    resolved_idemp = idempotency_key or f"{template_key}:{uuid.uuid4()}"
    outbox_id = deterministic_outbox_id(tid, resolved_idemp)

    existing = db.query(NotificationOutbox).filter(NotificationOutbox.id == outbox_id).first()
    if existing:
        return existing

    headers: Dict[str, str] = {"X-Entity-Ref-ID": str(outbox_id)}
    if rendered.category == EmailCategory.PROMOTIONAL:
        unsub_url = ctx.get("unsubscribe_url") or build_unsubscribe_url(clean_to, topic_id)
        headers["List-Unsubscribe"] = f"<{unsub_url}>"
        headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"

    meta: Dict[str, Any] = {
        "idempotency_key": resolved_idemp,
        "template_key": rendered.template_key,
        "resend_alias": rendered.resend_alias,
        "template_variables": rendered.template_variables,
        "category": rendered.category.value,
        "from_email": rendered.from_email,
        "reply_to": rendered.reply_to,
        "headers": headers,
        "text_body": rendered.text_body,
        "tags": {
            "category": rendered.category.value.lower(),
            "template": rendered.resend_alias or rendered.template_key,
            "tenant_id": tid[:32],
        },
        "attempts": [],
        "delivery_events": [],
    }
    if attachment_spec:
        meta["attachment_spec"] = attachment_spec
    if rendered.category == EmailCategory.PROMOTIONAL:
        meta["topic_id"] = (topic_id or get_offers_topic_id()).strip()

    item = NotificationOutbox(
        id=outbox_id,
        tenant_id=tid,
        channel="EMAIL",
        recipient=clean_to,
        subject=rendered.subject[:255],
        body=rendered.html_body,
        status="PENDING",
        retry_count=0,
        max_retries=max_retries,
        metadata_payload=meta,
    )
    try:
        with db.begin_nested():
            db.add(item)
            db.flush()
    except IntegrityError:
        existing_race = db.query(NotificationOutbox).filter(NotificationOutbox.id == outbox_id).first()
        if existing_race:
            return existing_race
        raise

    if commit:
        db.commit()
        db.refresh(item)
    return item


def _resolve_active_provider():
    """Selects active email provider from runtime environment."""
    from app.services import communication_providers
    # Respect active monkeypatched singleton in tests if provider override/mock applies
    override = os.getenv("EMAIL_PROVIDER", "").strip().lower()
    resend_key = os.getenv("RESEND_API_KEY", "").strip()
    if override == "resend" or (not override and resend_key):
        return ResendEmailProvider(api_key=resend_key)
    if override == "mock" or (not override and not resend_key and os.getenv("ALLOW_MOCK_EMAIL", "false").lower() in ("true", "1")):
        return MockEmailProvider()
    if override == "smtp" or (os.getenv("SMTP_HOST") and os.getenv("SMTP_USER") and os.getenv("SMTP_PASSWORD")):
        return SmtpEmailProvider()
    # Fall back to existing communication_providers.email_provider if custom/brevo
    return communication_providers.email_provider


def _build_dynamic_attachments(db: Session, item: NotificationOutbox) -> List[EmailAttachment]:
    meta = item.metadata_payload if isinstance(item.metadata_payload, dict) else {}
    spec = meta.get("attachment_spec")
    if not isinstance(spec, dict):
        return []

    kind = spec.get("kind")
    if kind == "saas_billing_invoice":
        inv_id = uuid.UUID(str(spec["invoice_id"]))
        pdf_bytes, filename, asset_meta = InvoicePDFService.generate_for_billing_invoice(
            db=db,
            tenant_id=item.tenant_id,
            invoice_id=inv_id,
            payment_reference=spec.get("payment_reference"),
        )
        new_meta = dict(meta)
        new_meta["invoice_metadata"] = asset_meta
        item.metadata_payload = new_meta
        return [EmailAttachment(filename=filename, content_bytes=pdf_bytes, content_type="application/pdf")]

    if kind == "student_fee_receipt":
        pay_id = uuid.UUID(str(spec["payment_id"]))
        pdf_bytes, filename, asset_meta = InvoicePDFService.generate_for_fee_payment(
            db=db,
            tenant_id=item.tenant_id,
            payment_id=pay_id,
        )
        new_meta = dict(meta)
        new_meta["invoice_metadata"] = asset_meta
        item.metadata_payload = new_meta
        return [EmailAttachment(filename=filename, content_bytes=pdf_bytes, content_type="application/pdf")]

    return []


def dispatch_email_outbox_item(db: Session, outbox_item_id: Any) -> EmailSendResult:
    """
    Dispatches an EMAIL NotificationOutbox row with:
    - Idempotent terminal state check
    - Pre-send suppression check
    - Authoritative PDF invoice generation/attachment
    - Permanent vs transient error handling (exponential backoff + jitter)
    - Send attempt & provider message ID persistence
    """
    item = db.query(NotificationOutbox).filter(NotificationOutbox.id == outbox_item_id).first()
    if not item:
        raise ValueError(f"NotificationOutbox item {outbox_item_id} not found.")

    if item.status in ("SENT", "DELIVERED", "BOUNCED", "COMPLAINED", "DEAD_LETTER", "SUPPRESSED"):
        return EmailSendResult(
            delivered=(item.status in ("SENT", "DELIVERED")),
            status=item.status,
            provider=item.provider or "unknown",
            recipient=item.recipient,
            message_id=item.provider_message_id,
            error=item.error_message,
        )

    now = _utc_now()
    now_iso = now.isoformat()
    meta = dict(item.metadata_payload) if isinstance(item.metadata_payload, dict) else {}

    # 1. Suppression check (hard bounces / complaints)
    suppressed, sup_reason = EmailComplianceService.is_suppressed(db, item.recipient)
    if suppressed:
        item.status = "SUPPRESSED"
        item.next_retry_at = None
        item.error_message = f"Recipient suppressed ({sup_reason})"
        attempts = list(meta.get("attempts") or [])
        attempts.append({"at": now_iso, "status": "SUPPRESSED", "reason": sup_reason})
        meta["attempts"] = attempts[-10:]
        item.metadata_payload = meta
        db.commit()
        return EmailSendResult(
            delivered=False,
            status="SUPPRESSED",
            provider="compliance_guard",
            recipient=item.recipient,
            error=item.error_message,
            is_permanent=True,
            dispatched_at=now_iso,
        )

    # 2. Authoritative attachment resolution (blocks unconfirmed payments!)
    try:
        attachments = _build_dynamic_attachments(db, item)
        # Re-read meta in case _build_dynamic_attachments enriched invoice_metadata
        meta = dict(item.metadata_payload) if isinstance(item.metadata_payload, dict) else {}
    except UnconfirmedPaymentError as unconf_err:
        item.status = "DEAD_LETTER"
        item.next_retry_at = None
        item.error_message = str(unconf_err)
        db.commit()
        return EmailSendResult(
            delivered=False,
            status="PERMANENT_FAILURE",
            provider="invoice_guard",
            recipient=item.recipient,
            error=str(unconf_err),
            is_permanent=True,
            dispatched_at=now_iso,
        )

    cat_raw = str(meta.get("category") or EmailCategory.TRANSACTIONAL.value).upper()
    try:
        category = EmailCategory(cat_raw)
    except ValueError:
        category = EmailCategory.TRANSACTIONAL

    from_email = meta.get("from_email") or resolve_sender_for_category(category)
    reply_to = meta.get("reply_to") or resolve_reply_to_for_category(category)
    msg = EmailMessage(
        to_email=item.recipient,
        from_email=from_email,
        reply_to=reply_to,
        subject=item.subject or "Notification from EducationOS",
        html_body=item.body,
        text_body=meta.get("text_body"),
        category=category,
        template_alias=meta.get("resend_alias"),
        template_variables=meta.get("template_variables") or {},
        idempotency_key=meta.get("idempotency_key") or str(item.id),
        headers=meta.get("headers") or {},
        attachments=attachments,
        tags=meta.get("tags") or {},
    )

    provider = _resolve_active_provider()
    # Support both new BaseEmailProvider.send and legacy EmailProvider.send_email
    if hasattr(provider, "send"):
        send_res: EmailSendResult = provider.send(msg)
    else:
        legacy_res = provider.send_email(
            to_email=msg.to_email,
            subject=msg.subject,
            html_body=msg.html_body,
            text_body=msg.text_body,
        )
        send_res = EmailSendResult(
            delivered=legacy_res.delivered,
            status=legacy_res.status,
            provider=legacy_res.provider,
            recipient=legacy_res.recipient,
            message_id=legacy_res.message_id,
            error=legacy_res.error,
            is_permanent=False,
            dispatched_at=legacy_res.dispatched_at,
        )

    item.provider = send_res.provider
    attempts = list(meta.get("attempts") or [])
    attempts.append({
        "attempt": item.retry_count + 1,
        "at": now_iso,
        "provider": send_res.provider,
        "status": send_res.status,
        "message_id": send_res.message_id,
        "is_permanent": send_res.is_permanent,
    })
    meta["attempts"] = attempts[-10:]
    item.metadata_payload = meta

    if send_res.delivered:
        item.status = "SENT"
        item.provider_message_id = send_res.message_id
        item.sent_at = now
        item.error_message = None
        item.next_retry_at = None
    else:
        item.retry_count += 1
        item.error_message = redact_sensitive_text(send_res.error or "Delivery failed")[:500]
        if send_res.is_permanent or item.retry_count >= item.max_retries:
            item.status = "DEAD_LETTER"
            item.next_retry_at = None
            logger.warning(
                "Outbox item %s moved to DEAD_LETTER (permanent=%s retries=%d/%d).",
                item.id,
                send_res.is_permanent,
                item.retry_count,
                item.max_retries,
            )
        else:
            delay_sec = compute_backoff_seconds(item.retry_count)
            item.status = "FAILED"
            item.next_retry_at = now + datetime.timedelta(seconds=delay_sec)
            logger.info(
                "Outbox item %s retry #%d scheduled in %.1fs.",
                item.id,
                item.retry_count,
                delay_sec,
            )

    db.commit()
    return send_res


def dispatch_outbox_item_bg(outbox_item_id: uuid.UUID) -> None:
    """Isolated session entrypoint for FastAPI BackgroundTasks."""
    db = SessionLocal()
    try:
        dispatch_email_outbox_item(db, outbox_item_id)
    except Exception as exc:
        logger.error("Background email dispatch failed for outbox_id=%s: %s", outbox_item_id, type(exc).__name__)
    finally:
        db.close()


def schedule_background_dispatch(
    background_tasks: Optional[BackgroundTasks],
    db: Session,
    outbox_item: Optional[NotificationOutbox],
) -> None:
    """
    Schedules immediate background dispatch when running against the primary engine.
    Skips spawning out-of-band SessionLocal tasks during isolated SQLite unit tests.
    """
    if background_tasks is None or outbox_item is None:
        return
    if os.getenv("EMAIL_AUTO_DISPATCH_BG", "true").lower() not in ("true", "1", "yes"):
        return
    try:
        bind = db.get_bind()
        if not bind or str(bind.url) != str(engine.url):
            return
    except Exception:
        return
    background_tasks.add_task(dispatch_outbox_item_bg, outbox_item.id)


def process_resend_webhook_event(
    db: Session,
    *,
    svix_id: str,
    signature_hash: str,
    event_payload: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Idempotently processes a verified Resend webhook event:
    - Enforces replay protection via BillingWebhookEvent(gateway='resend', event_id=svix_id).
    - Updates matching NotificationOutbox delivery status and event log.
    - Records suppression for permanent hard bounces and spam complaints.
    """
    existing = (
        db.query(BillingWebhookEvent)
        .filter(
            BillingWebhookEvent.gateway == "resend",
            BillingWebhookEvent.event_id == svix_id,
        )
        .first()
    )
    if existing and existing.processed:
        return {
            "status": "ALREADY_PROCESSED",
            "event_id": svix_id,
            "event_type": event_payload.get("type"),
        }

    now = _utc_now()
    event_type = str(event_payload.get("type") or "").strip().lower()
    data = event_payload.get("data") if isinstance(event_payload.get("data"), dict) else {}
    provider_email_id = str(data.get("email_id") or data.get("id") or "").strip()

    to_list = data.get("to") if isinstance(data.get("to"), list) else []
    primary_recipient = str(to_list[0]).strip().lower() if to_list else None

    # Sanitize stored webhook payload (never store HTML bodies or tokens)
    sanitized_payload = {
        "type": event_type,
        "created_at": event_payload.get("created_at"),
        "email_id": provider_email_id,
        "recipient_hashes": [hash_email_identifier(str(r)) for r in to_list],
        "bounce": data.get("bounce"),
        "tags": data.get("tags"),
    }

    if not existing:
        evt_row = BillingWebhookEvent(
            gateway="resend",
            event_id=svix_id,
            signature_hash=signature_hash,
            payload=sanitized_payload,
            processed=False,
        )
        try:
            with db.begin_nested():
                db.add(evt_row)
                db.flush()
        except IntegrityError:
            return {
                "status": "ALREADY_PROCESSED",
                "event_id": svix_id,
                "event_type": event_type,
            }
    else:
        evt_row = existing

    # Locate matching NotificationOutbox entry by provider_message_id
    outbox_item = None
    if provider_email_id:
        outbox_item = (
            db.query(NotificationOutbox)
            .filter(NotificationOutbox.provider_message_id == provider_email_id)
            .first()
        )

    tenant_id = outbox_item.tenant_id if outbox_item else "global"
    resolved_recipient = primary_recipient or (outbox_item.recipient if outbox_item else None)

    if outbox_item:
        meta = dict(outbox_item.metadata_payload) if isinstance(outbox_item.metadata_payload, dict) else {}
        events = list(meta.get("delivery_events") or [])
        events.append({
            "svix_id": svix_id,
            "type": event_type,
            "at": now.isoformat(),
        })
        meta["delivery_events"] = events[-20:]
        outbox_item.metadata_payload = meta

        if event_type == "email.delivered":
            outbox_item.status = "DELIVERED"
            outbox_item.error_message = None
        elif event_type == "email.failed":
            outbox_item.status = "FAILED"
        elif event_type == "email.bounced":
            outbox_item.status = "BOUNCED"
            bounce_info = data.get("bounce") if isinstance(data.get("bounce"), dict) else {}
            outbox_item.error_message = str(bounce_info.get("message") or "Email bounced")[:300]
        elif event_type == "email.complained":
            outbox_item.status = "COMPLAINED"
            outbox_item.error_message = "Recipient marked message as spam complaint."

    # Audit event log without PII/raw tokens
    EmailComplianceService._write_global_audit(
        db=db,
        tenant_id=tenant_id,
        actor_id="resend_webhook",
        action_type=event_type or "email.webhook_event",
        target_entity=f"email_msg:{provider_email_id or svix_id}",
        payload={
            "svix_id": svix_id,
            "provider_message_id": provider_email_id,
            "recipient_hash": hash_email_identifier(resolved_recipient) if resolved_recipient else None,
            "event_type": event_type,
        },
        risk_level="Medium" if event_type in ("email.bounced", "email.complained") else "Low",
    )

    # Hard Bounce & Complaint Suppression Enforcement
    suppressed_action = False
    if resolved_recipient:
        if event_type == "email.bounced":
            bounce_info = data.get("bounce") if isinstance(data.get("bounce"), dict) else {}
            bounce_type = str(bounce_info.get("type") or "Permanent").strip().lower()
            if bounce_type in ("permanent", "hard", ""):
                EmailComplianceService.record_suppression(
                    db=db,
                    email=resolved_recipient,
                    reason=f"hard_bounce:{bounce_info.get('subType', 'permanent')}",
                    provider_event_id=svix_id,
                    tenant_id="global",
                )
                suppressed_action = True
        elif event_type == "email.complained":
            EmailComplianceService.record_suppression(
                db=db,
                email=resolved_recipient,
                reason="complaint",
                provider_event_id=svix_id,
                tenant_id="global",
            )
            EmailComplianceService.unsubscribe_marketing(
                db=db,
                email=resolved_recipient,
                source="spam_complaint_webhook",
                tenant_id="global",
                actor_id="resend_webhook",
                sync_provider=True,
            )
            suppressed_action = True

    evt_row.processed = True
    evt_row.processed_at = now
    db.commit()

    return {
        "status": "PROCESSED",
        "event_id": svix_id,
        "event_type": event_type,
        "outbox_id": str(outbox_item.id) if outbox_item else None,
        "suppressed": suppressed_action,
    }


PLATFORM_OWNER_DEFAULT_TENANT_ID = "c0000000-0000-0000-0000-000000000001"
PLATFORM_OWNER_DEFAULT_EMAIL = "admin@educationosbd.com"
IMPORTANT_ALERT_SEVERITIES = frozenset({"CRITICAL", "HIGH", "IMPORTANT"})


def resolve_platform_owner_alert_email(db: Session) -> str:
    """
    Resolves the configured platform owner alert email from the latest
    platform.support_config.updated audit entry, falling back to admin@educationosbd.com.
    """
    try:
        latest = EmailComplianceService._latest_global_audit(
            db,
            action_type="platform.support_config.updated",
            target_entity="platform_support_config",
        )
        if latest and isinstance(latest.event_payload, dict):
            candidate = (latest.event_payload.get("alert_email") or latest.event_payload.get("support_email") or "").strip().lower()
            if candidate and "@" in candidate:
                return candidate
    except Exception as exc:
        logger.warning("Could not read platform support config alert email: %s", type(exc).__name__)
    return PLATFORM_OWNER_DEFAULT_EMAIL


def dispatch_important_owner_alert(
    db: Session,
    background_tasks: Optional[BackgroundTasks] = None,
    *,
    event_type: str,
    severity: str,
    title: str,
    detail: str,
    tenant_id: str = PLATFORM_OWNER_DEFAULT_TENANT_ID,
    metadata: Optional[Dict[str, Any]] = None,
    idempotency_key: Optional[str] = None,
    recipient_email: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Dispatches an important-only alert to the platform owner (default admin@educationosbd.com).
    Ordinary/low/info events are strictly filtered out and never sent as alerts.
    Delivery attempts and failures are recorded in NotificationOutbox + AuditLog without leaking secrets.
    """
    sev = str(severity or "INFO").strip().upper()
    if sev not in IMPORTANT_ALERT_SEVERITIES:
        logger.debug("Filtered non-important owner alert event=%s severity=%s", event_type, sev)
        return {"dispatched": False, "reason": "filtered_non_important", "severity": sev}

    from zoneinfo import ZoneInfo

    target_email = (recipient_email or "").strip().lower() or resolve_platform_owner_alert_email(db)
    safe_title = redact_sensitive_text(str(title or "Important Platform Alert"))[:180]
    safe_detail = redact_sensitive_text(str(detail or ""))[:4000]
    now_dhaka = datetime.datetime.now(ZoneInfo("Asia/Dhaka")).strftime("%Y-%m-%d %H:%M:%S +06")
    idem = idempotency_key or f"owner_alert:{event_type}:{sev}:{uuid.uuid4().hex[:12]}"

    try:
        item = enqueue_templated_email(
            db=db,
            tenant_id=str(tenant_id),
            to_email=target_email,
            template_key="platform_owner_critical_alert",
            context={
                "severity": sev,
                "event_type": event_type,
                "title": safe_title,
                "detail": safe_detail,
                "tenant_id": str(tenant_id),
                "timestamp_dhaka": now_dhaka,
            },
            idempotency_key=idem,
            commit=False,
        )
        if item:
            meta = dict(item.metadata_payload) if isinstance(item.metadata_payload, dict) else {}
            meta.update({
                "alert_severity": sev,
                "alert_event_type": event_type,
                "important_owner_alert": True,
                **(metadata or {}),
            })
            item.metadata_payload = meta
            db.commit()
            db.refresh(item)
            schedule_background_dispatch(background_tasks, db, item)
        return {
            "dispatched": bool(item),
            "outbox_id": str(item.id) if item else None,
            "recipient": target_email,
            "severity": sev,
            "event_type": event_type,
        }
    except Exception as exc:
        logger.warning(
            "Important owner alert dispatch failed event=%s severity=%s error=%s",
            event_type,
            sev,
            type(exc).__name__,
        )
        return {
            "dispatched": False,
            "reason": f"dispatch_error:{type(exc).__name__}",
            "severity": sev,
            "event_type": event_type,
        }
