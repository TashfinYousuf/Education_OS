# backend/app/services/website_service.py
"""
Authoritative Institutional Website CMS, Admission Lead CRM, and Event-Driven Sync Service.

Design invariants:
1. Education OS PostgreSQL is the Single Source of Truth.
2. Public endpoints resolve tenants ONLY via verified TenantDomain hostname or WebsiteConfig.slug.
3. Public DTOs strictly whitelist safe institutional data; private student, guardian,
   financial, staff HR, and admission lead records are NEVER exposed publicly.
4. Every authoritative mutation emits a WebsiteSyncEvent (transactional outbox) and
   invalidates the tenant's public website cache version (ETag).
"""
from __future__ import annotations

import copy
import datetime
import hashlib
import json
import logging
import os
import re
import threading
import time
import urllib.request
import uuid
from collections import deque
from typing import Any, Deque, Dict, List, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import (
    TokenError,
    create_access_token,
    decode_token,
)
from app.models.audit import AuditLog
from app.models.domain import TenantDomain
from app.models.subscription import InstitutionSubscription
from app.models.tenant import Tenant
from app.models.website import (
    AdmissionLead,
    WebsiteConfig,
    WebsiteContentRevision,
    WebsiteSyncEvent,
)
from app.services.domain_service import normalize_hostname, resolve_public_hostname
from app.services.institution import get_institution_profile, invalidate_institution_cache

logger = logging.getLogger("educationos.website")

BD_PHONE_RE = re.compile(r"^01[3-9]\d{8}$")
SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,62}[a-z0-9])?$")

ALLOWED_NOTICE_CATEGORIES = frozenset({
    "GENERAL",
    "ADMISSION",
    "EXAMINATION",
    "HOLIDAY",
    "ACADEMIC",
    "EVENT",
})

ALLOWED_GALLERY_CATEGORIES = frozenset({
    "CLASSROOM",
    "CAMPUS",
    "SCHOOL_EVENTS",
    "CULTURAL_ACTIVITIES",
    "ACADEMIC_ACTIVITIES",
    "CELEBRATIONS",
    "VIDEO_GALLERY",
})

ALLOWED_LEAD_STATUSES = (
    "NEW",
    "CONTACTED",
    "INTERESTED",
    "APPLICATION_STARTED",
    "DOCUMENTS_PENDING",
    "ADMITTED",
    "CLOSED",
)

ALLOWED_WORKFLOW_STATUSES = frozenset({
    "DRAFT",
    "REVIEW",
    "APPROVED",
    "PUBLISHED",
    "ARCHIVED",
})

ALLOWED_EVENT_CATEGORIES = frozenset({
    "ACADEMIC",
    "CULTURAL",
    "SPORTS",
    "HOLIDAY",
    "ADMISSION",
    "CELEBRATION",
})

ALLOWED_LEADERSHIP_CATEGORIES = frozenset({
    "PRINCIPAL",
    "VICE_PRINCIPAL",
    "GOVERNING_BODY",
    "ADMINISTRATION",
})


def create_website_preview_token(
    tenant_id: str,
    slug: str,
    user_id: str,
    ttl_seconds: int = 900,
) -> str:
    """
    Issues a short-lived, cryptographically signed, tenant-scoped draft preview token.
    """
    return create_access_token(
        data={
            "tenant_id": str(tenant_id),
            "slug": str(slug),
            "token_type": "website_preview",
        },
        subject=str(user_id),
        expires_delta=datetime.timedelta(seconds=max(60, min(ttl_seconds, 3600))),
    )


def verify_website_preview_token(token: str, expected_tenant_id: str) -> Dict[str, Any]:
    """
    Verifies signature, expiry, token_type='website_preview', and exact tenant ownership.
    Raises ValueError on any failure.
    """
    if not token or not isinstance(token, str):
        raise ValueError("Missing preview token.")
    try:
        claims = decode_token(token.strip(), expected_type="website_preview", verify_revocation=True)
    except TokenError as exc:
        raise ValueError(str(exc)) from exc
    if str(claims.get("tenant_id") or "") != str(expected_tenant_id):
        raise ValueError("Preview token does not belong to this institution.")
    return claims

_cache_lock = threading.Lock()
_tenant_cache_versions: Dict[str, int] = {}
_tenant_cache_updated_at: Dict[str, str] = {}

_rate_lock = threading.Lock()
_inquiry_rate_buckets: Dict[str, Deque[float]] = {}
INQUIRY_RATE_LIMIT_MAX = 10
INQUIRY_RATE_WINDOW_SEC = 3600


def _utc_now() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


def get_site_cache_version(tenant_id: str) -> int:
    tid = str(tenant_id)
    with _cache_lock:
        return _tenant_cache_versions.get(tid, 1)


def bump_site_cache_version(tenant_id: str) -> int:
    tid = str(tenant_id)
    invalidate_institution_cache(tid)
    with _cache_lock:
        nxt = _tenant_cache_versions.get(tid, 1) + 1
        _tenant_cache_versions[tid] = nxt
        _tenant_cache_updated_at[tid] = _utc_now().isoformat()
        return nxt


def get_site_etag(tenant_id: str, suffix: str = "bootstrap") -> str:
    ver = get_site_cache_version(tenant_id)
    return f'W/"site-{str(tenant_id)[:8]}-{suffix}-v{ver}"'


def normalize_bd_phone(raw_phone: str) -> str:
    """
    Validates and normalizes a Bangladeshi mobile number into canonical 11-digit 01XXXXXXXXX format.
    """
    if not raw_phone or not isinstance(raw_phone, str):
        raise ValueError("A valid Bangladeshi mobile number is required.")
    digits = re.sub(r"[\s\-().+]", "", raw_phone.strip())
    if digits.startswith("880") and len(digits) == 13:
        digits = digits[2:]
    elif digits.startswith("88") and len(digits) == 13:
        digits = digits[2:]
    if not BD_PHONE_RE.match(digits):
        raise ValueError(
            "Invalid Bangladeshi phone number. Expected 11 digits starting with 013-019 (e.g. 017XXXXXXXX)."
        )
    return digits


def check_inquiry_rate_limit(ip_address: str) -> bool:
    """
    Sliding-window rate limiter: max 10 public inquiry submissions per IP per hour.
    Returns True if permitted, False if rate limit exceeded.
    """
    key = ip_address or "unknown"
    now = time.monotonic()
    with _rate_lock:
        bucket = _inquiry_rate_buckets.setdefault(key, deque())
        while bucket and now - bucket[0] > INQUIRY_RATE_WINDOW_SEC:
            bucket.popleft()
        if len(bucket) >= INQUIRY_RATE_LIMIT_MAX:
            return False
        bucket.append(now)
        return True


def reset_inquiry_rate_limits() -> None:
    """Helper used in isolated test suites."""
    with _rate_lock:
        _inquiry_rate_buckets.clear()


def compute_lead_fingerprint(
    tenant_id: str,
    contact_number: str,
    student_name: str,
    intended_class: str,
) -> str:
    raw = "|".join([
        str(tenant_id).strip().lower(),
        contact_number.strip(),
        re.sub(r"\s+", " ", student_name.strip().lower()),
        re.sub(r"\s+", " ", intended_class.strip().lower()),
    ])
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def generate_lead_reference(db: Session, tenant_id: str) -> str:
    year = _utc_now().year
    count = (
        db.query(func.count(AdmissionLead.id))
        .filter(AdmissionLead.tenant_id == str(tenant_id))
        .scalar()
        or 0
    )
    return f"LEAD-{year}-{count + 1:04d}-{uuid.uuid4().hex[:3].upper()}"


def sanitize_slug(raw_slug: str) -> str:
    slug = re.sub(r"[^a-z0-9-]+", "-", (raw_slug or "").strip().lower()).strip("-")
    slug = re.sub(r"-{2,}", "-", slug)[:64]
    if not slug or not SLUG_RE.match(slug):
        raise ValueError("Slug must be 3-64 lowercase alphanumeric characters or hyphens.")
    return slug


def build_default_website_sections(school_name: str) -> Dict[str, Any]:
    """
    Returns clean, neutral default institutional CMS structures with zero fabricated claims.
    Unverified sections are explicitly marked REQUIRES_ADMIN_APPROVAL.
    """
    return {
        "theme_config": {
            "primary_navy": "#173B67",
            "royal_blue": "#285C91",
            "accent_gold": "#D9A441",
            "surface_ivory": "#FAF9F5",
            "soft_blue": "#EEF4F9",
            "text_primary": "#263445",
            "text_secondary": "#64748B",
            "border_color": "#E5E9EF",
            "accent_emerald": "#477C68",
            "accent_crimson": "#B83A3A",
            "font_en": "Plus Jakarta Sans",
            "font_bn": "Hind Siliguri",
        },
        "brand_identity": {
            "school_name": school_name,
            "school_name_bn": "",
            "institution_type": "school",
            "logo_url": "",
            "favicon_url": "",
            "apple_touch_icon_url": "",
            "social_thumbnail_url": "",
            "hero_image_url": "",
            "academic_session": "",
            "admission_classes": "",
            "default_language": "EN",
            "supported_languages": ["en", "bn"],
            "navigation_links": [],
            "footer_links": [],
            "primary_phone": "",
            "whatsapp_phone": "",
            "backup_phone": "",
            "email": "",
            "address": "",
            "office_hours": "",
            "office_hours_bn": "",
            "facebook_handle": "",
            "facebook_url": "",
            "youtube_url": "",
            "map_embed_url": "",
            "map_link": "",
            "technology_partner": "Education OS",
            "admission_offer_summary": "",
            "analytics_enabled": False,
            "analytics_consent_required": True,
        },
        "home_sections": {
            "hero_badge_en": "Official Institutional Portal",
            "hero_badge_bn": "অফিশিয়াল প্রাতিষ্ঠানিক ওয়েবসাইট",
            "hero_headline_en": school_name,
            "hero_headline_bn": school_name,
            "hero_subheadline_en": "Unified school website powered by Education OS.",
            "hero_subheadline_bn": "এডুকেশন ওএস পরিচালিত আধুনিক শিক্ষা প্রতিষ্ঠান।",
            "hero_autoplay_interval_ms": 5000,
            "hero_slides": [],
            "visibility": {
                "announcement_bar": True,
                "notices": True,
                "introduction": True,
                "principal_welcome": True,
                "why_choose": True,
                "academic_programs": True,
                "special_programs": True,
                "gallery": True,
                "academic_info": True,
                "admissions": True,
                "parent_portal": True,
            },
            "principal_welcome": {
                "name": "",
                "name_bn": "",
                "designation_en": "Principal",
                "designation_bn": "অধ্যক্ষ",
                "photo_url": "",
                "title_en": "Welcome from the Principal",
                "title_bn": "অধ্যক্ষের শুভেচ্ছা বার্তা",
                "message_en": "",
                "message_bn": "",
            },
            "why_choose_items": [],
            "special_programs": [],
            "intro_title_en": "About Our Institution",
            "intro_title_bn": "আমাদের প্রতিষ্ঠান সম্পর্কে",
            "intro_body_en": "Editable institutional overview awaiting administrative approval.",
            "intro_body_bn": "প্রাতিষ্ঠানিক পরিচিতি প্রশাসনিক অনুমোদনের অপেক্ষায় রয়েছে।",
            "intro_approval_status": "REQUIRES_ADMIN_APPROVAL",
            "smart_school_title_en": "Connected Smart School Platform",
            "smart_school_title_bn": "স্মার্ট স্কুল ব্যবস্থাপনা",
            "smart_school_body_en": "Notices, class routines, attendance, results, and guardian communication powered by Education OS.",
            "smart_school_body_bn": "নোটিশ, ক্লাস রুটিন, হাজিরা, ফলাফল এবং অভিভাবক যোগাযোগ একীভূত এডুকেশন ওএস প্ল্যাটফর্মে পরিচালিত।",
            "admission_steps": [
                {
                    "step": 1,
                    "title_en": "Submit Admission Inquiry",
                    "title_bn": "ভর্তি অনুসন্ধান জমা দিন",
                    "detail_en": "Share student and guardian contact details online or via WhatsApp.",
                    "detail_bn": "অনলাইনে অথবা হোয়াটসঅ্যাপে শিক্ষার্থী ও অভিভাবকের তথ্য জমা দিন।",
                },
                {
                    "step": 2,
                    "title_en": "Campus Visit & Counselling",
                    "title_bn": "ক্যাম্পাস পরিদর্শন ও পরামর্শ",
                    "detail_en": "Visit the school office to review class placement and admission requirements.",
                    "detail_bn": "শ্রেণি ও ভর্তির প্রয়োজনীয় তথ্য জানতে স্কুল অফিসে যোগাযোগ করুন।",
                },
                {
                    "step": 3,
                    "title_en": "Document Verification & Enrollment",
                    "title_bn": "কাগজপত্র যাচাই ও চূড়ান্ত ভর্তি",
                    "detail_en": "Complete verification and activate parent/student access in Education OS.",
                    "detail_bn": "প্রয়োজনীয় কাগজপত্র যাচাই শেষে ভর্তি সম্পন্ন করুন এবং পোর্টাল অ্যাক্সেস নিন।",
                },
            ],
        },
        "about_sections": {
            "overview_en": "Editable institutional profile. Update and approve from the Education OS Website Manager.",
            "overview_bn": "প্রতিষ্ঠানের পরিচিতি। এডুকেশন ওএস ওয়েবসাইট ম্যানেজার থেকে সম্পাদনা ও অনুমোদন করুন।",
            "mission_en": "",
            "mission_bn": "",
            "vision_en": "",
            "vision_bn": "",
            "philosophy_en": "",
            "philosophy_bn": "",
            "history_en": "",
            "history_bn": "",
            "history_approval_status": "REQUIRES_ADMIN_APPROVAL",
            "leadership": [],
            "core_values": [],
            "facilities_pending_verification": [],
        },
        "academics_sections": {
            "overview_en": "Structured academic progression managed from Education OS.",
            "overview_bn": "এডুকেশন ওএস থেকে পরিচালিত সুশৃঙ্খল একাডেমিক কার্যক্রম।",
            "class_programs": [],
            "academic_calendar": [],
            "exam_routines": [],
            "syllabus_resources": [],
        },
        "admission_sections": {
            "session_label": "",
            "eligible_classes": [],
            "discount_waiver_notice_en": "",
            "discount_waiver_notice_bn": "",
            "fee_disclosure_note_en": "Official class-wise fee schedules are provided at the school office upon administrative approval.",
            "fee_disclosure_note_bn": "শ্রেণিভিত্তিক চূড়ান্ত ফি কাঠামো প্রশাসনিক অনুমোদন সাপেক্ষে স্কুল অফিস থেকে প্রদান করা হয়।",
            "requirements": [],
            "online_application_enabled": False,
        },
        "seo_settings": {
            "site_title_en": school_name,
            "site_title_bn": school_name,
            "meta_description_en": f"Official institutional website of {school_name}.",
            "meta_description_bn": f"{school_name}-এর অফিশিয়াল প্রাতিষ্ঠানিক ওয়েবসাইট।",
            "og_image_url": "",
            "keywords": [],
            "local_seo_city": "",
            "canonical_domain": "",
        },
    }


def extract_config_snapshot(cfg: WebsiteConfig) -> Dict[str, Any]:
    return {
        "slug": cfg.slug,
        "theme_config": copy.deepcopy(cfg.theme_config or {}),
        "brand_identity": copy.deepcopy(cfg.brand_identity or {}),
        "home_sections": copy.deepcopy(cfg.home_sections or {}),
        "about_sections": copy.deepcopy(cfg.about_sections or {}),
        "academics_sections": copy.deepcopy(cfg.academics_sections or {}),
        "admission_sections": copy.deepcopy(cfg.admission_sections or {}),
        "seo_settings": copy.deepcopy(cfg.seo_settings or {}),
    }


def get_or_create_website_config(db: Session, tenant_id: str) -> WebsiteConfig:
    tid = str(tenant_id)
    cfg = db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == tid).first()
    if cfg:
        return cfg

    profile = get_institution_profile(db, tid)
    base_slug = re.sub(r"[^a-z0-9]+", "-", (profile.name or "school").lower()).strip("-")[:48]
    if len(base_slug) < 3:
        base_slug = f"school-{tid[:8]}"

    candidate = base_slug
    if db.query(WebsiteConfig).filter(WebsiteConfig.slug == candidate).first():
        candidate = f"{base_slug[:40]}-{tid[:6]}"

    defaults = build_default_website_sections(profile.name)
    defaults["brand_identity"].update({
        "school_name": profile.name,
        "address": profile.address or "",
        "primary_phone": profile.phone or "",
        "email": profile.email or "",
        "academic_session": profile.academic_year or "",
        "logo_url": profile.logo_url or "",
    })

    cfg = WebsiteConfig(
        tenant_id=tid,
        slug=candidate,
        is_published=False,
        workflow_status="DRAFT",
        revision_number=1,
        theme_config=defaults["theme_config"],
        brand_identity=defaults["brand_identity"],
        home_sections=defaults["home_sections"],
        about_sections=defaults["about_sections"],
        academics_sections=defaults["academics_sections"],
        admission_sections=defaults["admission_sections"],
        seo_settings=defaults["seo_settings"],
        published_snapshot=None,
    )
    db.add(cfg)
    db.commit()
    db.refresh(cfg)
    return cfg


def emit_website_sync_event(
    db: Session,
    tenant_id: str,
    event_type: str,
    entity_type: str,
    entity_id: str,
    payload: Optional[Dict[str, Any]] = None,
    auto_dispatch: bool = True,
) -> WebsiteSyncEvent:
    """
    Transactional Outbox emitter: records a sync event inside the caller's DB session
    and optionally executes immediate cache invalidation + optional Next.js revalidation.
    """
    tid = str(tenant_id)
    ev = WebsiteSyncEvent(
        tenant_id=tid,
        event_type=event_type,
        entity_type=entity_type,
        entity_id=str(entity_id),
        payload=payload or {},
        status="PENDING",
        retry_count=0,
        max_retries=3,
    )
    db.add(ev)
    db.flush()

    if auto_dispatch:
        dispatch_sync_event(db, ev)
    return ev


def dispatch_sync_event(db: Session, ev: WebsiteSyncEvent) -> WebsiteSyncEvent:
    """
    Processes a WebsiteSyncEvent:
    1. Always invalidates in-process tenant cache & bumps ETag version.
    2. If NEXT_REVALIDATE_URL & NEXT_REVALIDATE_SECRET are configured, triggers
       on-demand Next.js ISR/cache revalidation with strict timeout.
    3. Records honest status (PROCESSED or FAILED/DEAD_LETTER with retry backoff).
    """
    new_version = bump_site_cache_version(ev.tenant_id)
    revalidate_url = (os.getenv("NEXT_REVALIDATE_URL") or "").strip()
    revalidate_secret = (os.getenv("NEXT_REVALIDATE_SECRET") or "").strip()

    try:
        hook_status = "cache_version_bumped_only"
        if revalidate_url and revalidate_secret:
            body = json.dumps({
                "tenant_id": ev.tenant_id,
                "event_type": ev.event_type,
                "entity_type": ev.entity_type,
                "entity_id": ev.entity_id,
                "cache_version": new_version,
            }).encode("utf-8")
            req = urllib.request.Request(
                revalidate_url,
                data=body,
                headers={
                    "Content-Type": "application/json",
                    "X-EducationOS-Revalidate-Secret": revalidate_secret,
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=3) as resp:
                if resp.status >= 400:
                    raise RuntimeError(f"Revalidation endpoint returned HTTP {resp.status}")
            hook_status = "revalidated"

        ev.status = "PROCESSED"
        ev.processed_at = _utc_now()
        ev.last_error = None
        updated_payload = dict(ev.payload or {})
        updated_payload["cache_version"] = new_version
        updated_payload["sync_mode"] = hook_status
        ev.payload = updated_payload
    except Exception as exc:
        ev.retry_count = (ev.retry_count or 0) + 1
        ev.last_error = str(exc)[:500]
        if ev.retry_count >= (ev.max_retries or 3):
            ev.status = "DEAD_LETTER"
            ev.next_retry_at = None
        else:
            ev.status = "FAILED"
            backoff_sec = min(300, 15 * (2 ** ev.retry_count))
            ev.next_retry_at = _utc_now() + datetime.timedelta(seconds=backoff_sec)
        logger.warning("Website sync event %s failed (attempt %s): %s", ev.id, ev.retry_count, exc)

    return ev


def reconcile_tenant_sync(db: Session, tenant_id: str) -> Dict[str, Any]:
    """
    Manual reconciliation: bumps tenant cache version and retries all PENDING/FAILED outbox events.
    """
    tid = str(tenant_id)
    new_version = bump_site_cache_version(tid)
    pending = (
        db.query(WebsiteSyncEvent)
        .filter(
            WebsiteSyncEvent.tenant_id == tid,
            WebsiteSyncEvent.status.in_(["PENDING", "FAILED"]),
        )
        .order_by(WebsiteSyncEvent.created_at.asc())
        .limit(50)
        .all()
    )
    processed = 0
    failed = 0
    for ev in pending:
        dispatch_sync_event(db, ev)
        if ev.status == "PROCESSED":
            processed += 1
        else:
            failed += 1
    db.commit()
    return {
        "tenant_id": tid,
        "cache_version": new_version,
        "events_attempted": len(pending),
        "processed": processed,
        "failed": failed,
    }


def resolve_public_site_tenant(
    db: Session,
    *,
    slug: Optional[str] = None,
    hostname: Optional[str] = None,
) -> Optional[Tuple[str, WebsiteConfig, Optional[Dict[str, Any]]]]:
    """
    Resolves an active public school website by verified custom/subdomain hostname OR public slug.
    Returns (tenant_id, website_config, domain_meta) or None if not found / unpublished.
    """
    domain_meta: Optional[Dict[str, Any]] = None
    tenant_id: Optional[str] = None
    cfg: Optional[WebsiteConfig] = None

    if slug and slug.strip():
        clean_slug = slug.strip().lower()
        cfg = db.query(WebsiteConfig).filter(WebsiteConfig.slug == clean_slug).first()
        if cfg:
            tenant_id = str(cfg.tenant_id)
        else:
            # Fallback: check platform subdomain slug in tenant_domains
            td = (
                db.query(TenantDomain)
                .filter(
                    TenantDomain.subdomain_slug == clean_slug,
                    TenantDomain.verification_status == "verified",
                    TenantDomain.status.in_(["verified", "active"]),
                )
                .first()
            )
            if td:
                tenant_id = str(td.tenant_id)
                cfg = db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == tenant_id).first()

    if not tenant_id and hostname and hostname.strip():
        try:
            clean_host = normalize_hostname(hostname)
        except ValueError:
            return None
        resolved = resolve_public_hostname(db, clean_host)
        if resolved and resolved.found and resolved.tenant_id and not resolved.is_platform_host:
            tenant_id = str(resolved.tenant_id)
            domain_meta = {
                "hostname": resolved.hostname,
                "canonical_hostname": resolved.canonical_hostname,
                "canonical_url": resolved.canonical_url,
                "should_redirect": resolved.should_redirect,
                "domain_type": resolved.domain_type,
            }
            cfg = db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == tenant_id).first()

    if not tenant_id or not cfg:
        return None

    # Enforce active, non-deleted, non-archived tenant status (SEC-1)
    try:
        t_uuid = uuid.UUID(str(tenant_id))
        tenant_row = db.query(Tenant).filter(Tenant.id == t_uuid).first()
    except (ValueError, TypeError):
        tenant_row = None

    if tenant_row is not None and (not tenant_row.is_active or tenant_row.deleted_at is not None):
        return None

    sub_row = (
        db.query(InstitutionSubscription)
        .filter(InstitutionSubscription.tenant_id == str(tenant_id))
        .first()
    )
    if sub_row and str(sub_row.subscription_status or "").upper() in {
        "ARCHIVED",
        "OFFBOARDING",
        "PERMANENTLY_DELETED",
    }:
        return None

    # Check scheduled publish auto-promotion when scheduled_publish_at <= now
    now = _utc_now()
    if (
        not cfg.is_published
        and cfg.workflow_status == "APPROVED"
        and cfg.scheduled_publish_at is not None
    ):
        sched = cfg.scheduled_publish_at
        if sched.tzinfo is None:
            sched = sched.replace(tzinfo=datetime.timezone.utc)
        if sched <= now:
            cfg.is_published = True
            cfg.workflow_status = "PUBLISHED"
            cfg.published_at = now
            cfg.published_snapshot = extract_config_snapshot(cfg)
            db.commit()

    return tenant_id, cfg, domain_meta


def apply_website_workflow_action(
    db: Session,
    cfg: WebsiteConfig,
    action: str,
    actor_user_id: str,
    *,
    change_summary: Optional[str] = None,
    scheduled_publish_at: Optional[datetime.datetime] = None,
    rollback_revision_id: Optional[str] = None,
) -> WebsiteConfig:
    """
    Enforces DRAFT -> REVIEW -> APPROVED -> PUBLISHED -> ARCHIVED content lifecycle,
    revision creation, audit logging, and transactional sync outbox emission.
    """
    act = (action or "").strip().lower()
    now = _utc_now()
    tid = str(cfg.tenant_id)

    if act == "submit_review":
        cfg.workflow_status = "REVIEW"
        cfg.updated_by_user_id = actor_user_id
    elif act == "approve":
        cfg.workflow_status = "APPROVED"
        cfg.approved_by_user_id = actor_user_id
        cfg.updated_by_user_id = actor_user_id
    elif act == "schedule":
        if not scheduled_publish_at:
            raise ValueError("scheduled_publish_at is required for schedule action.")
        cfg.workflow_status = "APPROVED"
        cfg.scheduled_publish_at = scheduled_publish_at
        cfg.approved_by_user_id = actor_user_id
        cfg.updated_by_user_id = actor_user_id
    elif act == "publish":
        cfg.workflow_status = "PUBLISHED"
        cfg.is_published = True
        cfg.published_by_user_id = actor_user_id
        cfg.published_at = now
        cfg.scheduled_publish_at = None
        cfg.revision_number = (cfg.revision_number or 1) + 1
        snap = extract_config_snapshot(cfg)
        cfg.published_snapshot = snap

        rev = WebsiteContentRevision(
            tenant_id=tid,
            website_config_id=cfg.id,
            revision_number=cfg.revision_number,
            workflow_status="PUBLISHED",
            change_summary=change_summary or "Published website update",
            snapshot=snap,
            author_user_id=cfg.updated_by_user_id or actor_user_id,
            publisher_user_id=actor_user_id,
        )
        db.add(rev)
        emit_website_sync_event(
            db,
            tenant_id=tid,
            event_type="WEBSITE_PUBLISHED",
            entity_type="WebsiteConfig",
            entity_id=str(cfg.id),
            payload={"revision_number": cfg.revision_number, "slug": cfg.slug},
        )
    elif act == "archive":
        cfg.workflow_status = "ARCHIVED"
        cfg.is_published = False
        cfg.updated_by_user_id = actor_user_id
        emit_website_sync_event(
            db,
            tenant_id=tid,
            event_type="WEBSITE_ARCHIVED",
            entity_type="WebsiteConfig",
            entity_id=str(cfg.id),
            payload={"slug": cfg.slug},
        )
    elif act == "rollback":
        if not rollback_revision_id:
            raise ValueError("rollback_revision_id is required for rollback action.")
        try:
            rev_uuid = uuid.UUID(str(rollback_revision_id))
        except ValueError:
            raise ValueError("Invalid rollback_revision_id UUID.")
        target_rev = (
            db.query(WebsiteContentRevision)
            .filter(
                WebsiteContentRevision.id == rev_uuid,
                WebsiteContentRevision.tenant_id == tid,
                WebsiteContentRevision.website_config_id == cfg.id,
            )
            .first()
        )
        if not target_rev:
            raise LookupError("Revision not found for this institution.")

        snap = copy.deepcopy(target_rev.snapshot or {})
        for field in (
            "theme_config",
            "brand_identity",
            "home_sections",
            "about_sections",
            "academics_sections",
            "admission_sections",
            "seo_settings",
        ):
            if field in snap:
                setattr(cfg, field, snap[field])

        cfg.workflow_status = "PUBLISHED"
        cfg.is_published = True
        cfg.published_by_user_id = actor_user_id
        cfg.published_at = now
        cfg.revision_number = (cfg.revision_number or 1) + 1
        cfg.published_snapshot = extract_config_snapshot(cfg)

        new_rev = WebsiteContentRevision(
            tenant_id=tid,
            website_config_id=cfg.id,
            revision_number=cfg.revision_number,
            workflow_status="PUBLISHED",
            change_summary=change_summary or f"Rolled back to revision #{target_rev.revision_number}",
            snapshot=cfg.published_snapshot,
            author_user_id=actor_user_id,
            publisher_user_id=actor_user_id,
        )
        db.add(new_rev)
        emit_website_sync_event(
            db,
            tenant_id=tid,
            event_type="WEBSITE_ROLLED_BACK",
            entity_type="WebsiteConfig",
            entity_id=str(cfg.id),
            payload={
                "restored_from_revision": target_rev.revision_number,
                "new_revision_number": cfg.revision_number,
            },
        )
    else:
        raise ValueError(
            "Unsupported workflow action. Allowed: submit_review, approve, schedule, publish, archive, rollback."
        )

    db.add(
        AuditLog(
            tenant_id=tid,
            actor_id=actor_user_id,
            action_type=f"website.{act}",
            target_entity=f"WebsiteConfig:{cfg.id}",
            event_payload={
                "workflow_status": cfg.workflow_status,
                "revision_number": cfg.revision_number,
                "change_summary": change_summary,
            },
            risk_level="Medium" if act in {"publish", "archive", "rollback"} else "Low",
        )
    )
    db.commit()
    db.refresh(cfg)
    return cfg
