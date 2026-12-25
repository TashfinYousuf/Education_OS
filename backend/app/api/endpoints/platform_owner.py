# backend/app/api/endpoints/platform_owner.py
"""
Platform Owner Control Center API.
Strictly separates public read-only support profile & rate-limited feedback intake
from platform-owner-only (superadmin) operational governance, analytics, and alert management.
Persists support config and feedback tickets in the existing append-only audit_logs table
so live Supabase schema compatibility (zero drift) is preserved without unapproved DDL.
"""
from __future__ import annotations

import csv
import datetime
import io
import logging
import time
import uuid
from decimal import Decimal
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.database import get_db as get_global_db
from app.core.db_utils import optional_count, optional_query
from app.models.admission import AdmissionApplication, AdmissionSession
from app.models.audit import AuditLog
from app.models.billing import BillingInvoice
from app.models.domain import TenantDomain
from app.models.notification import NotificationOutbox
from app.models.student import Student
from app.models.subscription import InstitutionSubscription
from app.models.subscription_payment import SubscriptionPayment
from app.models.tenant import Tenant
from app.models.users import Teacher
from app.models.website import WebsiteConfig
from app.services.email_service import (
    IMPORTANT_ALERT_SEVERITIES,
    PLATFORM_OWNER_DEFAULT_EMAIL,
    PLATFORM_OWNER_DEFAULT_TENANT_ID,
    dispatch_important_owner_alert,
    redact_sensitive_text,
)
from app.services.website_service import check_inquiry_rate_limit, get_site_cache_version

logger = logging.getLogger("educationos.platform_owner")

router = APIRouter()

DEFAULT_SUPPORT_PHONE = "+8801705587837"
DEFAULT_SUPPORT_HOURS = "Saturday - Thursday, 9:00 AM - 6:00 PM (Asia/Dhaka)"

ALLOWED_FEEDBACK_CATEGORIES = {
    "SUPPORT",
    "COMPLAINT",
    "BILLING",
    "SECURITY",
    "PAYMENT_DISPUTE",
    "SERVICE_OUTAGE",
    "FEEDBACK",
}
ALLOWED_FEEDBACK_SEVERITIES = {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
ALLOWED_FEEDBACK_STATUSES = {"OPEN", "IN_REVIEW", "RESOLVED", "CLOSED"}
IMPORTANT_FEEDBACK_CATEGORIES = {"SECURITY", "PAYMENT_DISPUTE", "SERVICE_OUTAGE"}


class SupportConfigUpdatePayload(BaseModel):
    support_email: str = Field(..., min_length=5, max_length=150)
    support_phone: str = Field(..., min_length=7, max_length=40)
    whatsapp_number: Optional[str] = Field(None, max_length=40)
    office_address: Optional[str] = Field(None, max_length=400)
    support_hours: Optional[str] = Field(None, max_length=200)
    alert_email: Optional[str] = Field(None, max_length=150)
    important_alerts_only: bool = True


class PublicFeedbackPayload(BaseModel):
    category: str = Field(default="FEEDBACK", max_length=40)
    severity: str = Field(default="LOW", max_length=20)
    subject: str = Field(..., min_length=3, max_length=200)
    message: str = Field(..., min_length=5, max_length=4000)
    reporter_name: str = Field(..., min_length=2, max_length=120)
    reporter_contact: str = Field(..., min_length=5, max_length=150)
    tenant_slug: Optional[str] = Field(None, max_length=80)


class FeedbackTriagePayload(BaseModel):
    status: str = Field(..., max_length=32)
    resolution_notes: Optional[str] = Field(None, max_length=2000)
    privacy_classification: Optional[str] = Field(None, max_length=40)


class ImportantAlertTriggerPayload(BaseModel):
    event_type: str = Field(..., min_length=3, max_length=80)
    severity: str = Field(default="IMPORTANT", max_length=20)
    title: str = Field(..., min_length=3, max_length=180)
    detail: str = Field(..., min_length=5, max_length=4000)
    tenant_id: Optional[str] = Field(None, max_length=64)


class TenantOperationalActionPayload(BaseModel):
    action: str = Field(..., pattern="^(invalidate_website_cache|export_summary_json|export_summary_csv)$")


def _sort_audit_key(row: AuditLog):
    payload = row.event_payload if isinstance(row.event_payload, dict) else {}
    seq_ns = int(payload.get("seq_ns") or 0)
    ts = row.timestamp
    if ts and ts.tzinfo is None:
        ts = ts.replace(tzinfo=datetime.timezone.utc)
    return (ts.timestamp() if ts else 0.0, seq_ns)


def _get_support_config(db: Session) -> Dict[str, Any]:
    rows = (
        db.query(AuditLog)
        .filter(
            AuditLog.action_type == "platform.support_config.updated",
            AuditLog.target_entity == "platform_support_config",
        )
        .all()
    )
    if rows:
        latest = max(rows, key=_sort_audit_key)
        p = latest.event_payload if isinstance(latest.event_payload, dict) else {}
        return {
            "platform_name": "EducationOS",
            "support_email": p.get("support_email") or PLATFORM_OWNER_DEFAULT_EMAIL,
            "support_phone": p.get("support_phone") or DEFAULT_SUPPORT_PHONE,
            "whatsapp_number": p.get("whatsapp_number") or p.get("support_phone") or DEFAULT_SUPPORT_PHONE,
            "office_address": p.get("office_address") or None,
            "support_hours": p.get("support_hours") or DEFAULT_SUPPORT_HOURS,
            "alert_email": p.get("alert_email") or p.get("support_email") or PLATFORM_OWNER_DEFAULT_EMAIL,
            "important_alerts_only": bool(p.get("important_alerts_only", True)),
            "updated_at": latest.timestamp.isoformat() if latest.timestamp else None,
            "updated_by": latest.actor_id,
        }
    return {
        "platform_name": "EducationOS",
        "support_email": PLATFORM_OWNER_DEFAULT_EMAIL,
        "support_phone": DEFAULT_SUPPORT_PHONE,
        "whatsapp_number": DEFAULT_SUPPORT_PHONE,
        "office_address": None,
        "support_hours": DEFAULT_SUPPORT_HOURS,
        "alert_email": PLATFORM_OWNER_DEFAULT_EMAIL,
        "important_alerts_only": True,
        "updated_at": None,
        "updated_by": None,
    }


def _reconstruct_feedback_tickets(db: Session) -> List[Dict[str, Any]]:
    rows = (
        db.query(AuditLog)
        .filter(AuditLog.action_type.in_(["platform.feedback.created", "platform.feedback.updated"]))
        .all()
    )
    rows.sort(key=_sort_audit_key)
    tickets: Dict[str, Dict[str, Any]] = {}
    for row in rows:
        p = row.event_payload if isinstance(row.event_payload, dict) else {}
        ticket_id = str(p.get("ticket_id") or "").strip()
        if not ticket_id:
            continue
        if row.action_type == "platform.feedback.created":
            tickets[ticket_id] = {
                "ticket_id": ticket_id,
                "category": p.get("category", "FEEDBACK"),
                "severity": p.get("severity", "LOW"),
                "status": p.get("status", "OPEN"),
                "subject": p.get("subject", ""),
                "message": p.get("message", ""),
                "reporter_name": p.get("reporter_name", ""),
                "reporter_contact": p.get("reporter_contact", ""),
                "tenant_slug": p.get("tenant_slug"),
                "privacy_classification": p.get("privacy_classification", "INTERNAL"),
                "resolution_notes": p.get("resolution_notes"),
                "alert_dispatched": bool(p.get("alert_dispatched", False)),
                "created_at": row.timestamp.isoformat() if row.timestamp else None,
                "updated_at": row.timestamp.isoformat() if row.timestamp else None,
            }
        elif ticket_id in tickets:
            if p.get("status"):
                tickets[ticket_id]["status"] = p["status"]
            if "resolution_notes" in p:
                tickets[ticket_id]["resolution_notes"] = p.get("resolution_notes")
            if p.get("privacy_classification"):
                tickets[ticket_id]["privacy_classification"] = p["privacy_classification"]
            tickets[ticket_id]["updated_at"] = row.timestamp.isoformat() if row.timestamp else tickets[ticket_id]["updated_at"]
            tickets[ticket_id]["updated_by"] = row.actor_id

    result = list(tickets.values())
    result.sort(key=lambda t: t.get("created_at") or "", reverse=True)
    return result


# ==============================================================================
# 1. PUBLIC ENDPOINTS (Non-sensitive support profile & feedback intake)
# ==============================================================================

@router.get("/public/support-profile")
def get_public_support_profile(db: Session = Depends(get_global_db)):
    """
    Returns strictly public owner-controlled platform support contact metadata.
    Never exposes internal alert rules, email addresses beyond public support, or secrets.
    """
    cfg = _get_support_config(db)
    return {
        "platform_name": cfg["platform_name"],
        "support_email": cfg["support_email"],
        "support_phone": cfg["support_phone"],
        "whatsapp_number": cfg["whatsapp_number"],
        "office_address": cfg["office_address"],
        "support_hours": cfg["support_hours"],
    }


@router.post("/public/feedback", status_code=status.HTTP_201_CREATED)
def submit_public_feedback(
    payload: PublicFeedbackPayload,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_global_db),
):
    """
    Rate-limited feedback & complaint intake.
    Triggers an important-only owner alert ONLY for CRITICAL severity or high-priority
    categories (SECURITY, PAYMENT_DISPUTE, SERVICE_OUTAGE). Ordinary feedback is logged only.
    """
    client_ip = (
        request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    if not check_inquiry_rate_limit(client_ip):
        raise HTTPException(status_code=429, detail="Too many submissions. Please try again later.")

    cat = payload.category.strip().upper()
    if cat not in ALLOWED_FEEDBACK_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"Invalid category. Allowed: {sorted(ALLOWED_FEEDBACK_CATEGORIES)}")
    sev = payload.severity.strip().upper()
    if sev not in ALLOWED_FEEDBACK_SEVERITIES:
        raise HTTPException(status_code=422, detail=f"Invalid severity. Allowed: {sorted(ALLOWED_FEEDBACK_SEVERITIES)}")

    ticket_id = f"FBK-{uuid.uuid4().hex[:8].upper()}"
    now = datetime.datetime.now(datetime.timezone.utc)
    safe_subject = redact_sensitive_text(payload.subject.strip())[:200]
    safe_message = redact_sensitive_text(payload.message.strip())[:4000]

    should_alert = (sev == "CRITICAL") or (cat in IMPORTANT_FEEDBACK_CATEGORIES)
    effective_alert_sev = "CRITICAL" if sev == "CRITICAL" else "IMPORTANT"

    audit = AuditLog(
        tenant_id=PLATFORM_OWNER_DEFAULT_TENANT_ID,
        timestamp=now,
        actor_id="public_reporter",
        action_type="platform.feedback.created",
        target_entity=f"feedback:{ticket_id}",
        risk_level="High" if should_alert else "Low",
        event_payload={
            "ticket_id": ticket_id,
            "seq_ns": time.time_ns(),
            "category": cat,
            "severity": sev,
            "status": "OPEN",
            "subject": safe_subject,
            "message": safe_message,
            "reporter_name": payload.reporter_name.strip()[:120],
            "reporter_contact": payload.reporter_contact.strip()[:150],
            "tenant_slug": payload.tenant_slug.strip()[:80] if payload.tenant_slug else None,
            "privacy_classification": "INTERNAL",
            "alert_dispatched": False,
        },
    )
    db.add(audit)
    db.commit()

    alert_result: Dict[str, Any] = {"dispatched": False, "reason": "ordinary_feedback_logged_only"}
    if should_alert:
        cfg = _get_support_config(db)
        alert_result = dispatch_important_owner_alert(
            db,
            background_tasks,
            event_type=f"feedback.{cat.lower()}",
            severity=effective_alert_sev,
            title=f"{cat}: {safe_subject}",
            detail=(
                f"Ticket: {ticket_id}\n"
                f"Category: {cat} | Severity: {sev}\n"
                f"Reporter: {payload.reporter_name.strip()} ({payload.reporter_contact.strip()})\n"
                f"Tenant Slug: {payload.tenant_slug or 'platform'}\n\n"
                f"{safe_message}"
            ),
            idempotency_key=f"feedback_alert:{ticket_id}",
            recipient_email=cfg.get("alert_email"),
        )

    return {
        "ticket_id": ticket_id,
        "status": "OPEN",
        "category": cat,
        "severity": sev,
        "alert_dispatched": bool(alert_result.get("dispatched")),
        "message": "Your submission has been recorded for platform review.",
    }


# ==============================================================================
# 2. SUPERADMIN-ONLY CONTROL CENTER ENDPOINTS
# ==============================================================================

@router.get("/owner/overview")
def get_platform_owner_overview(
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    """
    Platform-owner-only unified operational control center snapshot.
    All metrics are strictly source-backed from authoritative tables; zero fabricated values.
    """
    degraded: List[str] = []
    total_tenants = optional_count(db, Tenant, label="tenants_total", failures=degraded)
    active_tenants = optional_count(db, Tenant, Tenant.is_active == True, label="tenants_active", failures=degraded)
    active_subs = optional_count(
        db, InstitutionSubscription, InstitutionSubscription.subscription_status == "ACTIVE", label="subs_active", failures=degraded
    )
    trialing_subs = optional_count(
        db, InstitutionSubscription, InstitutionSubscription.subscription_status == "TRIALING", label="subs_trialing", failures=degraded
    )
    suspended_subs = optional_count(
        db,
        InstitutionSubscription,
        InstitutionSubscription.subscription_status.in_(["SUSPENDED", "CANCELLED", "EXPIRED"]),
        label="subs_suspended",
        failures=degraded,
    )
    pending_sub_payments = optional_count(
        db,
        SubscriptionPayment,
        SubscriptionPayment.status.in_(["PENDING", "SUBMITTED"]),
        label="pending_sub_payments",
        failures=degraded,
    )

    adm_total = optional_count(db, AdmissionApplication, label="admissions_total", failures=degraded)
    adm_pay_review = optional_count(
        db,
        AdmissionApplication,
        (
            (AdmissionApplication.payment_status == "UNDER_REVIEW")
            | (AdmissionApplication.final_fee_payment_status == "UNDER_REVIEW")
        ),
        label="admissions_payment_review",
        failures=degraded,
    )
    adm_enrolled = optional_count(
        db, AdmissionApplication, AdmissionApplication.status == "ENROLLED", label="admissions_enrolled", failures=degraded
    )

    active_students = optional_count(db, Student, Student.status == "Active", label="students_active", failures=degraded)
    total_teachers = optional_count(db, Teacher, label="teachers_total", failures=degraded)

    def _revenue():
        row = (
            db.query(func.count(BillingInvoice.id), func.coalesce(func.sum(BillingInvoice.amount), 0))
            .filter(BillingInvoice.status == "PAID")
            .first()
        )
        return {
            "paid_invoices": int(row[0] or 0) if row else 0,
            "revenue_bdt": float(Decimal(str(row[1] or 0))) if row else 0.0,
        }

    rev = optional_query(db, _revenue, default={"paid_invoices": 0, "revenue_bdt": 0.0}, label="billing_revenue", failures=degraded)

    def _email_counts():
        rows = (
            db.query(NotificationOutbox.status, func.count(NotificationOutbox.id))
            .filter(NotificationOutbox.channel == "EMAIL")
            .group_by(NotificationOutbox.status)
            .all()
        )
        out = {"SENT": 0, "DELIVERED": 0, "PENDING": 0, "FAILED": 0, "DEAD_LETTER": 0}
        for st, cnt in rows:
            k = str(st or "").upper()
            out[k] = out.get(k, 0) + int(cnt or 0)
        return out

    email_stats = optional_query(
        db, _email_counts, default={"SENT": 0, "DELIVERED": 0, "PENDING": 0, "FAILED": 0, "DEAD_LETTER": 0}, label="email_outbox", failures=degraded
    )

    tickets = optional_query(db, lambda: _reconstruct_feedback_tickets(db), default=[], label="feedback_tickets", failures=degraded)
    open_tickets = sum(1 for t in tickets if t.get("status") in {"OPEN", "IN_REVIEW"})
    critical_tickets = sum(1 for t in tickets if t.get("status") in {"OPEN", "IN_REVIEW"} and t.get("severity") == "CRITICAL")

    return {
        "tenants": {
            "total": total_tenants,
            "active": active_tenants,
            "inactive": max(0, total_tenants - active_tenants),
        },
        "subscriptions": {
            "active": active_subs,
            "trialing": trialing_subs,
            "suspended": suspended_subs,
            "pending_payments": pending_sub_payments,
            "verified_revenue_bdt": round(rev["revenue_bdt"], 2),
            "paid_invoices": rev["paid_invoices"],
        },
        "platform_academics": {
            "active_students": active_students,
            "total_teachers": total_teachers,
        },
        "admissions": {
            "total_applications": adm_total,
            "payment_under_review": adm_pay_review,
            "enrolled": adm_enrolled,
        },
        "feedback": {
            "total_tickets": len(tickets),
            "open_tickets": open_tickets,
            "critical_open_tickets": critical_tickets,
        },
        "notifications": {
            "email_outbox": email_stats,
        },
        "support_profile": _get_support_config(db),
        "metadata": {
            "timezone": "Asia/Dhaka",
            "source_tables": [
                "tenants",
                "institution_subscriptions",
                "subscription_payments",
                "billing_invoices",
                "students",
                "teachers",
                "admission_applications",
                "notification_outbox",
                "audit_logs",
            ],
            "authorization_policy": "superadmin_only",
            "degraded": degraded,
            "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        },
    }


@router.get("/owner/admissions")
def get_platform_owner_admission_activity(
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    """Per-tenant aggregate admission funnel (zero student/guardian PII)."""
    tenants = db.query(Tenant).all()
    results: List[Dict[str, Any]] = []
    for t in tenants:
        tid = str(t.id)
        total = optional_count(db, AdmissionApplication, AdmissionApplication.tenant_id == tid, label=f"adm_total:{tid}")
        submitted = optional_count(
            db, AdmissionApplication, AdmissionApplication.tenant_id == tid, AdmissionApplication.status.in_(["SUBMITTED", "UNDER_REVIEW"]), label=f"adm_sub:{tid}"
        )
        pay_review = optional_count(
            db,
            AdmissionApplication,
            AdmissionApplication.tenant_id == tid,
            ((AdmissionApplication.payment_status == "UNDER_REVIEW") | (AdmissionApplication.final_fee_payment_status == "UNDER_REVIEW")),
            label=f"adm_pay:{tid}",
        )
        approved = optional_count(
            db, AdmissionApplication, AdmissionApplication.tenant_id == tid, AdmissionApplication.status == "APPROVED", label=f"adm_app:{tid}"
        )
        enrolled = optional_count(
            db, AdmissionApplication, AdmissionApplication.tenant_id == tid, AdmissionApplication.status == "ENROLLED", label=f"adm_enr:{tid}"
        )
        cfg = db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == tid).first()
        results.append({
            "tenant_id": tid,
            "school_name": t.school_name,
            "slug": cfg.slug if cfg else None,
            "total_applications": total,
            "submitted_or_review": submitted,
            "payment_under_review": pay_review,
            "approved": approved,
            "enrolled": enrolled,
        })
    return {"items": results, "pii_exposed": False}


@router.get("/owner/support-config")
def get_owner_support_config(
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    return _get_support_config(db)


@router.put("/owner/support-config")
def update_owner_support_config(
    payload: SupportConfigUpdatePayload,
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    support_email = payload.support_email.strip().lower()
    if "@" not in support_email:
        raise HTTPException(status_code=422, detail="A valid support email address is required.")
    alert_email = (payload.alert_email or support_email).strip().lower()
    if "@" not in alert_email:
        raise HTTPException(status_code=422, detail="A valid alert email address is required.")

    now = datetime.datetime.now(datetime.timezone.utc)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "superadmin")
    record = {
        "seq_ns": time.time_ns(),
        "support_email": support_email,
        "support_phone": payload.support_phone.strip(),
        "whatsapp_number": (payload.whatsapp_number or payload.support_phone).strip(),
        "office_address": payload.office_address.strip() if payload.office_address else None,
        "support_hours": (payload.support_hours or DEFAULT_SUPPORT_HOURS).strip(),
        "alert_email": alert_email,
        "important_alerts_only": bool(payload.important_alerts_only),
    }
    db.add(AuditLog(
        tenant_id=PLATFORM_OWNER_DEFAULT_TENANT_ID,
        timestamp=now,
        actor_id=actor_id,
        action_type="platform.support_config.updated",
        target_entity="platform_support_config",
        risk_level="Medium",
        event_payload=record,
    ))
    db.commit()
    return _get_support_config(db)


@router.get("/owner/feedback")
def list_owner_feedback_tickets(
    status_filter: Optional[str] = Query(None, alias="status"),
    severity: Optional[str] = Query(None),
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    tickets = _reconstruct_feedback_tickets(db)
    if status_filter:
        sf = status_filter.strip().upper()
        tickets = [t for t in tickets if t.get("status") == sf]
    if severity:
        sv = severity.strip().upper()
        tickets = [t for t in tickets if t.get("severity") == sv]
    return {"items": tickets, "total": len(tickets)}


@router.patch("/owner/feedback/{ticket_id}")
def triage_owner_feedback_ticket(
    ticket_id: str,
    payload: FeedbackTriagePayload,
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    new_status = payload.status.strip().upper()
    if new_status not in ALLOWED_FEEDBACK_STATUSES:
        raise HTTPException(status_code=422, detail=f"Invalid status. Allowed: {sorted(ALLOWED_FEEDBACK_STATUSES)}")

    existing = next((t for t in _reconstruct_feedback_tickets(db) if t["ticket_id"] == ticket_id), None)
    if not existing:
        raise HTTPException(status_code=404, detail="Feedback ticket not found.")

    now = datetime.datetime.now(datetime.timezone.utc)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "superadmin")
    update_payload = {
        "ticket_id": ticket_id,
        "seq_ns": time.time_ns(),
        "status": new_status,
        "resolution_notes": payload.resolution_notes.strip() if payload.resolution_notes else existing.get("resolution_notes"),
        "privacy_classification": (payload.privacy_classification or existing.get("privacy_classification") or "INTERNAL").upper(),
    }
    db.add(AuditLog(
        tenant_id=PLATFORM_OWNER_DEFAULT_TENANT_ID,
        timestamp=now,
        actor_id=actor_id,
        action_type="platform.feedback.updated",
        target_entity=f"feedback:{ticket_id}",
        risk_level="Low",
        event_payload=update_payload,
    ))
    db.commit()
    return {**existing, **update_payload, "updated_at": now.isoformat(), "updated_by": actor_id}


@router.get("/owner/notifications")
def get_owner_notification_logs(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    """Returns redacted email outbox delivery logs and aggregate delivery health."""
    rows = (
        db.query(NotificationOutbox)
        .filter(NotificationOutbox.channel == "EMAIL")
        .order_by(NotificationOutbox.created_at.desc())
        .limit(limit)
        .all()
    )
    items = [
        {
            "id": str(r.id),
            "tenant_id": r.tenant_id,
            "recipient": r.recipient,
            "subject": redact_sensitive_text(r.subject or ""),
            "status": r.status,
            "provider": r.provider,
            "retry_count": r.retry_count,
            "error_message": redact_sensitive_text(r.error_message or "") if r.error_message else None,
            "important_owner_alert": bool((r.metadata_payload or {}).get("important_owner_alert")) if isinstance(r.metadata_payload, dict) else False,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "sent_at": r.sent_at.isoformat() if r.sent_at else None,
        }
        for r in rows
    ]
    return {"items": items, "total": len(items)}


@router.post("/owner/alerts/important")
def trigger_owner_important_alert(
    payload: ImportantAlertTriggerPayload,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    """Audited trigger for important-only owner alerts (ordinary/LOW severities are filtered)."""
    res = dispatch_important_owner_alert(
        db,
        background_tasks,
        event_type=payload.event_type.strip(),
        severity=payload.severity.strip().upper(),
        title=payload.title.strip(),
        detail=payload.detail.strip(),
        tenant_id=(payload.tenant_id or PLATFORM_OWNER_DEFAULT_TENANT_ID).strip(),
    )
    return {**res, "allowed_severities": sorted(IMPORTANT_ALERT_SEVERITIES)}


@router.get("/owner/tenants/{tenant_id}/service-status")
def get_tenant_service_status(
    tenant_id: str,
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    try:
        t_uuid = uuid.UUID(str(tenant_id))
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Invalid tenant ID format.")
    tenant = db.query(Tenant).filter(Tenant.id == t_uuid).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found.")
    tid = str(tenant.id)
    sub = db.query(InstitutionSubscription).filter(InstitutionSubscription.tenant_id == tid).first()
    cfg = db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == tid).first()
    verified_domains = optional_count(
        db, TenantDomain, TenantDomain.tenant_id == tid, TenantDomain.status == "VERIFIED", label="verified_domains"
    )
    open_sessions = optional_count(
        db, AdmissionSession, AdmissionSession.tenant_id == tid, AdmissionSession.status == "OPEN", label="open_admission_sessions"
    )
    active_students = optional_count(
        db, Student, Student.tenant_id == tid, Student.status == "Active", label="tenant_students_active"
    )
    total_teachers = optional_count(db, Teacher, Teacher.tenant_id == tenant.id, label="tenant_teachers")
    email_failures = optional_count(
        db,
        NotificationOutbox,
        NotificationOutbox.tenant_id == tid,
        NotificationOutbox.status.in_(["FAILED", "DEAD_LETTER"]),
        label="tenant_email_failures",
    )
    return {
        "tenant_id": tid,
        "school_name": tenant.school_name,
        "is_active": bool(tenant.is_active),
        "subscription_status": sub.subscription_status if sub else "UNASSIGNED",
        "plan_tier": sub.plan_tier if sub else None,
        "website": {
            "slug": cfg.slug if cfg else None,
            "is_published": bool(cfg.is_published) if cfg else False,
            "workflow_status": cfg.workflow_status if cfg else None,
            "cache_version": get_site_cache_version(tid) if cfg else None,
        },
        "verified_domains": verified_domains,
        "open_admission_sessions": open_sessions,
        "active_students": active_students,
        "total_teachers": total_teachers,
        "email_failures": email_failures,
    }


@router.post("/owner/tenants/{tenant_id}/actions")
def run_tenant_operational_action(
    tenant_id: str,
    payload: TenantOperationalActionPayload,
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    try:
        t_uuid = uuid.UUID(str(tenant_id))
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Invalid tenant ID format.")
    tenant = db.query(Tenant).filter(Tenant.id == t_uuid).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found.")
    tid = str(tenant.id)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "superadmin")
    now = datetime.datetime.now(datetime.timezone.utc)

    db.add(AuditLog(
        tenant_id=tid,
        timestamp=now,
        actor_id=actor_id,
        action_type=f"platform.tenant_action.{payload.action}",
        target_entity=f"tenant:{tid}",
        risk_level="Low",
        event_payload={"action": payload.action, "tenant_id": tid},
    ))
    db.commit()

    if payload.action == "invalidate_website_cache":
        from app.services.website_service import bump_site_cache_version
        new_ver = bump_site_cache_version(tid)
        return {"status": "ok", "action": payload.action, "tenant_id": tid, "cache_version": new_ver}

    summary = {
        "tenant_id": tid,
        "school_name": tenant.school_name,
        "is_active": bool(tenant.is_active),
        "active_students": optional_count(db, Student, Student.tenant_id == tid, Student.status == "Active", label="exp_stu"),
        "total_teachers": optional_count(db, Teacher, Teacher.tenant_id == tenant.id, label="exp_tch"),
        "total_applications": optional_count(db, AdmissionApplication, AdmissionApplication.tenant_id == tid, label="exp_adm"),
        "enrolled_applications": optional_count(
            db, AdmissionApplication, AdmissionApplication.tenant_id == tid, AdmissionApplication.status == "ENROLLED", label="exp_enr"
        ),
        "exported_at": now.isoformat(),
    }
    if payload.action == "export_summary_json":
        return {"status": "ok", "action": payload.action, "summary": summary}

    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(summary.keys()))
    writer.writeheader()
    writer.writerow(summary)
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="tenant-{tid[:8]}-summary.csv"'},
    )


# ==============================================================================
# 3. FOUR PLATFORM SUPERADMIN REGISTRY & SINGLE-USE PASSWORD SETUP
# ==============================================================================

class SuperadminSetupPasswordPayload(BaseModel):
    setup_token: str = Field(..., min_length=16, max_length=200)
    new_password: str = Field(..., min_length=10, max_length=72)


class SuperadminIssueTokenPayload(BaseModel):
    email: str = Field(..., min_length=5, max_length=150)


@router.get("/owner/superadmins")
def list_platform_superadmins(
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    """Audits the exact four intended platform superadmin accounts (never exposes password hashes)."""
    from app.cli.provision_superadmins import reconcile_four_superadmins
    report = reconcile_four_superadmins(db, create_missing=False, issue_tokens_for_new=False)
    return {
        "intended_count": report["intended_count"],
        "current_superadmin_count": report["current_superadmin_count"],
        "accounts": report["accounts"],
        "unexpected_extra_superadmins": report["unexpected_extra_superadmins"],
    }


@router.post("/owner/superadmins/issue-setup-token")
def issue_superadmin_setup_token_endpoint(
    payload: SuperadminIssueTokenPayload,
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    """
    Issues a short-lived (24h), single-use setup token for an intended superadmin account
    so the account holder can set an independent password without sharing credentials.
    """
    from app.cli.provision_superadmins import INTENDED_SUPERADMIN_EMAILS, issue_setup_token
    from app.models.tenant import User

    email = payload.email.strip().lower()
    if email not in {e.lower() for e in INTENDED_SUPERADMIN_EMAILS}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email is not in the approved four-superadmin registry.",
        )
    user = db.query(User).filter(func.lower(User.email) == email, func.lower(User.role) == "superadmin").first()
    if not user:
        raise HTTPException(status_code=404, detail="Superadmin account not found. Provision via CLI first.")

    actor_id = str(claims.get("user_id") or claims.get("sub") or "superadmin")
    result = issue_setup_token(db, user=user, actor_id=actor_id)
    db.commit()
    return result


@router.post("/auth/setup-password")
def complete_superadmin_password_setup(
    payload: SuperadminSetupPasswordPayload,
    request: Request,
    db: Session = Depends(get_global_db),
):
    """
    Consumes a short-lived, single-use superadmin setup token to set an independent password.
    Enforces password strength, replay protection, and immutable high-risk audit logging.
    """
    from app.cli.bootstrap_platform_owner import validate_password_strength
    from app.cli.provision_superadmins import hash_setup_token
    from app.core.security import get_password_hash
    from app.models.tenant import User

    client_ip = (
        request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    if not check_inquiry_rate_limit(client_ip):
        raise HTTPException(status_code=429, detail="Too many setup attempts. Please wait and retry.")

    try:
        validate_password_strength(payload.new_password)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    tok_hash = hash_setup_token(payload.setup_token)
    now = datetime.datetime.now(datetime.timezone.utc)

    issued_logs = (
        db.query(AuditLog)
        .filter(AuditLog.action_type == "platform.superadmin.setup_token_issued")
        .all()
    )
    matched = None
    for row in issued_logs:
        p = row.event_payload if isinstance(row.event_payload, dict) else {}
        if p.get("token_hash") == tok_hash:
            matched = row
            break

    if not matched:
        raise HTTPException(status_code=400, detail="Invalid or unknown setup token.")

    # Replay check via explicit consumed audit log
    consumed_logs = (
        db.query(AuditLog)
        .filter(AuditLog.action_type == "platform.superadmin.setup_token_consumed")
        .all()
    )
    if any(
        isinstance(r.event_payload, dict) and r.event_payload.get("token_hash") == tok_hash
        for r in consumed_logs
    ):
        raise HTTPException(status_code=400, detail="Setup token has already been used.")

    mp = matched.event_payload if isinstance(matched.event_payload, dict) else {}
    exp_raw = mp.get("expires_at")
    if exp_raw:
        try:
            exp_dt = datetime.datetime.fromisoformat(str(exp_raw).replace("Z", "+00:00"))
            if exp_dt.tzinfo is None:
                exp_dt = exp_dt.replace(tzinfo=datetime.timezone.utc)
            if now > exp_dt:
                raise HTTPException(status_code=400, detail="Setup token has expired.")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid token expiry metadata.")

    user_id_str = str(mp.get("user_id") or "")
    try:
        user_uuid = uuid.UUID(user_id_str)
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Malformed setup token user reference.")

    user = db.query(User).filter(User.id == user_uuid, func.lower(User.role) == "superadmin").first()
    if not user:
        raise HTTPException(status_code=404, detail="Target superadmin account not found.")

    user.password_hash = get_password_hash(payload.new_password)
    user.is_active = True

    db.add(AuditLog(
        tenant_id=PLATFORM_OWNER_DEFAULT_TENANT_ID,
        timestamp=now,
        actor_id=str(user.id),
        action_type="platform.superadmin.setup_token_consumed",
        target_entity=f"user:{user.id}",
        risk_level="High",
        event_payload={
            "user_id": str(user.id),
            "email": user.email,
            "token_hash": tok_hash,
            "consumed_at": now.isoformat(),
        },
    ))
    db.commit()
    return {
        "status": "password_configured",
        "email": user.email,
        "message": "Password configured independently. Proceed to /platform/login to sign in.",
    }


# ==============================================================================
# PROMOTION, CAMPAIGN COUPON & PLATFORM-OWNER VOUCHER ENGINE
# ==============================================================================

class PromotionCreatePayload(BaseModel):
    code: str = Field(..., min_length=3, max_length=40)
    title: str = Field(..., min_length=3, max_length=160)
    campaign_type: str = Field(default="CUSTOM", max_length=32)
    discount_type: str = Field(default="PERCENT", max_length=32)
    discount_value: Decimal = Field(..., ge=Decimal("0.00"))
    eligible_packages: List[str] = Field(default_factory=list)
    restricted_tenant_id: Optional[str] = Field(default=None, max_length=64)
    min_purchase_bdt: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0.00"))
    max_redemptions: Optional[int] = Field(default=None, ge=1)
    max_per_tenant: int = Field(default=1, ge=1)
    stackable: bool = False
    starts_at: Optional[datetime.datetime] = None
    ends_at: Optional[datetime.datetime] = None


class PromotionRevokePayload(BaseModel):
    reason: str = Field(default="", max_length=300)


class PromotionValidatePayload(BaseModel):
    code: str = Field(..., min_length=3, max_length=40)
    package_key: str = Field(..., min_length=2, max_length=80)
    original_price_bdt: Decimal = Field(..., ge=Decimal("0.00"))


class PromotionRedeemPayload(BaseModel):
    code: str = Field(..., min_length=3, max_length=40)
    package_key: str = Field(..., min_length=2, max_length=80)
    original_price_bdt: Decimal = Field(..., ge=Decimal("0.00"))
    idempotency_key: str = Field(..., min_length=6, max_length=120)


@router.post("/owner/promotions", status_code=status.HTTP_201_CREATED)
def owner_create_promotion(
    payload: PromotionCreatePayload,
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    """Platform-owner-only creation of campaign coupons and tenant-specific vouchers."""
    from app.services.promotion_engine import create_promotion

    try:
        return create_promotion(
            db,
            actor_id=str(claims.get("user_id") or claims.get("sub") or "superadmin"),
            code=payload.code,
            title=payload.title,
            campaign_type=payload.campaign_type,
            discount_type=payload.discount_type,
            discount_value=payload.discount_value,
            eligible_packages=payload.eligible_packages,
            restricted_tenant_id=payload.restricted_tenant_id,
            min_purchase_bdt=payload.min_purchase_bdt,
            max_redemptions=payload.max_redemptions,
            max_per_tenant=payload.max_per_tenant,
            stackable=payload.stackable,
            starts_at=payload.starts_at,
            ends_at=payload.ends_at,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.get("/owner/promotions", status_code=status.HTTP_200_OK)
def owner_list_promotions(
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    """Platform-owner-only listing of promotions, vouchers, and redemption history."""
    from app.services.promotion_engine import list_promotions

    return {"promotions": list_promotions(db)}


@router.post("/owner/promotions/{code}/revoke", status_code=status.HTTP_200_OK)
def owner_revoke_promotion(
    code: str,
    payload: PromotionRevokePayload,
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    """Platform-owner-only revocation of an active promotion or voucher."""
    from app.services.promotion_engine import revoke_promotion

    try:
        return revoke_promotion(
            db,
            actor_id=str(claims.get("user_id") or claims.get("sub") or "superadmin"),
            code=code,
            reason=payload.reason,
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.post("/promotions/validate", status_code=status.HTTP_200_OK)
def validate_promotion_code(
    payload: PromotionValidatePayload,
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["admin", "principal", "accountant", "superadmin"])),
):
    """Server-side Decimal validation of a promotion or voucher for the authenticated tenant."""
    from app.services.promotion_engine import evaluate_promotion

    tid = str(claims.get("tenant_id") or "")
    try:
        return evaluate_promotion(
            db,
            code=payload.code,
            package_key=payload.package_key,
            original_price_bdt=payload.original_price_bdt,
            tenant_id=tid,
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.post("/promotions/redeem", status_code=status.HTTP_200_OK)
def redeem_promotion_code(
    payload: PromotionRedeemPayload,
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["admin", "principal", "accountant", "superadmin"])),
):
    """Atomic, idempotent, race-safe promotion/voucher redemption for the authenticated tenant."""
    from app.services.promotion_engine import redeem_promotion

    tid = str(claims.get("tenant_id") or "")
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    try:
        return redeem_promotion(
            db,
            actor_id=actor_id,
            tenant_id=tid,
            code=payload.code,
            package_key=payload.package_key,
            original_price_bdt=payload.original_price_bdt,
            idempotency_key=payload.idempotency_key,
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


