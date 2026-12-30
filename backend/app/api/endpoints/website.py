# backend/app/api/endpoints/website.py
"""
Unified Public Institutional Website & Education OS Admin CMS API.

Two strictly separated routers:
1. `public_router` (/api/v1/public/site):
   - Unauthenticated read-only institutional content resolved via verified hostname or slug.
   - Write-only Admission Inquiry intake with BD phone validation, honeypot, rate-limit,
     consent enforcement, and duplicate prevention.
   - NEVER exposes private student, guardian, financial, HR staff, or admission lead data.

2. `admin_router` (/api/v1/website/admin):
   - Authenticated, tenant-scoped, RBAC-protected management workspace.
   - Operates directly on Education OS authoritative tables (website_configs, notices,
     teachers, uploaded_assets, admission_leads, website_gallery_*, website_sync_events).
"""
from __future__ import annotations

import csv
import datetime
import hashlib
import hmac
import io
import json
import logging
import os
import secrets
import uuid
from urllib.parse import urlparse
from decimal import Decimal
from app.core.db_utils import optional_query
from typing import Any, Dict, List, Optional

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, text
from sqlalchemy.orm import Session

from app.api.deps import (
    get_current_tenant_id,
    get_db,
    require_permissions,
    require_roles,
)
from app.core.database import get_db as get_public_db
from app.core.rbac import Permission, has_permission
from app.core.security import TokenError, decode_token
from app.core.config import settings
from app.models.academic import ClassRoutine, GradeLevel, Subject
from app.models.admission import AdmissionApplication, AdmissionReceipt, AdmissionSession
from app.models.audit import AuditLog
from app.models.billing import BillingWebhookEvent
from app.models.exam import Exam
from app.models.finance import Invoice, InvoiceStatus
from app.models.notice import Notice
from app.models.storage import UploadedAsset
from app.models.users import Teacher
from app.models.website import (
    AdmissionLead,
    MarksDistribution,
    SchoolEvent,
    WebsiteConfig,
    WebsiteContentRevision,
    WebsiteExamSchedule,
    WebsiteFeeStructure,
    WebsiteGalleryAlbum,
    WebsiteGalleryItem,
    WebsiteLeadershipMember,
    WebsiteSyncEvent,
)
from app.services.domain_service import is_platform_control_host, normalize_hostname
from app.services.institution import get_institution_profile
from app.services.email_service import (
    dispatch_email_outbox_item,
    enqueue_templated_email,
    schedule_background_dispatch,
)
from app.services.storage_service import StorageService
from app.services.website_service import (
    ALLOWED_EVENT_CATEGORIES,
    ALLOWED_GALLERY_CATEGORIES,
    ALLOWED_LEADERSHIP_CATEGORIES,
    ALLOWED_LEAD_STATUSES,
    ALLOWED_NOTICE_CATEGORIES,
    apply_website_workflow_action,
    check_inquiry_rate_limit,
    compute_lead_fingerprint,
    create_website_preview_token,
    dispatch_sync_event,
    emit_website_sync_event,
    extract_config_snapshot,
    generate_lead_reference,
    get_or_create_website_config,
    get_site_cache_version,
    get_site_etag,
    normalize_bd_phone,
    reconcile_tenant_sync,
    resolve_public_site_tenant,
    sanitize_slug,
    verify_website_preview_token,
)

public_router = APIRouter()
admin_router = APIRouter()
logger = logging.getLogger("educationos.website")


def _csv_safe(val: Any) -> str:
    s = str(val or "")
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{s}"
    return s


def _resolve_lead_notification_recipients(db: Session, tenant_id: str, cfg: WebsiteConfig) -> List[str]:
    adm_sec = cfg.admission_sections if isinstance(cfg.admission_sections, dict) else {}
    raw_list = adm_sec.get("notification_emails")
    recipients: List[str] = []
    if isinstance(raw_list, list):
        for item in raw_list:
            addr = str(item or "").strip().lower()
            if addr and "@" in addr and addr not in recipients:
                recipients.append(addr)
    if not recipients:
        profile = get_institution_profile(db, tenant_id)
        if profile.email and "@" in profile.email:
            recipients.append(profile.email.strip().lower())
    return recipients


def _enqueue_lead_notifications(
    db: Session,
    *,
    tenant_id: str,
    cfg: WebsiteConfig,
    lead: AdmissionLead,
    background_tasks: Optional[BackgroundTasks] = None,
    idempotency_prefix: str = "lead_alert",
) -> List[Dict[str, Any]]:
    recipients = _resolve_lead_notification_recipients(db, tenant_id, cfg)
    if not recipients:
        return []
    profile = get_institution_profile(db, tenant_id)
    school_name = profile.name or (cfg.brand_identity or {}).get("school_name") or "EducationOS Institution"
    queued: List[Dict[str, Any]] = []
    for addr in recipients:
        try:
            item = enqueue_templated_email(
                db=db,
                tenant_id=tenant_id,
                to_email=addr,
                template_key="admission_inquiry_admin_alert",
                context={
                    "school_name": school_name,
                    "lead_reference": lead.lead_reference,
                    "student_name": lead.student_name,
                    "guardian_name": lead.guardian_name,
                    "intended_class": lead.intended_class,
                    "contact_number": lead.contact_number,
                    "whatsapp_number": lead.whatsapp_number or "",
                    "inquiry_message": lead.inquiry_message or "",
                    "dashboard_url": "/dashboard/website",
                },
                idempotency_key=f"{idempotency_prefix}:{lead.id}:{addr}",
                commit=False,
            )
            if item:
                queued.append({"recipient": addr, "outbox_id": str(item.id), "status": item.status, "_item": item})
        except Exception as exc:
            logger.warning("Could not enqueue admission lead notification for %s: %s", addr, type(exc).__name__)
    db.commit()
    for q in queued:
        if background_tasks is not None:
            schedule_background_dispatch(background_tasks, db, q["_item"])
        q.pop("_item", None)
    return queued


# ==============================================================================
# Pydantic Schemas
# ==============================================================================

class WebsiteConfigPatchPayload(BaseModel):
    slug: Optional[str] = Field(None, min_length=3, max_length=64)
    theme_config: Optional[Dict[str, Any]] = None
    brand_identity: Optional[Dict[str, Any]] = None
    home_sections: Optional[Dict[str, Any]] = None
    about_sections: Optional[Dict[str, Any]] = None
    academics_sections: Optional[Dict[str, Any]] = None
    admission_sections: Optional[Dict[str, Any]] = None
    seo_settings: Optional[Dict[str, Any]] = None
    change_summary: Optional[str] = Field(None, max_length=255)


class WebsiteWorkflowPayload(BaseModel):
    change_summary: Optional[str] = Field(None, max_length=255)
    scheduled_publish_at: Optional[datetime.datetime] = None
    rollback_revision_id: Optional[str] = None


class PublicInquiryPayload(BaseModel):
    slug: Optional[str] = Field(None, max_length=80)
    hostname: Optional[str] = Field(None, max_length=255)
    guardian_name: str = Field(..., min_length=2, max_length=150)
    contact_number: str = Field(..., min_length=10, max_length=32)
    whatsapp_number: Optional[str] = Field(None, max_length=32)
    student_name: str = Field(..., min_length=2, max_length=150)
    intended_class: str = Field(..., min_length=1, max_length=50)
    previous_school: Optional[str] = Field(None, max_length=150)
    inquiry_message: Optional[str] = Field(None, max_length=1500)
    consent_to_contact: bool = Field(...)
    source: Optional[str] = Field(default="PUBLIC_WEBSITE", max_length=32)
    # Anti-bot honeypot: must remain empty for legitimate users
    website_hp: Optional[str] = Field(default="", max_length=100)


class PublicAdmissionApplicationPayload(BaseModel):
    session_id: str = Field(..., min_length=36, max_length=36)
    class_name: str = Field(..., min_length=1, max_length=50)
    student_name: str = Field(..., min_length=2, max_length=200)
    date_of_birth: datetime.date
    gender: str = Field(..., pattern="^(Male|Female|Other)$")
    father_name: Optional[str] = Field(None, max_length=150)
    mother_name: Optional[str] = Field(None, max_length=150)
    guardian_name: str = Field(..., min_length=2, max_length=150)
    guardian_relationship: str = Field(..., min_length=2, max_length=50)
    guardian_phone: str = Field(..., min_length=10, max_length=32)
    guardian_email: Optional[str] = Field(None, max_length=150)
    present_address: str = Field(..., min_length=5, max_length=1000)
    permanent_address: Optional[str] = Field(None, max_length=1000)
    previous_school: Optional[str] = Field(None, max_length=150)
    declaration_accepted: bool = Field(...)
    consent_to_contact: bool = Field(...)
    medium: Optional[str] = Field(default="Bangla", max_length=20)
    include_academic_programs: bool = False
    website_hp: Optional[str] = Field(default="", max_length=100)


class LeadUpdatePayload(BaseModel):
    status: Optional[str] = None
    follow_up_notes: Optional[str] = Field(None, max_length=2000)
    follow_up_date: Optional[datetime.date] = None
    assigned_to_user_id: Optional[str] = Field(None, max_length=64)


class GalleryAlbumCreatePayload(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    title_bn: Optional[str] = Field(None, max_length=200)
    category: str = Field(default="CAMPUS", max_length=50)
    description: Optional[str] = Field(None, max_length=2000)
    description_bn: Optional[str] = Field(None, max_length=2000)
    cover_image_url: Optional[str] = Field(None, max_length=500)
    sort_order: int = 0
    is_featured: bool = False
    workflow_status: str = "DRAFT"
    is_public: bool = False
    student_privacy_cleared: bool = False


class GalleryAlbumUpdatePayload(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    title_bn: Optional[str] = Field(None, max_length=200)
    category: Optional[str] = Field(None, max_length=50)
    description: Optional[str] = Field(None, max_length=2000)
    description_bn: Optional[str] = Field(None, max_length=2000)
    cover_image_url: Optional[str] = Field(None, max_length=500)
    sort_order: Optional[int] = None
    is_featured: Optional[bool] = None
    workflow_status: Optional[str] = None
    is_public: Optional[bool] = None
    student_privacy_cleared: Optional[bool] = None


class GalleryItemCreatePayload(BaseModel):
    media_type: str = Field(default="IMAGE", pattern="^(IMAGE|VIDEO)$")
    asset_id: Optional[str] = None
    media_url: str = Field(..., min_length=1, max_length=500)
    thumbnail_url: Optional[str] = Field(None, max_length=500)
    caption: Optional[str] = Field(None, max_length=300)
    caption_bn: Optional[str] = Field(None, max_length=300)
    alt_text: Optional[str] = Field(None, max_length=300)
    sort_order: int = 0
    is_featured: bool = False
    student_privacy_cleared: bool = False


class TeacherPublicProfilePatch(BaseModel):
    is_public_directory: Optional[bool] = None
    public_display_order: Optional[int] = Field(None, ge=0, le=9999)
    public_photo_url: Optional[str] = Field(None, max_length=500)
    public_bio: Optional[str] = Field(None, max_length=2000)


class AdminNoticeUpsertPayload(BaseModel):
    title: str = Field(..., min_length=2, max_length=255)
    content: str = Field(..., min_length=1, max_length=10000)
    category: str = Field(default="GENERAL", max_length=50)
    target_audience: str = Field(default="ALL", max_length=50)
    target_class: Optional[str] = Field(None, max_length=50)
    is_public: bool = True
    is_pinned: bool = False
    is_published: bool = True
    workflow_status: str = Field(default="PUBLISHED", max_length=32)
    attachment_url: Optional[str] = Field(None, max_length=500)
    expiry_date: Optional[datetime.date] = None
    scheduled_publish_at: Optional[datetime.datetime] = None
    memo_no: Optional[str] = Field(None, max_length=64)


class AdminNoticePatchPayload(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=255)
    content: Optional[str] = Field(None, min_length=1, max_length=10000)
    category: Optional[str] = Field(None, max_length=50)
    target_audience: Optional[str] = Field(None, max_length=50)
    target_class: Optional[str] = Field(None, max_length=50)
    is_public: Optional[bool] = None
    is_pinned: Optional[bool] = None
    is_published: Optional[bool] = None
    workflow_status: Optional[str] = Field(None, max_length=32)
    attachment_url: Optional[str] = Field(None, max_length=500)
    expiry_date: Optional[datetime.date] = None
    scheduled_publish_at: Optional[datetime.datetime] = None


class FeeStructureUpsertPayload(BaseModel):
    academic_year: str = Field(default="2026-27", min_length=2, max_length=32)
    class_name: str = Field(..., min_length=1, max_length=80)
    class_name_bn: Optional[str] = Field(None, max_length=120)
    admission_fee: Decimal = Field(default=Decimal("0.00"), ge=0)
    tuition_fee_monthly: Decimal = Field(default=Decimal("0.00"), ge=0)
    session_fee: Optional[Decimal] = Field(None, ge=0)
    exam_fee: Optional[Decimal] = Field(None, ge=0)
    waiver_summary: Optional[str] = Field(None, max_length=255)
    waiver_summary_bn: Optional[str] = Field(None, max_length=255)
    notes: Optional[str] = Field(None, max_length=2000)
    notes_bn: Optional[str] = Field(None, max_length=2000)
    sort_order: int = 0
    is_public: bool = True


class FeeStructurePatchPayload(BaseModel):
    academic_year: Optional[str] = Field(None, min_length=2, max_length=32)
    class_name: Optional[str] = Field(None, min_length=1, max_length=80)
    class_name_bn: Optional[str] = Field(None, max_length=120)
    admission_fee: Optional[Decimal] = Field(None, ge=0)
    tuition_fee_monthly: Optional[Decimal] = Field(None, ge=0)
    session_fee: Optional[Decimal] = Field(None, ge=0)
    exam_fee: Optional[Decimal] = Field(None, ge=0)
    waiver_summary: Optional[str] = Field(None, max_length=255)
    waiver_summary_bn: Optional[str] = Field(None, max_length=255)
    notes: Optional[str] = Field(None, max_length=2000)
    notes_bn: Optional[str] = Field(None, max_length=2000)
    sort_order: Optional[int] = None
    is_public: Optional[bool] = None


class SchoolEventUpsertPayload(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    title_bn: Optional[str] = Field(None, max_length=200)
    category: str = Field(default="ACADEMIC", max_length=50)
    event_date: Optional[datetime.date] = None
    end_date: Optional[datetime.date] = None
    time_label: Optional[str] = Field(None, max_length=100)
    venue: Optional[str] = Field(None, max_length=200)
    venue_bn: Optional[str] = Field(None, max_length=200)
    description: Optional[str] = Field(None, max_length=4000)
    description_bn: Optional[str] = Field(None, max_length=4000)
    cover_image_url: Optional[str] = Field(None, max_length=500)
    is_featured: bool = False
    is_public: bool = True


class SchoolEventPatchPayload(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    title_bn: Optional[str] = Field(None, max_length=200)
    category: Optional[str] = Field(None, max_length=50)
    event_date: Optional[datetime.date] = None
    end_date: Optional[datetime.date] = None
    time_label: Optional[str] = Field(None, max_length=100)
    venue: Optional[str] = Field(None, max_length=200)
    venue_bn: Optional[str] = Field(None, max_length=200)
    description: Optional[str] = Field(None, max_length=4000)
    description_bn: Optional[str] = Field(None, max_length=4000)
    cover_image_url: Optional[str] = Field(None, max_length=500)
    is_featured: Optional[bool] = None
    is_public: Optional[bool] = None


class MarksDistributionUpsertPayload(BaseModel):
    class_name: str = Field(..., min_length=1, max_length=80)
    subject_name: str = Field(..., min_length=1, max_length=120)
    subject_name_bn: Optional[str] = Field(None, max_length=120)
    written_marks: int = Field(default=70, ge=0, le=500)
    mcq_or_oral_marks: int = Field(default=20, ge=0, le=500)
    practical_or_ca_marks: int = Field(default=10, ge=0, le=500)
    total_marks: int = Field(default=100, ge=1, le=1000)
    pass_marks: int = Field(default=33, ge=0, le=1000)
    grading_notes: Optional[str] = Field(None, max_length=255)
    sort_order: int = 0
    is_public: bool = True


class MarksDistributionPatchPayload(BaseModel):
    class_name: Optional[str] = Field(None, min_length=1, max_length=80)
    subject_name: Optional[str] = Field(None, min_length=1, max_length=120)
    subject_name_bn: Optional[str] = Field(None, max_length=120)
    written_marks: Optional[int] = Field(None, ge=0, le=500)
    mcq_or_oral_marks: Optional[int] = Field(None, ge=0, le=500)
    practical_or_ca_marks: Optional[int] = Field(None, ge=0, le=500)
    total_marks: Optional[int] = Field(None, ge=1, le=1000)
    pass_marks: Optional[int] = Field(None, ge=0, le=1000)
    grading_notes: Optional[str] = Field(None, max_length=255)
    sort_order: Optional[int] = None
    is_public: Optional[bool] = None


class ExamScheduleUpsertPayload(BaseModel):
    exam_name: str = Field(..., min_length=2, max_length=150)
    exam_name_bn: Optional[str] = Field(None, max_length=150)
    term: Optional[str] = Field(None, max_length=64)
    academic_year: str = Field(default="2026-27", min_length=2, max_length=32)
    class_name: str = Field(..., min_length=1, max_length=80)
    subject_name: str = Field(..., min_length=1, max_length=120)
    subject_name_bn: Optional[str] = Field(None, max_length=120)
    exam_date: Optional[datetime.date] = None
    start_time: Optional[str] = Field(None, max_length=32)
    end_time: Optional[str] = Field(None, max_length=32)
    room_number: Optional[str] = Field(None, max_length=64)
    syllabus_note: Optional[str] = Field(None, max_length=2000)
    is_public: bool = True


class ExamSchedulePatchPayload(BaseModel):
    exam_name: Optional[str] = Field(None, min_length=2, max_length=150)
    exam_name_bn: Optional[str] = Field(None, max_length=150)
    term: Optional[str] = Field(None, max_length=64)
    academic_year: Optional[str] = Field(None, min_length=2, max_length=32)
    class_name: Optional[str] = Field(None, min_length=1, max_length=80)
    subject_name: Optional[str] = Field(None, min_length=1, max_length=120)
    subject_name_bn: Optional[str] = Field(None, max_length=120)
    exam_date: Optional[datetime.date] = None
    start_time: Optional[str] = Field(None, max_length=32)
    end_time: Optional[str] = Field(None, max_length=32)
    room_number: Optional[str] = Field(None, max_length=64)
    syllabus_note: Optional[str] = Field(None, max_length=2000)
    is_public: Optional[bool] = None


class LeadershipMemberUpsertPayload(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    full_name_bn: Optional[str] = Field(None, max_length=150)
    role_title: str = Field(..., min_length=2, max_length=120)
    role_title_bn: Optional[str] = Field(None, max_length=120)
    category: str = Field(default="ADMINISTRATION", max_length=40)
    qualification: Optional[str] = Field(None, max_length=200)
    photo_url: Optional[str] = Field(None, max_length=500)
    message: Optional[str] = Field(None, max_length=5000)
    message_bn: Optional[str] = Field(None, max_length=5000)
    email_public: Optional[str] = Field(None, max_length=150)
    sort_order: int = 0
    is_featured_principal: bool = False
    is_public: bool = True


class LeadershipMemberPatchPayload(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=150)
    full_name_bn: Optional[str] = Field(None, max_length=150)
    role_title: Optional[str] = Field(None, min_length=2, max_length=120)
    role_title_bn: Optional[str] = Field(None, max_length=120)
    category: Optional[str] = Field(None, max_length=40)
    qualification: Optional[str] = Field(None, max_length=200)
    photo_url: Optional[str] = Field(None, max_length=500)
    message: Optional[str] = Field(None, max_length=5000)
    message_bn: Optional[str] = Field(None, max_length=5000)
    email_public: Optional[str] = Field(None, max_length=150)
    sort_order: Optional[int] = None
    is_featured_principal: Optional[bool] = None
    is_public: Optional[bool] = None


# ==============================================================================
# Internal Helpers
# ==============================================================================

def _set_public_rls_tenant(db: Session, tenant_id: str) -> None:
    """
    Sets BOTH ORM tenant_guard context AND transaction-local PostgreSQL RLS context
    strictly AFTER tenant resolution via verified domain/slug.
    """
    db.info["tenant_id"] = str(tenant_id)
    if db.bind and db.bind.dialect.name == "postgresql":
        db.execute(text("SELECT set_config('app.current_tenant_id', :tid, true)"), {"tid": str(tenant_id)})
        if os.getenv("DB_ENFORCE_RLS_ROLE", "true").lower() == "true":
            db.execute(text("SET LOCAL ROLE authenticated"))


def _authorize_draft_preview(
    request: Request,
    preview_token: Optional[str],
    tenant_id: str,
) -> bool:
    """
    Authorizes draft preview ONLY via:
    1) Short-lived cryptographically signed tenant-scoped preview_token, OR
    2) Valid authenticated JWT belonging to the same tenant with website.read permission.
    Raw ?preview=true parameters are NEVER trusted.
    """
    raw_tok = (preview_token or request.headers.get("x-website-preview-token") or "").strip()
    if raw_tok:
        try:
            verify_website_preview_token(raw_tok, expected_tenant_id=str(tenant_id))
            return True
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Invalid or expired website preview token: {exc}",
            )

    auth_header = (request.headers.get("authorization") or "").strip()
    if auth_header.lower().startswith("bearer "):
        bearer = auth_header.split(" ", 1)[1].strip()
        try:
            claims = decode_token(bearer, expected_type="access", verify_revocation=True)
        except TokenError:
            return False
        role = str(claims.get("role") or "").lower()
        claim_tid = str(claims.get("tenant_id") or "")
        if claim_tid == str(tenant_id) and has_permission(role, Permission.WEBSITE_READ):
            return True

    return False


def _require_resolved_public_site(
    db: Session,
    request: Request,
    slug: Optional[str],
    hostname: Optional[str],
    preview_token: Optional[str] = None,
):
    raw_host = (
        hostname
        or request.headers.get("x-forwarded-host")
        or request.headers.get("host")
        or ""
    ).split(",")[0].strip()

    resolved = resolve_public_site_tenant(db, slug=slug, hostname=None if slug else raw_host)
    if not resolved:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Institutional website not found.",
        )

    tenant_id, cfg, domain_meta = resolved
    is_preview = _authorize_draft_preview(request, preview_token, tenant_id)
    if not cfg.is_published and not is_preview:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="This institutional website is not currently published.",
        )
    _set_public_rls_tenant(db, tenant_id)
    return tenant_id, cfg, domain_meta, is_preview


def _serialize_public_notice(n: Notice) -> Dict[str, Any]:
    return {
        "id": str(n.id),
        "memo_no": n.memo_no,
        "title": n.title,
        "content": n.content or n.official_notice or "",
        "category": (getattr(n, "category", None) or "GENERAL").upper(),
        "target_audience": n.target_audience,
        "target_class": n.target_class,
        "is_pinned": bool(getattr(n, "is_pinned", False)),
        "attachment_url": getattr(n, "attachment_url", None),
        "published_at": n.published_at.isoformat() if n.published_at else None,
        "expiry_date": n.expiry_date.isoformat() if n.expiry_date else None,
    }


def _serialize_admin_notice(n: Notice) -> Dict[str, Any]:
    return {
        **_serialize_public_notice(n),
        "is_public": bool(getattr(n, "is_public", False)),
        "is_published": bool(n.is_published),
        "status": n.status,
        "workflow_status": getattr(n, "workflow_status", None) or ("PUBLISHED" if n.is_published else "DRAFT"),
        "scheduled_publish_at": (
            n.scheduled_publish_at.isoformat() if getattr(n, "scheduled_publish_at", None) else None
        ),
        "created_at": n.created_at.isoformat() if n.created_at else None,
    }


def _serialize_config(cfg: WebsiteConfig) -> Dict[str, Any]:
    return {
        "id": str(cfg.id),
        "tenant_id": str(cfg.tenant_id),
        "slug": cfg.slug,
        "is_published": bool(cfg.is_published),
        "workflow_status": cfg.workflow_status,
        "revision_number": cfg.revision_number,
        "scheduled_publish_at": cfg.scheduled_publish_at.isoformat() if cfg.scheduled_publish_at else None,
        "theme_config": cfg.theme_config or {},
        "brand_identity": cfg.brand_identity or {},
        "home_sections": cfg.home_sections or {},
        "about_sections": cfg.about_sections or {},
        "academics_sections": cfg.academics_sections or {},
        "admission_sections": cfg.admission_sections or {},
        "seo_settings": cfg.seo_settings or {},
        "published_at": cfg.published_at.isoformat() if cfg.published_at else None,
        "updated_at": cfg.updated_at.isoformat() if cfg.updated_at else None,
        "cache_version": get_site_cache_version(cfg.tenant_id),
    }


def _serialize_fee_structure(f: WebsiteFeeStructure) -> Dict[str, Any]:
    return {
        "id": str(f.id),
        "academic_year": f.academic_year,
        "class_name": f.class_name,
        "class_name_bn": f.class_name_bn,
        "admission_fee": float(f.admission_fee or 0),
        "tuition_fee_monthly": float(f.tuition_fee_monthly or 0),
        "session_fee": float(f.session_fee) if f.session_fee is not None else None,
        "exam_fee": float(f.exam_fee) if f.exam_fee is not None else None,
        "waiver_summary": f.waiver_summary,
        "waiver_summary_bn": f.waiver_summary_bn,
        "notes": f.notes,
        "notes_bn": f.notes_bn,
        "sort_order": int(f.sort_order or 0),
        "is_public": bool(f.is_public),
    }


def _serialize_school_event(e: SchoolEvent) -> Dict[str, Any]:
    return {
        "id": str(e.id),
        "title": e.title,
        "title_bn": e.title_bn,
        "category": e.category,
        "event_date": e.event_date.isoformat() if e.event_date else None,
        "end_date": e.end_date.isoformat() if e.end_date else None,
        "time_label": e.time_label,
        "venue": e.venue,
        "venue_bn": e.venue_bn,
        "description": e.description,
        "description_bn": e.description_bn,
        "cover_image_url": e.cover_image_url,
        "is_featured": bool(e.is_featured),
        "is_public": bool(e.is_public),
    }


def _serialize_marks_distribution(m: MarksDistribution) -> Dict[str, Any]:
    return {
        "id": str(m.id),
        "class_name": m.class_name,
        "subject_name": m.subject_name,
        "subject_name_bn": m.subject_name_bn,
        "written_marks": int(m.written_marks or 0),
        "mcq_or_oral_marks": int(m.mcq_or_oral_marks or 0),
        "practical_or_ca_marks": int(m.practical_or_ca_marks or 0),
        "total_marks": int(m.total_marks or 100),
        "pass_marks": int(m.pass_marks or 33),
        "grading_notes": m.grading_notes,
        "sort_order": int(m.sort_order or 0),
        "is_public": bool(m.is_public),
    }


def _serialize_exam_schedule(ex: WebsiteExamSchedule) -> Dict[str, Any]:
    return {
        "id": str(ex.id),
        "exam_name": ex.exam_name,
        "exam_name_bn": ex.exam_name_bn,
        "term": ex.term,
        "academic_year": ex.academic_year,
        "class_name": ex.class_name,
        "subject_name": ex.subject_name,
        "subject_name_bn": ex.subject_name_bn,
        "exam_date": ex.exam_date.isoformat() if ex.exam_date else None,
        "start_time": ex.start_time,
        "end_time": ex.end_time,
        "room_number": ex.room_number,
        "syllabus_note": ex.syllabus_note,
        "is_public": bool(ex.is_public),
    }


def _serialize_leadership_member(m: WebsiteLeadershipMember) -> Dict[str, Any]:
    return {
        "id": str(m.id),
        "full_name": m.full_name,
        "full_name_bn": m.full_name_bn,
        "role_title": m.role_title,
        "role_title_bn": m.role_title_bn,
        "category": m.category,
        "qualification": m.qualification,
        "photo_url": m.photo_url,
        "message": m.message,
        "message_bn": m.message_bn,
        "email_public": m.email_public,
        "sort_order": int(m.sort_order or 0),
        "is_featured_principal": bool(m.is_featured_principal),
        "is_public": bool(m.is_public),
    }


def _apply_public_cache_headers(response: Response, tenant_id: str, suffix: str, is_preview: bool, max_age: int = 30) -> None:
    if is_preview:
        response.headers["Cache-Control"] = "no-store, private"
        response.headers["X-Robots-Tag"] = "noindex, nofollow"
    else:
        response.headers["ETag"] = get_site_etag(tenant_id, suffix)
        response.headers["Cache-Control"] = f"public, max-age={max_age}, must-revalidate"
    response.headers["Vary"] = "Host, X-Forwarded-Host"


# ==============================================================================
# 1. PUBLIC INSTITUTIONAL WEBSITE API (/api/v1/public/site/*)
# ==============================================================================

@public_router.get("/bootstrap")
def get_public_site_bootstrap(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    """
    Single authoritative read-only bootstrap payload for an institutional public website.
    Combines live SchoolProfile + published (or authorized draft preview) WebsiteConfig +
    latest public notices + featured gallery + featured principal + upcoming events + class summary.
    """
    tenant_id, cfg, domain_meta, is_preview = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    profile = get_institution_profile(db, tenant_id)
    live_data = extract_config_snapshot(cfg) if is_preview else (cfg.published_snapshot or extract_config_snapshot(cfg))

    # Authoritative SchoolProfile always overrides stale contact identity fields
    brand = dict(live_data.get("brand_identity") or {})
    brand["school_name"] = profile.name or brand.get("school_name") or ""
    if profile.address:
        brand["address"] = profile.address
    if profile.phone:
        brand["primary_phone"] = profile.phone
    if profile.email:
        brand["email"] = profile.email
    if profile.logo_url and not brand.get("logo_url"):
        brand["logo_url"] = profile.logo_url
    if profile.tagline and not brand.get("tagline"):
        brand["tagline"] = profile.tagline

    today = datetime.date.today()
    now = datetime.datetime.now(datetime.timezone.utc)
    notices = (
        db.query(Notice)
        .filter(
            Notice.tenant_id == str(tenant_id),
            Notice.is_public.is_(True),
            Notice.is_published.is_(True),
            or_(Notice.expiry_date.is_(None), Notice.expiry_date >= today),
            or_(Notice.scheduled_publish_at.is_(None), Notice.scheduled_publish_at <= now),
        )
        .order_by(Notice.is_pinned.desc(), Notice.published_at.desc())
        .limit(6)
        .all()
    )

    albums = (
        db.query(WebsiteGalleryAlbum)
        .filter(
            WebsiteGalleryAlbum.tenant_id == str(tenant_id),
            WebsiteGalleryAlbum.is_public.is_(True),
            WebsiteGalleryAlbum.workflow_status == "PUBLISHED",
            WebsiteGalleryAlbum.student_privacy_cleared.is_(True),
        )
        .order_by(WebsiteGalleryAlbum.is_featured.desc(), WebsiteGalleryAlbum.sort_order.asc())
        .limit(6)
        .all()
    )

    principal_row = (
        db.query(WebsiteLeadershipMember)
        .filter(
            WebsiteLeadershipMember.tenant_id == str(tenant_id),
            WebsiteLeadershipMember.is_public.is_(True),
            or_(
                WebsiteLeadershipMember.is_featured_principal.is_(True),
                WebsiteLeadershipMember.category == "PRINCIPAL",
            ),
        )
        .order_by(WebsiteLeadershipMember.is_featured_principal.desc(), WebsiteLeadershipMember.sort_order.asc())
        .first()
    )

    upcoming_events = (
        db.query(SchoolEvent)
        .filter(
            SchoolEvent.tenant_id == str(tenant_id),
            SchoolEvent.is_public.is_(True),
        )
        .order_by(SchoolEvent.is_featured.desc(), SchoolEvent.event_date.asc())
        .limit(4)
        .all()
    )

    grade_levels = []
    try:
        tid_uuid = uuid.UUID(str(tenant_id))
        grade_levels = (
            db.query(GradeLevel)
            .filter(GradeLevel.tenant_id == tid_uuid)
            .order_by(GradeLevel.name.asc())
            .all()
        )
    except ValueError:
        pass

    _apply_public_cache_headers(response, tenant_id, "bootstrap", is_preview, max_age=30)

    return {
        "slug": cfg.slug,
        "is_preview": is_preview,
        "domain": domain_meta,
        "revision_number": cfg.revision_number,
        "cache_version": get_site_cache_version(tenant_id),
        "published_at": cfg.published_at.isoformat() if cfg.published_at else None,
        "theme_config": live_data.get("theme_config") or {},
        "brand_identity": brand,
        "home_sections": live_data.get("home_sections") or {},
        "about_sections": live_data.get("about_sections") or {},
        "academics_sections": live_data.get("academics_sections") or {},
        "admission_sections": live_data.get("admission_sections") or {},
        "seo_settings": live_data.get("seo_settings") or {},
        "latest_notices": [_serialize_public_notice(n) for n in notices],
        "featured_albums": [
            {
                "id": str(a.id),
                "title": a.title,
                "title_bn": a.title_bn,
                "category": a.category,
                "description": a.description,
                "cover_image_url": a.cover_image_url,
                "is_featured": bool(a.is_featured),
            }
            for a in albums
        ],
        "featured_principal": _serialize_leadership_member(principal_row) if principal_row else None,
        "upcoming_events": [_serialize_school_event(e) for e in upcoming_events],
        "classes": [{"id": str(g.id), "name": g.name, "description": g.description} for g in grade_levels],
    }


@public_router.get("/notices")
def get_public_site_notices(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    category: Optional[str] = Query(None, max_length=50),
    q: Optional[str] = Query(None, max_length=120),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, is_preview = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    today = datetime.date.today()
    now = datetime.datetime.now(datetime.timezone.utc)

    query = db.query(Notice).filter(
        Notice.tenant_id == str(tenant_id),
        Notice.is_public.is_(True),
        Notice.is_published.is_(True),
        or_(Notice.expiry_date.is_(None), Notice.expiry_date >= today),
        or_(Notice.scheduled_publish_at.is_(None), Notice.scheduled_publish_at <= now),
    )

    if category and category.strip().upper() != "ALL":
        query = query.filter(Notice.category == category.strip().upper())

    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(or_(Notice.title.ilike(term), Notice.content.ilike(term)))

    rows = query.order_by(Notice.is_pinned.desc(), Notice.published_at.desc()).limit(100).all()

    _apply_public_cache_headers(response, tenant_id, "notices", is_preview, max_age=30)
    return {
        "slug": cfg.slug,
        "cache_version": get_site_cache_version(tenant_id),
        "total": len(rows),
        "notices": [_serialize_public_notice(n) for n in rows],
    }


@public_router.get("/academics")
def get_public_site_academics(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    class_name: Optional[str] = Query(None, max_length=50),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, is_preview = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    live_data = extract_config_snapshot(cfg) if is_preview else (cfg.published_snapshot or extract_config_snapshot(cfg))

    degraded: List[str] = []
    grades_out: List[Dict[str, Any]] = []
    try:
        tid_uuid = uuid.UUID(str(tenant_id))
        grades = optional_query(
            db,
            lambda: (
                db.query(GradeLevel)
                .filter(GradeLevel.tenant_id == tid_uuid)
                .order_by(GradeLevel.name.asc())
                .all()
            ),
            default=[],
            label="public_site.academics.grades",
            tenant_id=str(tenant_id),
            degraded=degraded,
        )
        subjects = optional_query(
            db,
            lambda: db.query(Subject).filter(Subject.tenant_id == tid_uuid).all(),
            default=[],
            label="public_site.academics.subjects",
            tenant_id=str(tenant_id),
            degraded=degraded,
        )
        subj_by_grade: Dict[str, List[Dict[str, Any]]] = {}
        for s in subjects:
            gid = str(s.grade_id) if s.grade_id else "general"
            subj_by_grade.setdefault(gid, []).append({
                "id": str(s.id),
                "name": s.name,
                "subject_code": getattr(s, "subject_code", None),
                "is_optional": bool(getattr(s, "is_optional", False)),
                "is_nctb_standard": bool(getattr(s, "is_nctb_standard", True)),
            })
        for g in grades:
            grades_out.append({
                "id": str(g.id),
                "name": g.name,
                "description": g.description,
                "academic_year": getattr(g, "academic_year", None),
                "subjects": subj_by_grade.get(str(g.id), []),
            })
    except ValueError:
        pass

    def _load_routines():
        routine_q = db.query(ClassRoutine).filter(ClassRoutine.tenant_id == str(tenant_id))
        if class_name and class_name.strip():
            routine_q = routine_q.filter(ClassRoutine.class_name == class_name.strip())
        return routine_q.order_by(ClassRoutine.class_name.asc(), ClassRoutine.day_of_week.asc()).limit(200).all()

    routines = optional_query(
        db,
        _load_routines,
        default=[],
        label="public_site.academics.routines",
        tenant_id=str(tenant_id),
        degraded=degraded,
    )

    _apply_public_cache_headers(response, tenant_id, "academics", is_preview, max_age=60)
    return {
        "slug": cfg.slug,
        "academics_sections": live_data.get("academics_sections") or {},
        "grade_levels": grades_out,
        "routines": [
            {
                "id": str(r.id),
                "class_name": r.class_name,
                "section": getattr(r, "section", "A"),
                "shift": getattr(r, "shift", "Morning"),
                "day_of_week": r.day_of_week,
                "period_number": r.period_number,
                "start_time": r.start_time,
                "end_time": r.end_time,
                "subject": r.subject,
                "room_number": r.room_number,
            }
            for r in routines
        ],
        "degraded": degraded,
    }


@public_router.get("/fees")
def get_public_site_fees(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, is_preview = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    live_data = extract_config_snapshot(cfg) if is_preview else (cfg.published_snapshot or extract_config_snapshot(cfg))
    rows = (
        db.query(WebsiteFeeStructure)
        .filter(
            WebsiteFeeStructure.tenant_id == str(tenant_id),
            WebsiteFeeStructure.is_public.is_(True),
        )
        .order_by(WebsiteFeeStructure.sort_order.asc(), WebsiteFeeStructure.class_name.asc())
        .all()
    )
    _apply_public_cache_headers(response, tenant_id, "fees", is_preview, max_age=60)
    return {
        "slug": cfg.slug,
        "admission_sections": live_data.get("admission_sections") or {},
        "fees": [_serialize_fee_structure(r) for r in rows],
    }


@public_router.get("/events")
def get_public_site_events(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    category: Optional[str] = Query(None, max_length=50),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, is_preview = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    q = db.query(SchoolEvent).filter(
        SchoolEvent.tenant_id == str(tenant_id),
        SchoolEvent.is_public.is_(True),
    )
    if category and category.strip().upper() != "ALL":
        q = q.filter(SchoolEvent.category == category.strip().upper())
    rows = q.order_by(SchoolEvent.is_featured.desc(), SchoolEvent.event_date.asc()).limit(100).all()
    _apply_public_cache_headers(response, tenant_id, "events", is_preview, max_age=60)
    return {
        "slug": cfg.slug,
        "events": [_serialize_school_event(r) for r in rows],
    }


@public_router.get("/exams")
def get_public_site_exams(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    class_name: Optional[str] = Query(None, max_length=80),
    term: Optional[str] = Query(None, max_length=64),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, is_preview = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    q = db.query(WebsiteExamSchedule).filter(
        WebsiteExamSchedule.tenant_id == str(tenant_id),
        WebsiteExamSchedule.is_public.is_(True),
    )
    if class_name and class_name.strip() and class_name.strip().upper() != "ALL":
        q = q.filter(WebsiteExamSchedule.class_name == class_name.strip())
    if term and term.strip() and term.strip().upper() != "ALL":
        q = q.filter(WebsiteExamSchedule.term == term.strip())
    schedules = q.order_by(WebsiteExamSchedule.exam_date.asc(), WebsiteExamSchedule.class_name.asc()).limit(200).all()

    core_exam_q = db.query(Exam).filter(
        Exam.tenant_id == str(tenant_id),
        Exam.status.in_(["SCHEDULED", "IN_PROGRESS", "PUBLISHED"]),
    )
    if class_name and class_name.strip() and class_name.strip().upper() != "ALL":
        core_exam_q = core_exam_q.filter(Exam.class_name == class_name.strip())
    core_exams = core_exam_q.order_by(Exam.start_date.asc()).limit(100).all()

    _apply_public_cache_headers(response, tenant_id, "exams", is_preview, max_age=60)
    return {
        "slug": cfg.slug,
        "schedules": [_serialize_exam_schedule(s) for s in schedules],
        "exams": [
            {
                "id": str(ex.id),
                "name": ex.name,
                "term": ex.term,
                "status": ex.status,
                "academic_year": ex.academic_year,
                "class_name": ex.class_name,
                "subject": ex.subject,
                "max_marks": ex.max_marks,
                "pass_marks": ex.pass_marks,
                "start_date": ex.start_date.isoformat() if ex.start_date else None,
                "end_date": ex.end_date.isoformat() if ex.end_date else None,
            }
            for ex in core_exams
        ],
    }


@public_router.get("/marks-distribution")
def get_public_site_marks_distribution(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    class_name: Optional[str] = Query(None, max_length=80),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, is_preview = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    q = db.query(MarksDistribution).filter(
        MarksDistribution.tenant_id == str(tenant_id),
        MarksDistribution.is_public.is_(True),
    )
    if class_name and class_name.strip() and class_name.strip().upper() != "ALL":
        q = q.filter(MarksDistribution.class_name == class_name.strip())
    rows = q.order_by(MarksDistribution.class_name.asc(), MarksDistribution.sort_order.asc()).limit(250).all()
    _apply_public_cache_headers(response, tenant_id, "marks_distribution", is_preview, max_age=60)
    return {
        "slug": cfg.slug,
        "distributions": [_serialize_marks_distribution(r) for r in rows],
    }


@public_router.get("/leadership")
def get_public_site_leadership(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    category: Optional[str] = Query(None, max_length=40),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, is_preview = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    q = db.query(WebsiteLeadershipMember).filter(
        WebsiteLeadershipMember.tenant_id == str(tenant_id),
        WebsiteLeadershipMember.is_public.is_(True),
    )
    if category and category.strip().upper() != "ALL":
        q = q.filter(WebsiteLeadershipMember.category == category.strip().upper())
    rows = q.order_by(WebsiteLeadershipMember.is_featured_principal.desc(), WebsiteLeadershipMember.sort_order.asc()).all()
    _apply_public_cache_headers(response, tenant_id, "leadership", is_preview, max_age=60)
    return {
        "slug": cfg.slug,
        "members": [_serialize_leadership_member(r) for r in rows],
    }


@public_router.get("/gallery")
def get_public_site_gallery(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    category: Optional[str] = Query(None, max_length=50),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, is_preview = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    q = db.query(WebsiteGalleryAlbum).filter(
        WebsiteGalleryAlbum.tenant_id == str(tenant_id),
        WebsiteGalleryAlbum.is_public.is_(True),
        WebsiteGalleryAlbum.workflow_status == "PUBLISHED",
        WebsiteGalleryAlbum.student_privacy_cleared.is_(True),
    )
    if category and category.strip().upper() != "ALL":
        q = q.filter(WebsiteGalleryAlbum.category == category.strip().upper())

    albums = q.order_by(WebsiteGalleryAlbum.is_featured.desc(), WebsiteGalleryAlbum.sort_order.asc()).all()
    album_ids = [a.id for a in albums]
    items_by_album: Dict[str, List[Dict[str, Any]]] = {}
    if album_ids:
        items = (
            db.query(WebsiteGalleryItem)
            .filter(
                WebsiteGalleryItem.tenant_id == str(tenant_id),
                WebsiteGalleryItem.album_id.in_(album_ids),
                WebsiteGalleryItem.student_privacy_cleared.is_(True),
            )
            .order_by(WebsiteGalleryItem.sort_order.asc(), WebsiteGalleryItem.created_at.asc())
            .all()
        )
        for item in items:
            items_by_album.setdefault(str(item.album_id), []).append({
                "id": str(item.id),
                "media_type": item.media_type,
                "media_url": item.media_url,
                "thumbnail_url": item.thumbnail_url or item.media_url,
                "caption": item.caption,
                "caption_bn": item.caption_bn,
                "alt_text": item.alt_text or item.caption or "",
                "is_featured": bool(item.is_featured),
            })

    _apply_public_cache_headers(response, tenant_id, "gallery", is_preview, max_age=60)
    return {
        "slug": cfg.slug,
        "albums": [
            {
                "id": str(a.id),
                "title": a.title,
                "title_bn": a.title_bn,
                "category": a.category,
                "description": a.description,
                "description_bn": a.description_bn,
                "cover_image_url": a.cover_image_url,
                "is_featured": bool(a.is_featured),
                "items": items_by_album.get(str(a.id), []),
            }
            for a in albums
        ],
    }


@public_router.get("/teachers")
def get_public_site_teachers(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    """
    Returns ONLY administrator-approved public teacher profiles (is_public_directory=True).
    Private HR fields (phone, email, address, emergency_contact, cv_url, user_id) are strictly excluded.
    """
    tenant_id, cfg, _, is_preview = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    teachers_out = []
    try:
        tid_uuid = uuid.UUID(str(tenant_id))
        rows = (
            db.query(Teacher)
            .filter(
                Teacher.tenant_id == tid_uuid,
                Teacher.is_public_directory.is_(True),
                Teacher.status == "Active",
            )
            .order_by(Teacher.public_display_order.asc(), Teacher.first_name.asc())
            .all()
        )
        for t in rows:
            teachers_out.append({
                "id": str(t.id),
                "full_name": f"{t.first_name} {t.last_name}".strip(),
                "name_bn": getattr(t, "name_bn", None),
                "designation": t.designation,
                "department": getattr(t, "department", None),
                "subjects_taught": t.subjects_taught,
                "photo_url": getattr(t, "public_photo_url", None),
                "bio": getattr(t, "public_bio", None),
                "display_order": int(getattr(t, "public_display_order", 0) or 0),
            })
    except ValueError:
        pass

    _apply_public_cache_headers(response, tenant_id, "teachers", is_preview, max_age=60)
    return {"slug": cfg.slug, "teachers": teachers_out}


@public_router.get("/media/{asset_id}")
def get_public_media_asset(
    asset_id: str,
    request: Request,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    """
    Serves ONLY explicitly public UploadedAsset files (is_public=True) belonging to
    the resolved tenant (when slug/school-hostname is supplied) or a published website
    (or authorized draft preview). Private files always return HTTP 404.
    """
    try:
        asset_uuid = uuid.UUID(asset_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Media asset not found.")

    raw_host = (
        hostname
        or request.headers.get("x-forwarded-host")
        or request.headers.get("host")
        or ""
    ).split(",")[0].strip()

    has_school_host = False
    if raw_host and not slug:
        try:
            clean_host = normalize_hostname(raw_host, allow_platform_local=True)
            has_school_host = clean_host not in {"testserver"} and not is_platform_control_host(clean_host)
        except ValueError:
            has_school_host = False

    scoped_tenant_id: Optional[str] = None
    if slug or hostname or has_school_host:
        scoped_tenant_id, _, _, _ = _require_resolved_public_site(
            db, request, slug, hostname, preview_token=preview_token
        )
    else:
        raw_tok = (preview_token or request.headers.get("x-website-preview-token") or "").strip()
        if raw_tok:
            try:
                claims = decode_token(raw_tok, expected_type="website_preview", verify_revocation=True)
                if claims.get("tenant_id"):
                    scoped_tenant_id = str(claims["tenant_id"])
                    _set_public_rls_tenant(db, scoped_tenant_id)
            except TokenError:
                raise HTTPException(status_code=403, detail="Invalid or expired website preview token.")

    q = db.query(UploadedAsset).filter(
        UploadedAsset.id == asset_uuid,
        UploadedAsset.is_public.is_(True),
    )
    if scoped_tenant_id:
        q = q.filter(UploadedAsset.tenant_id == str(scoped_tenant_id))

    asset = q.first()
    if not asset:
        raise HTTPException(status_code=404, detail="Media asset not found.")

    if not scoped_tenant_id:
        # Even without explicit slug/host, verify the asset's tenant has a published site or valid preview auth
        _set_public_rls_tenant(db, str(asset.tenant_id))
        cfg = db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == str(asset.tenant_id)).first()
        is_preview = _authorize_draft_preview(request, preview_token, str(asset.tenant_id))
        if not cfg or (not cfg.is_published and not is_preview):
            raise HTTPException(status_code=404, detail="Media asset not found.")

    try:
        file_bytes, _ = StorageService.download_file(db, str(asset.tenant_id), asset_uuid)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Media object missing in storage.")

    return Response(
        content=file_bytes,
        media_type=asset.mime_type or "application/octet-stream",
        headers={
            "Cache-Control": "public, max-age=86400, immutable",
            "X-Content-Type-Options": "nosniff",
            "Vary": "Host, X-Forwarded-Host",
        },
    )


@public_router.post("/inquiries", status_code=status.HTTP_201_CREATED)
def submit_public_admission_inquiry(
    payload: PublicInquiryPayload,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_public_db),
):
    """
    Public Admission Lead submission endpoint.
    - Enforces Bangladeshi mobile phone validation.
    - Blocks honeypot bots and excessive IP submissions (10/hr).
    - Requires explicit consent_to_contact = True.
    - Prevents duplicate submissions within 24 hours.
    - NEVER exposes existing leads or marks an inquiry as an official admission.
    """
    if payload.website_hp and payload.website_hp.strip():
        raise HTTPException(status_code=400, detail="Invalid submission payload.")

    if not payload.consent_to_contact:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Explicit consent to be contacted is required before submitting an inquiry.",
        )

    client_ip = (
        request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    if not check_inquiry_rate_limit(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many inquiries submitted recently. Please wait and try again later.",
        )

    try:
        clean_phone = normalize_bd_phone(payload.contact_number)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(err))

    clean_whatsapp = None
    if payload.whatsapp_number and payload.whatsapp_number.strip():
        try:
            clean_whatsapp = normalize_bd_phone(payload.whatsapp_number)
        except ValueError as err:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=f"WhatsApp: {err}")

    tenant_id, cfg, _, _ = _require_resolved_public_site(
        db, request, payload.slug, payload.hostname
    )

    fingerprint = compute_lead_fingerprint(
        tenant_id, clean_phone, payload.student_name, payload.intended_class
    )
    cutoff = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=24)
    existing = (
        db.query(AdmissionLead)
        .filter(
            AdmissionLead.tenant_id == str(tenant_id),
            AdmissionLead.dedupe_fingerprint == fingerprint,
            AdmissionLead.created_at >= cutoff,
        )
        .first()
    )
    if existing:
        return {
            "lead_reference": existing.lead_reference,
            "status": existing.status,
            "is_duplicate": True,
            "message": "Your admission inquiry has already been received. Our admissions desk will contact you shortly.",
        }

    lead = AdmissionLead(
        tenant_id=str(tenant_id),
        lead_reference=generate_lead_reference(db, tenant_id),
        guardian_name=payload.guardian_name.strip(),
        contact_number=clean_phone,
        whatsapp_number=clean_whatsapp,
        student_name=payload.student_name.strip(),
        intended_class=payload.intended_class.strip(),
        previous_school=payload.previous_school.strip() if payload.previous_school else None,
        inquiry_message=payload.inquiry_message.strip() if payload.inquiry_message else None,
        consent_to_contact=True,
        status="NEW",
        source=(payload.source or "PUBLIC_WEBSITE").strip().upper()[:32],
        dedupe_fingerprint=fingerprint,
        submitted_ip_hash=hashlib.sha256(client_ip.encode("utf-8")).hexdigest(),
    )
    db.add(lead)
    db.commit()
    db.refresh(lead)
    # Re-activate transaction-local RLS context for notification outbox after commit
    _set_public_rls_tenant(db, tenant_id)

    _enqueue_lead_notifications(
        db,
        tenant_id=str(tenant_id),
        cfg=cfg,
        lead=lead,
        background_tasks=background_tasks,
    )

    return {
        "lead_reference": lead.lead_reference,
        "status": lead.status,
        "is_duplicate": False,
        "message": "Thank you! Your admission inquiry has been recorded. This is an inquiry and not yet a confirmed admission.",
    }


def _public_site_origin_hostname(request: Request) -> str:
    """Resolve public tenant from the browser's origin, never a caller-supplied tenant ID/slug."""
    origin = (request.headers.get("origin") or "").strip()
    if not origin:
        referer = (request.headers.get("referer") or "").strip()
        origin = referer
    try:
        parsed = urlparse(origin)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("invalid origin")
        return parsed.hostname
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A valid school website origin is required.",
        )


@public_router.get("/admissions/options")
def get_public_admission_options(
    request: Request,
    response: Response,
    slug: Optional[str] = Query(default=None, max_length=80),
    db: Session = Depends(get_public_db),
):
    """Return only open admission sessions and their public class options for the verified origin."""
    hostname = _public_site_origin_hostname(request)
    from app.services.domain_service import is_platform_control_host
    effective_slug = slug if is_platform_control_host(hostname) else None
    tenant_id, cfg, _, _ = _require_resolved_public_site(db, request, effective_slug, hostname)
    today = datetime.date.today()
    sessions = (
        db.query(AdmissionSession)
        .filter(
            AdmissionSession.tenant_id == str(tenant_id),
            AdmissionSession.status == "OPEN",
        )
        .order_by(AdmissionSession.start_date.asc().nullslast(), AdmissionSession.created_at.desc())
        .all()
    )
    admission_cfg = cfg.admission_sections if isinstance(cfg.admission_sections, dict) else {}
    response.headers["Cache-Control"] = "public, max-age=15, stale-while-revalidate=30"
    response.headers["Vary"] = "Host, X-Forwarded-Host"
    configured_classes = admission_cfg.get("eligible_classes")
    options = []
    for session in sessions:
        if session.start_date and session.start_date > today:
            continue
        if session.end_date and session.end_date < today:
            continue
        classes = configured_classes if isinstance(configured_classes, list) and configured_classes else []
        if not classes and isinstance(session.class_fees, dict):
            classes = list(session.class_fees.keys())
        clean_classes = [
            str(value).strip()[:50]
            for value in classes
            if isinstance(value, str) and value.strip()
        ]
        if not clean_classes:
            continue
        options.append({
            "id": str(session.id),
            "session_name": session.session_name,
            "academic_year": session.academic_year,
            "classes": clean_classes,
        })
    return {"sessions": options, "application_enabled": bool(admission_cfg.get("online_application_enabled", True))}


def _resolve_expected_admission_fee(session: Optional[AdmissionSession], class_name: str, fee_category: str = "APPLICATION_FEE") -> Decimal:
    if not session:
        return Decimal("0.00")
    if fee_category == "APPLICATION_FEE":
        return Decimal(str(session.application_fee or Decimal("0.00")))
    if isinstance(session.class_fees, dict) and class_name in session.class_fees:
        try:
            return Decimal(str(session.class_fees[class_name]))
        except Exception:
            pass
    return Decimal(str(session.final_admission_fee or Decimal("0.00")))


def _is_live_admission_gateway_configured() -> bool:
    return bool(
        (getattr(settings, "PAYMENT_WEBHOOK_SECRET", None) or "").strip()
        and (getattr(settings, "PAYMENT_CHECKOUT_BASE_URL", None) or "").strip()
    )


def _build_admission_payment_options(
    db: Session,
    tenant_id: str,
    cfg: WebsiteConfig,
    session: Optional[AdmissionSession],
    class_name: str,
) -> Dict[str, Any]:
    profile = get_institution_profile(db, str(tenant_id))
    brand = cfg.brand_identity if isinstance(cfg.brand_identity, dict) else {}
    gateway_live = _is_live_admission_gateway_configured()
    app_fee = float(_resolve_expected_admission_fee(session, class_name, "APPLICATION_FEE"))
    final_fee = float(_resolve_expected_admission_fee(session, class_name, "FINAL_ADMISSION_FEE"))
    return {
        "currency": "BDT",
        "application_fee": app_fee,
        "final_admission_fee": final_fee,
        "office_payment": {
            "available": True,
            "school_name": profile.name or brand.get("school_name") or "School",
            "phone": profile.phone or brand.get("primary_phone") or "",
            "address": profile.address or brand.get("address") or "",
            "instructions": (
                "Visit the institution's admissions or finance counter with your application reference "
                "and provisional receipt to complete verification and payment."
            ),
        },
        "online_gateway": {
            "available": gateway_live,
            "supported_gateways": ["bkash", "nagad", "sslcommerz"] if gateway_live else [],
            "status_message": (
                "Online payment gateway checkout is available."
                if gateway_live
                else "Online payment gateway is not currently active. Please pay at the office counter or submit manual payment evidence."
            ),
        },
        "manual_payment": {
            "available": True,
            "supported_channels": ["bKash", "Nagad", "Rocket", "Bank Transfer", "Office Counter"],
            "requires_admin_verification": True,
        },
    }


def _serialize_public_receipt(rcp: AdmissionReceipt) -> Dict[str, Any]:
    payload = rcp.receipt_payload if isinstance(rcp.receipt_payload, dict) else {}
    return {
        "receipt_number": rcp.receipt_number,
        "fee_category": rcp.fee_category,
        "receipt_type": payload.get("receipt_type") or ("PROVISIONAL" if rcp.fee_category == "PROVISIONAL_APPLICATION" else "FINAL"),
        "status": payload.get("status") or "VERIFIED",
        "amount_paid": float(rcp.amount_paid or 0),
        "currency": rcp.currency,
        "payment_method": rcp.payment_method,
        "transaction_reference": rcp.transaction_reference,
        "disclaimer": payload.get("disclaimer"),
        "issued_at": rcp.issued_at.isoformat() if rcp.issued_at else None,
        "payload": {
            "application_number": payload.get("application_number"),
            "student_name": payload.get("student_name"),
            "class_name": payload.get("class_name"),
            "academic_year": payload.get("academic_year"),
            "school_name": payload.get("school_name"),
            "status": payload.get("status"),
            "disclaimer": payload.get("disclaimer"),
        },
    }


def _ensure_provisional_receipt(
    db: Session,
    tenant_id: str,
    application: AdmissionApplication,
    school_name: str,
) -> AdmissionReceipt:
    tid = str(tenant_id)
    existing = (
        db.query(AdmissionReceipt)
        .filter(
            AdmissionReceipt.tenant_id == tid,
            AdmissionReceipt.application_id == application.id,
            AdmissionReceipt.fee_category == "PROVISIONAL_APPLICATION",
        )
        .first()
    )
    if existing:
        return existing

    now = datetime.datetime.now(datetime.timezone.utc)
    year = str(application.academic_year or now.year)[:10]
    receipt_num = f"PRV-{year}-{secrets.token_hex(4).upper()}"
    while (
        db.query(AdmissionReceipt.id)
        .filter(AdmissionReceipt.tenant_id == tid, AdmissionReceipt.receipt_number == receipt_num)
        .first()
    ):
        receipt_num = f"PRV-{year}-{secrets.token_hex(4).upper()}"

    disclaimer = (
        "Provisional receipt only — application received; admission is pending payment "
        "verification and institutional approval. Not proof of completed enrollment."
    )
    snapshot = {
        "receipt_type": "PROVISIONAL",
        "receipt_number": receipt_num,
        "status": "PENDING_PAYMENT_VERIFICATION",
        "application_number": application.application_number,
        "student_name": f"{application.first_name} {application.last_name}".strip(),
        "class_name": application.class_name,
        "academic_year": application.academic_year,
        "guardian_name": application.guardian_name,
        "school_name": school_name,
        "amount_paid": 0.0,
        "currency": "BDT",
        "disclaimer": disclaimer,
        "issued_at": now.isoformat(),
        "institution_tenant_id": tid,
    }
    provisional = AdmissionReceipt(
        tenant_id=tid,
        receipt_number=receipt_num,
        application_id=application.id,
        student_id=application.enrolled_student_id,
        invoice_id=None,
        amount_paid=Decimal("0.00"),
        currency="BDT",
        payment_method="PROVISIONAL_PENDING",
        transaction_reference=application.application_number,
        fee_category="PROVISIONAL_APPLICATION",
        receipt_payload=snapshot,
        issued_by_user_id="system_public_intake",
        issued_at=now,
    )
    db.add(provisional)
    db.flush()
    return provisional


def _find_duplicate_tx_reference(db: Session, tenant_id: str, tx_ref: str, exclude_application_id: Optional[uuid.UUID] = None) -> bool:
    clean_ref = tx_ref.strip().lower()
    if not clean_ref:
        return False
    tid = str(tenant_id)
    existing_rcp = (
        db.query(AdmissionReceipt)
        .filter(
            AdmissionReceipt.tenant_id == tid,
            func.lower(AdmissionReceipt.transaction_reference) == clean_ref,
        )
        .first()
    )
    if existing_rcp and (exclude_application_id is None or existing_rcp.application_id != exclude_application_id):
        return True
    if existing_rcp and existing_rcp.fee_category != "PROVISIONAL_APPLICATION":
        return True

    apps = (
        db.query(AdmissionApplication.id, AdmissionApplication.documents_metadata)
        .filter(AdmissionApplication.tenant_id == tid)
        .all()
    )
    for app_id, docs_raw in apps:
        docs = docs_raw if isinstance(docs_raw, dict) else {}
        subs = docs.get("payment_submissions") or []
        if not isinstance(subs, list):
            continue
        for sub in subs:
            if not isinstance(sub, dict):
                continue
            sub_ref = str(sub.get("transaction_id") or sub.get("transaction_reference") or "").strip().lower()
            sub_status = str(sub.get("status") or "").upper()
            if sub_ref == clean_ref and sub_status != "REJECTED":
                return True
    return False


class PublicManualPaymentPayload(BaseModel):
    application_number: str = Field(..., min_length=4, max_length=64)
    guardian_phone: str = Field(..., min_length=7, max_length=32)
    fee_category: str = Field(default="APPLICATION_FEE", pattern="^(APPLICATION_FEE|FINAL_ADMISSION_FEE)$")
    payment_channel: str = Field(..., min_length=2, max_length=50)
    sender_number: str = Field(..., min_length=4, max_length=40)
    transaction_id: str = Field(..., min_length=4, max_length=100)
    amount_paid: Decimal = Field(..., gt=Decimal("0.00"), max_digits=12, decimal_places=2)
    paid_at: Optional[str] = Field(None, max_length=64)
    evidence_asset_id: Optional[str] = Field(None, max_length=64)
    notes: Optional[str] = Field(None, max_length=500)


class PublicPaymentIntentPayload(BaseModel):
    application_number: str = Field(..., min_length=4, max_length=64)
    guardian_phone: str = Field(..., min_length=7, max_length=32)
    fee_category: str = Field(default="APPLICATION_FEE", pattern="^(APPLICATION_FEE|FINAL_ADMISSION_FEE)$")
    gateway: str = Field(..., pattern="^(bkash|nagad|sslcommerz|BKASH|NAGAD|SSLCOMMERZ)$")


@public_router.get("/admissions/quote")
def get_public_admission_fee_quote(
    request: Request,
    response: Response,
    class_name: str = Query(..., min_length=1, max_length=80),
    medium: str = Query(default="Bangla", max_length=20),
    channel: str = Query(default="ONLINE", max_length=20),
    session_id: Optional[str] = Query(None, max_length=36),
    slug: Optional[str] = Query(default=None, max_length=80),
    include_academic_programs: bool = Query(default=False),
    db: Session = Depends(get_public_db),
):
    """
    Computes a live, Decimal-exact admission fee quote from the tenant's active session
    configuration (resolved strictly from verified Origin hostname, or slug on platform preview hosts).
    """
    from app.services.admission_fee_engine import (
        calculate_admission_fee_quote,
        extract_fee_matrix_from_session,
    )
    from app.services.domain_service import is_platform_control_host

    hostname = _public_site_origin_hostname(request)
    effective_slug = slug if is_platform_control_host(hostname) else None
    tenant_id, cfg, _, _ = _require_resolved_public_site(db, request, effective_slug, hostname)
    tid = str(tenant_id)
    response.headers["Cache-Control"] = "public, max-age=15, stale-while-revalidate=30"
    response.headers["Vary"] = "Host, X-Forwarded-Host"

    sess = None
    if session_id:
        try:
            sess = (
                db.query(AdmissionSession)
                .filter(AdmissionSession.id == uuid.UUID(session_id), AdmissionSession.tenant_id == tid)
                .first()
            )
        except (ValueError, TypeError):
            raise HTTPException(status_code=422, detail="Invalid session_id.")
    if not sess:
        sess = (
            db.query(AdmissionSession)
            .filter(AdmissionSession.tenant_id == tid, AdmissionSession.status == "OPEN")
            .order_by(AdmissionSession.created_at.desc())
            .first()
        )

    fee_matrix = extract_fee_matrix_from_session(
        sess.class_fees if sess else None,
        cfg.admission_sections if isinstance(cfg.admission_sections, dict) else None,
    )
    if not fee_matrix:
        return {
            "configured": False,
            "message": "Structured fee schedule has not yet been published by this institution.",
            "currency": "BDT",
        }

    quote = calculate_admission_fee_quote(
        fee_matrix=fee_matrix,
        academic_year=str((sess.academic_year if sess else None) or fee_matrix.get("academic_year") or "2026-27"),
        class_name=class_name,
        medium=medium,
        channel=channel,
        include_academic_programs=include_academic_programs,
    )
    return {"configured": True, "quote": quote}


@public_router.post("/admissions/apply", status_code=status.HTTP_201_CREATED)
def submit_public_admission_application(
    payload: PublicAdmissionApplicationPayload,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_public_db),
):
    """
    Official public admission application. Tenant is resolved from verified Origin hostname.
    Fees and admission model are always sourced from the open server-side session.
    Documents and payment are intentionally deferred to school review.
    """
    if payload.website_hp and payload.website_hp.strip():
        raise HTTPException(status_code=400, detail="Invalid submission payload.")
    if not payload.declaration_accepted or not payload.consent_to_contact:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Guardian declaration and contact consent are required.",
        )
    client_ip = (
        request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    if not check_inquiry_rate_limit(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many applications submitted recently. Please contact the admissions office.",
        )
    try:
        clean_phone = normalize_bd_phone(payload.guardian_phone)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(err))

    hostname = _public_site_origin_hostname(request)
    tenant_id, cfg, _, _ = _require_resolved_public_site(db, request, None, hostname)
    try:
        session_uuid = uuid.UUID(payload.session_id)
    except (ValueError, TypeError):
        raise HTTPException(status_code=422, detail="Invalid admission session.")
    session = (
        db.query(AdmissionSession)
        .filter(
            AdmissionSession.id == session_uuid,
            AdmissionSession.tenant_id == str(tenant_id),
            AdmissionSession.status == "OPEN",
        )
        .first()
    )
    today = datetime.date.today()
    if not session or (session.start_date and session.start_date > today) or (session.end_date and session.end_date < today):
        raise HTTPException(status_code=409, detail="This admission session is no longer accepting applications.")
    admission_cfg = cfg.admission_sections if isinstance(cfg.admission_sections, dict) else {}
    if not admission_cfg.get("online_application_enabled", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Online admission applications are currently paused by this institution.",
        )
    configured_classes = admission_cfg.get("eligible_classes")
    if not isinstance(configured_classes, list) or not configured_classes:
        configured_classes = list(session.class_fees.keys()) if isinstance(session.class_fees, dict) else []
    allowed_classes = {str(value).strip() for value in configured_classes if str(value).strip()}
    class_name = payload.class_name.strip()
    if class_name not in allowed_classes:
        raise HTTPException(status_code=422, detail="The selected class is not open for this admission session.")

    student_name = " ".join(payload.student_name.split())
    name_parts = student_name.split(" ", 1)
    first_name = name_parts[0][:100]
    last_name = (name_parts[1] if len(name_parts) > 1 else "-")[:100]

    # Idempotent duplicate submission guard for identical active application
    existing_app = (
        db.query(AdmissionApplication)
        .filter(
            AdmissionApplication.tenant_id == str(tenant_id),
            AdmissionApplication.session_id == session.id,
            AdmissionApplication.class_name == class_name,
            AdmissionApplication.guardian_phone == clean_phone,
            AdmissionApplication.date_of_birth == payload.date_of_birth,
            func.lower(AdmissionApplication.first_name) == first_name.lower(),
            func.lower(AdmissionApplication.last_name) == last_name.lower(),
            AdmissionApplication.status.in_(["SUBMITTED", "UNDER_REVIEW", "SHORTLISTED", "SELECTED", "ENROLLED"]),
        )
        .order_by(AdmissionApplication.created_at.desc())
        .first()
    )
    if existing_app:
        profile = get_institution_profile(db, str(tenant_id))
        school_name = profile.name or (cfg.brand_identity or {}).get("school_name") or "School"
        provisional = _ensure_provisional_receipt(db, str(tenant_id), existing_app, school_name)
        db.commit()
        db.refresh(provisional)
        return {
            "application_number": existing_app.application_number,
            "status": existing_app.status,
            "payment_status": existing_app.payment_status,
            "final_fee_payment_status": existing_app.final_fee_payment_status,
            "class_name": existing_app.class_name,
            "academic_year": existing_app.academic_year,
            "is_duplicate": True,
            "provisional_receipt": _serialize_public_receipt(provisional),
            "payment_options": _build_admission_payment_options(db, str(tenant_id), cfg, session, class_name),
            "tracking_path": "/api/v1/public/site/admissions/track",
            "message": "An active admission application for this student already exists. Use your application reference to track status.",
        }

    year = str(session.academic_year or "2026").strip()[:20]
    application_number = None
    for _ in range(5):
        candidate = f"ADM-{year}-{secrets.token_hex(4).upper()}"
        exists = db.query(AdmissionApplication.id).filter(
            AdmissionApplication.tenant_id == str(tenant_id),
            AdmissionApplication.application_number == candidate,
        ).first()
        if not exists:
            application_number = candidate
            break
    if not application_number:
        raise HTTPException(status_code=503, detail="Unable to allocate an application reference. Please retry.")

    now = datetime.datetime.now(datetime.timezone.utc)
    app_fee = session.application_fee or Decimal("0.00")
    fee_quote_snapshot = None
    try:
        from app.services.admission_fee_engine import (
            calculate_admission_fee_quote,
            extract_fee_matrix_from_session,
        )
        fee_matrix = extract_fee_matrix_from_session(
            session.class_fees if isinstance(session.class_fees, dict) else None,
            admission_cfg,
        )
        if fee_matrix:
            fee_quote_snapshot = calculate_admission_fee_quote(
                fee_matrix=fee_matrix,
                academic_year=year,
                class_name=class_name,
                medium=payload.medium or "Bangla",
                channel="ONLINE",
                include_academic_programs=bool(payload.include_academic_programs),
            )
    except Exception as exc:
        logger.warning("Fee quote snapshot skipped tenant=%s error=%s", tenant_id, type(exc).__name__)

    final_fee = (
        Decimal(str(fee_quote_snapshot["net_total"]))
        if fee_quote_snapshot
        else _resolve_expected_admission_fee(session, class_name, "FINAL_ADMISSION_FEE")
    )
    application = AdmissionApplication(
        tenant_id=str(tenant_id),
        session_id=session.id,
        admission_model=session.admission_model or "MODEL_B",
        application_number=application_number,
        status="SUBMITTED",
        academic_year=year,
        class_name=class_name,
        first_name=name_parts[0][:100],
        last_name=(name_parts[1] if len(name_parts) > 1 else "-")[:100],
        date_of_birth=payload.date_of_birth,
        gender=payload.gender,
        nationality="Bangladeshi",
        previous_school=payload.previous_school.strip() if payload.previous_school else None,
        father_name_en=payload.father_name.strip() if payload.father_name else None,
        mother_name_en=payload.mother_name.strip() if payload.mother_name else None,
        guardian_name=payload.guardian_name.strip(),
        guardian_relationship=payload.guardian_relationship.strip(),
        guardian_phone=clean_phone,
        guardian_email=payload.guardian_email.strip().lower() if payload.guardian_email else None,
        present_address=payload.present_address.strip(),
        permanent_address=payload.permanent_address.strip() if payload.permanent_address else None,
        address=payload.present_address.strip(),
        declaration_accepted=True,
        application_fee=app_fee,
        final_admission_fee=final_fee,
        payment_status="PENDING",
        final_fee_payment_status="PENDING",
        documents_metadata={
            "submission_channel": "PUBLIC_WEBSITE",
            "medium": (payload.medium or "Bangla"),
            "document_review": "PENDING",
            "contact_consent": {"accepted": True, "recorded_at": now.isoformat()},
            "fee_quote_snapshot": fee_quote_snapshot,
            "payment_submissions": [],
            "payment_intents": [],
        },
        submitted_at=now,
    )
    db.add(application)
    try:
        db.flush()
        profile = get_institution_profile(db, str(tenant_id))
        school_name = profile.name or (cfg.brand_identity or {}).get("school_name") or "School"
        provisional = _ensure_provisional_receipt(db, str(tenant_id), application, school_name)
        db.add(AuditLog(
            tenant_id=str(tenant_id),
            timestamp=now,
            actor_id="public_guardian",
            action_type="admission.application_submitted",
            target_entity=application.application_number,
            risk_level="Low",
            event_payload={
                "application_id": str(application.id),
                "class_name": class_name,
                "academic_year": year,
                "provisional_receipt_number": provisional.receipt_number,
            },
        ))
        db.commit()
        db.refresh(application)
        db.refresh(provisional)
    except Exception:
        db.rollback()
        logger.exception("Public admission application persistence failed")
        raise HTTPException(status_code=503, detail="Application could not be saved. Please retry or contact the school.")

    _set_public_rls_tenant(db, tenant_id)
    recipients = _resolve_lead_notification_recipients(db, str(tenant_id), cfg)
    profile = get_institution_profile(db, str(tenant_id))
    school_name = profile.name or (cfg.brand_identity or {}).get("school_name") or "School"
    queued_any = False
    for addr in recipients:
        try:
            item = enqueue_templated_email(
                db=db,
                tenant_id=str(tenant_id),
                to_email=addr,
                template_key="admission_inquiry_admin_alert",
                context={
                    "school_name": school_name,
                    "lead_reference": application.application_number,
                    "student_name": student_name,
                    "guardian_name": application.guardian_name,
                    "intended_class": class_name,
                    "contact_number": clean_phone,
                    "whatsapp_number": "",
                    "inquiry_message": (
                        f"Full online admission application submitted. Provisional receipt "
                        f"{provisional.receipt_number} issued. Payment & document verification pending."
                    ),
                    "dashboard_url": "/dashboard/admissions",
                },
                idempotency_key=f"public_admission_application:{application.id}:{addr}",
                commit=False,
            )
            if item:
                queued_any = True
                schedule_background_dispatch(background_tasks, db, item)
        except Exception as exc:
            logger.warning("Could not queue admission application notification for %s: %s", addr, type(exc).__name__)

    if application.guardian_email:
        try:
            g_item = enqueue_templated_email(
                db=db,
                tenant_id=str(tenant_id),
                to_email=application.guardian_email,
                template_key="admission_provisional_receipt",
                context={
                    "school_name": school_name,
                    "application_number": application.application_number,
                    "provisional_receipt_number": provisional.receipt_number,
                    "student_name": student_name,
                    "class_name": class_name,
                    "academic_year": year,
                    "guardian_name": application.guardian_name,
                },
                idempotency_key=f"admission_provisional_receipt:{application.id}:{application.guardian_email}",
                commit=False,
            )
            if g_item:
                queued_any = True
                schedule_background_dispatch(background_tasks, db, g_item)
        except Exception as exc:
            logger.warning("Could not queue guardian provisional receipt email: %s", type(exc).__name__)

    if queued_any:
        db.commit()

    return {
        "application_number": application.application_number,
        "status": application.status,
        "payment_status": application.payment_status,
        "final_fee_payment_status": application.final_fee_payment_status,
        "class_name": application.class_name,
        "academic_year": application.academic_year,
        "fee_quote": fee_quote_snapshot,
        "provisional_receipt": _serialize_public_receipt(provisional),
        "payment_options": _build_admission_payment_options(db, str(tenant_id), cfg, session, class_name),
        "tracking_path": "/api/v1/public/site/admissions/track",
        "message": "Application received and provisional receipt issued. Admission is pending payment verification and office approval.",
    }


@public_router.post("/admissions/manual-payment/evidence", status_code=status.HTTP_201_CREATED)
async def upload_public_admission_payment_evidence(
    request: Request,
    application_number: str = Form(..., min_length=4, max_length=64),
    guardian_phone: str = Form(..., min_length=7, max_length=32),
    file: UploadFile = File(...),
    db: Session = Depends(get_public_db),
):
    """
    Uploads private manual payment evidence (JPEG/PNG/WebP/PDF, max 5MB) bound strictly
    to an origin-resolved tenant and verified (application_number, guardian_phone).
    Files are ALWAYS stored with is_public=False.
    """
    client_ip = (
        request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    if not check_inquiry_rate_limit(client_ip):
        raise HTTPException(status_code=429, detail="Too many requests. Please wait before retrying.")
    try:
        clean_phone = normalize_bd_phone(guardian_phone)
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err))

    hostname = _public_site_origin_hostname(request)
    tenant_id, _, _, _ = _require_resolved_public_site(db, request, None, hostname)
    app_row = (
        db.query(AdmissionApplication)
        .filter(
            AdmissionApplication.tenant_id == str(tenant_id),
            AdmissionApplication.application_number == application_number.strip(),
            AdmissionApplication.guardian_phone == clean_phone,
        )
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=404, detail="No matching admission application found.")

    allowed_mimes = {"image/jpeg", "image/png", "image/webp", "application/pdf"}
    allowed_exts = {"jpg", "jpeg", "png", "webp", "pdf"}
    filename = (file.filename or "evidence").strip()
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if (file.content_type or "").lower() not in allowed_mimes or ext not in allowed_exts:
        raise HTTPException(
            status_code=400,
            detail="Only JPEG, PNG, WebP images or PDF receipts are permitted.",
        )
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Evidence file must be 5 MB or smaller.")

    try:
        asset = StorageService.upload_file(
            db=db,
            tenant_id=str(tenant_id),
            category="admissions",
            file_name=filename,
            file_bytes=content,
            is_public=False,
            uploaded_by_user_id="public_guardian",
            custom_metadata={
                "purpose": "admission_payment_evidence",
                "application_id": str(app_row.id),
                "application_number": app_row.application_number,
            },
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "asset_id": str(asset.id),
        "filename": asset.file_name,
        "content_type": asset.mime_type,
        "size_bytes": asset.file_size_bytes,
        "private": True,
    }


@public_router.post("/admissions/manual-payment", status_code=status.HTTP_201_CREATED)
def submit_public_admission_manual_payment(
    payload: PublicManualPaymentPayload,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_public_db),
):
    """
    Guardian submits manual payment evidence (bKash/Nagad/Rocket/Bank/Counter) for admin review.
    Never marks payment PAID directly; transitions to UNDER_REVIEW and enforces duplicate TxID checks.
    """
    client_ip = (
        request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    if not check_inquiry_rate_limit(client_ip):
        raise HTTPException(status_code=429, detail="Too many submissions. Please contact the admissions office.")
    try:
        clean_phone = normalize_bd_phone(payload.guardian_phone)
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err))

    hostname = _public_site_origin_hostname(request)
    tenant_id, cfg, _, _ = _require_resolved_public_site(db, request, None, hostname)
    tid = str(tenant_id)
    app_row = (
        db.query(AdmissionApplication)
        .filter(
            AdmissionApplication.tenant_id == tid,
            AdmissionApplication.application_number == payload.application_number.strip(),
            AdmissionApplication.guardian_phone == clean_phone,
        )
        .with_for_update()
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=404, detail="No matching admission application found.")

    tx_id = payload.transaction_id.strip()
    if _find_duplicate_tx_reference(db, tid, tx_id):
        raise HTTPException(
            status_code=409,
            detail="This transaction ID has already been submitted or verified. Contact the school office if this is an error.",
        )

    verified_evidence_id: Optional[str] = None
    if payload.evidence_asset_id:
        try:
            ev_uuid = uuid.UUID(payload.evidence_asset_id.strip())
        except (ValueError, TypeError):
            raise HTTPException(status_code=422, detail="Invalid evidence asset ID.")
        ev_row = (
            db.query(UploadedAsset)
            .filter(
                UploadedAsset.id == ev_uuid,
                UploadedAsset.tenant_id == tid,
                UploadedAsset.is_public == False,
            )
            .first()
        )
        if not ev_row:
            raise HTTPException(status_code=404, detail="Referenced payment evidence file was not found.")
        verified_evidence_id = str(ev_row.id)

    now = datetime.datetime.now(datetime.timezone.utc)
    submission_id = f"SUB-{secrets.token_hex(4).upper()}"
    docs = dict(app_row.documents_metadata) if isinstance(app_row.documents_metadata, dict) else {}
    subs = list(docs.get("payment_submissions") or [])
    entry = {
        "submission_id": submission_id,
        "fee_category": payload.fee_category,
        "payment_channel": payload.payment_channel.strip(),
        "payment_method": payload.payment_channel.strip(),
        "sender_number": payload.sender_number.strip(),
        "transaction_id": tx_id,
        "transaction_reference": tx_id,
        "amount_paid": float(payload.amount_paid),
        "currency": "BDT",
        "paid_at": (payload.paid_at or now.isoformat()).strip(),
        "evidence_asset_id": verified_evidence_id,
        "notes": (payload.notes or "").strip() or None,
        "status": "UNDER_REVIEW",
        "submitted_via": "PUBLIC_WEBSITE",
        "submitted_at": now.isoformat(),
    }
    subs.append(entry)
    docs["payment_submissions"] = subs
    app_row.documents_metadata = docs
    if payload.fee_category == "APPLICATION_FEE":
        app_row.payment_status = "UNDER_REVIEW"
    else:
        app_row.final_fee_payment_status = "UNDER_REVIEW"

    db.add(AuditLog(
        tenant_id=tid,
        timestamp=now,
        actor_id="public_guardian",
        action_type="admission.manual_payment_submitted",
        target_entity=app_row.application_number,
        risk_level="Low",
        event_payload={
            "submission_id": submission_id,
            "fee_category": payload.fee_category,
            "payment_channel": entry["payment_channel"],
            "transaction_id": tx_id,
            "amount_paid": entry["amount_paid"],
            "has_evidence": bool(verified_evidence_id),
        },
    ))
    db.commit()
    db.refresh(app_row)

    _set_public_rls_tenant(db, tid)
    recipients = _resolve_lead_notification_recipients(db, tid, cfg)
    profile = get_institution_profile(db, tid)
    school_name = profile.name or (cfg.brand_identity or {}).get("school_name") or "School"
    for addr in recipients:
        try:
            item = enqueue_templated_email(
                db=db,
                tenant_id=tid,
                to_email=addr,
                template_key="admission_inquiry_admin_alert",
                context={
                    "school_name": school_name,
                    "lead_reference": app_row.application_number,
                    "student_name": f"{app_row.first_name} {app_row.last_name}".strip(),
                    "guardian_name": app_row.guardian_name,
                    "intended_class": app_row.class_name,
                    "contact_number": clean_phone,
                    "whatsapp_number": "",
                    "inquiry_message": (
                        f"Manual payment submitted ({entry['payment_channel']}, Trx: {tx_id}, "
                        f"BDT {entry['amount_paid']}). Admin verification required."
                    ),
                    "dashboard_url": "/dashboard/admissions",
                },
                idempotency_key=f"admission_manual_payment:{submission_id}:{addr}",
                commit=False,
            )
            if item:
                schedule_background_dispatch(background_tasks, db, item)
        except Exception as exc:
            logger.warning("Could not queue manual payment notification: %s", type(exc).__name__)
    if recipients:
        db.commit()

    return {
        "submission_id": submission_id,
        "application_number": app_row.application_number,
        "fee_category": payload.fee_category,
        "payment_status": app_row.payment_status if payload.fee_category == "APPLICATION_FEE" else app_row.final_fee_payment_status,
        "message": "Manual payment evidence received and queued for office verification. Admission is not confirmed until verified.",
    }


@public_router.post("/admissions/payment-intent")
def create_public_admission_payment_intent(
    payload: PublicPaymentIntentPayload,
    request: Request,
    db: Session = Depends(get_public_db),
):
    """
    Creates a server-side payment intent for live gateway checkout ONLY when gateway
    credentials are configured. Returns HTTP 503 truthfully when live gateway is inactive,
    preserving office and manual payment paths. Never marks payment paid.
    """
    if not _is_live_admission_gateway_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Online payment gateway is not currently active for live checkout. "
                "Please complete payment at the school office counter or submit manual payment evidence."
            ),
        )
    client_ip = (
        request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    if not check_inquiry_rate_limit(client_ip):
        raise HTTPException(status_code=429, detail="Too many requests. Please retry shortly.")
    try:
        clean_phone = normalize_bd_phone(payload.guardian_phone)
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err))

    hostname = _public_site_origin_hostname(request)
    tenant_id, _, _, _ = _require_resolved_public_site(db, request, None, hostname)
    tid = str(tenant_id)
    app_row = (
        db.query(AdmissionApplication)
        .filter(
            AdmissionApplication.tenant_id == tid,
            AdmissionApplication.application_number == payload.application_number.strip(),
            AdmissionApplication.guardian_phone == clean_phone,
        )
        .with_for_update()
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=404, detail="No matching admission application found.")

    expected_amount = (
        Decimal(str(app_row.application_fee or 0))
        if payload.fee_category == "APPLICATION_FEE"
        else Decimal(str(app_row.final_admission_fee or 0))
    )
    if expected_amount <= Decimal("0.00"):
        raise HTTPException(status_code=409, detail="No payable fee balance is configured for this category.")

    now = datetime.datetime.now(datetime.timezone.utc)
    payment_ref = f"ADMPAY-{app_row.academic_year}-{secrets.token_hex(5).upper()}"
    gw = payload.gateway.lower()
    docs = dict(app_row.documents_metadata) if isinstance(app_row.documents_metadata, dict) else {}
    intents = list(docs.get("payment_intents") or [])
    intents.append({
        "payment_reference": payment_ref,
        "gateway": gw,
        "fee_category": payload.fee_category,
        "expected_amount": float(expected_amount),
        "currency": "BDT",
        "status": "PENDING",
        "created_at": now.isoformat(),
    })
    docs["payment_intents"] = intents
    app_row.documents_metadata = docs
    db.commit()

    base_checkout = str(settings.PAYMENT_CHECKOUT_BASE_URL).rstrip("/")
    return {
        "payment_reference": payment_ref,
        "gateway": gw,
        "fee_category": payload.fee_category,
        "amount": float(expected_amount),
        "currency": "BDT",
        "status": "PENDING",
        "checkout_url": f"{base_checkout}/{gw}?reference={payment_ref}",
    }


@public_router.post("/admissions/webhook/{gateway}")
async def handle_public_admission_payment_webhook(
    gateway: str,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_public_db),
):
    """
    Cryptographically signed, replay-protected webhook for verified live admission payments.
    Never trusts browser redirects. Validates HMAC-SHA256 signature, event replay ledger,
    currency (BDT), exact server-side expected amount, and tenant-scoped reference.
    """
    secret = (getattr(settings, "PAYMENT_WEBHOOK_SECRET", None) or "").strip()
    if not secret:
        raise HTTPException(status_code=503, detail="Admission payment webhook is not configured.")

    raw_body = await request.body()
    sig_header = (request.headers.get("x-signature") or "").strip().lower()
    expected_sig = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    if not sig_header or not hmac.compare_digest(expected_sig, sig_header):
        logger.warning("admission webhook: invalid signature gateway=%s", gateway)
        raise HTTPException(status_code=401, detail="Invalid webhook signature.")

    try:
        data = json.loads(raw_body.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(status_code=400, detail="Invalid JSON webhook body.")

    if str(data.get("status") or "").upper() != "SUCCESS":
        return {"status": "IGNORED", "reason": "Non-success gateway event."}

    gw_key = f"admission:{gateway.strip().lower()}"
    event_id = str(data.get("event_id") or data.get("transaction_id") or "").strip()
    payment_ref = str(data.get("payment_reference") or "").strip()
    app_number = str(data.get("application_number") or "").strip()
    currency = str(data.get("currency") or "").strip().upper()
    if not event_id or (not payment_ref and not app_number):
        raise HTTPException(status_code=400, detail="Missing event_id or payment reference.")
    if currency != "BDT":
        raise HTTPException(status_code=409, detail="Payment currency mismatch; expected BDT.")

    # Replay protection check
    existing_evt = (
        db.query(BillingWebhookEvent)
        .filter(
            BillingWebhookEvent.gateway == gw_key,
            BillingWebhookEvent.event_id == event_id,
            BillingWebhookEvent.processed == True,
        )
        .first()
    )
    if existing_evt:
        return {"status": "ALREADY_PROCESSED", "event_id": event_id}

    # Locate matching application by stored intent payment_reference (never trust tenant_id from body)
    matched_app: Optional[AdmissionApplication] = None
    matched_intent: Optional[Dict[str, Any]] = None
    candidates = db.query(AdmissionApplication).filter(
        AdmissionApplication.application_number == app_number
    ).all() if app_number else db.query(AdmissionApplication).all()
    for cand in candidates:
        docs = cand.documents_metadata if isinstance(cand.documents_metadata, dict) else {}
        for intent in docs.get("payment_intents") or []:
            if isinstance(intent, dict) and payment_ref and intent.get("payment_reference") == payment_ref:
                matched_app = cand
                matched_intent = intent
                break
        if matched_app:
            break

    if not matched_app or not matched_intent:
        raise HTTPException(status_code=404, detail="Unknown admission payment reference.")

    if matched_intent.get("status") == "PAID":
        return {"status": "ALREADY_PROCESSED", "event_id": event_id, "payment_reference": payment_ref}

    try:
        paid_amount = Decimal(str(data.get("amount")))
        expected_amount = Decimal(str(matched_intent.get("expected_amount")))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid payment amount format.")
    if paid_amount != expected_amount:
        logger.error(
            "admission webhook amount mismatch ref=%s paid=%s expected=%s",
            payment_ref,
            paid_amount,
            expected_amount,
        )
        raise HTTPException(status_code=409, detail="Payment amount mismatch.")

    tid = str(matched_app.tenant_id)
    fee_category = str(matched_intent.get("fee_category") or "APPLICATION_FEE")
    tx_ref = str(data.get("transaction_id") or event_id)[:100]
    now = datetime.datetime.now(datetime.timezone.utc)

    # Ensure no duplicate receipt created for same application + fee_category
    existing_rcp = (
        db.query(AdmissionReceipt)
        .filter(
            AdmissionReceipt.tenant_id == tid,
            AdmissionReceipt.application_id == matched_app.id,
            AdmissionReceipt.fee_category == fee_category,
        )
        .first()
    )
    if existing_rcp:
        return {"status": "ALREADY_PROCESSED", "receipt_number": existing_rcp.receipt_number}

    rcp_num = f"RCP-{matched_app.academic_year}-{secrets.token_hex(4).upper()}"
    profile = get_institution_profile(db, tid)
    snapshot = {
        "receipt_type": "FINAL",
        "receipt_number": rcp_num,
        "status": "VERIFIED",
        "application_number": matched_app.application_number,
        "student_name": f"{matched_app.first_name} {matched_app.last_name}".strip(),
        "class_name": matched_app.class_name,
        "academic_year": matched_app.academic_year,
        "school_name": profile.name or "School",
        "fee_category": fee_category,
        "amount_paid": float(paid_amount),
        "currency": "BDT",
        "payment_method": gateway.upper(),
        "transaction_reference": tx_ref,
        "payment_reference": payment_ref,
        "verified_via": "SIGNED_WEBHOOK",
        "issued_at": now.isoformat(),
        "institution_tenant_id": tid,
    }
    rcp = AdmissionReceipt(
        tenant_id=tid,
        receipt_number=rcp_num,
        application_id=matched_app.id,
        student_id=matched_app.enrolled_student_id,
        invoice_id=matched_app.invoice_id if fee_category == "APPLICATION_FEE" else matched_app.final_invoice_id,
        amount_paid=paid_amount,
        currency="BDT",
        payment_method=gateway.upper(),
        transaction_reference=tx_ref,
        fee_category=fee_category,
        receipt_payload=snapshot,
        issued_by_user_id=f"webhook:{gateway.lower()}",
        issued_at=now,
    )
    db.add(rcp)

    # Mark intent PAID
    docs = dict(matched_app.documents_metadata) if isinstance(matched_app.documents_metadata, dict) else {}
    updated_intents = []
    for item in docs.get("payment_intents") or []:
        if isinstance(item, dict) and item.get("payment_reference") == payment_ref:
            item = {**item, "status": "PAID", "transaction_id": tx_ref, "verified_at": now.isoformat()}
        updated_intents.append(item)
    docs["payment_intents"] = updated_intents
    matched_app.documents_metadata = docs

    if fee_category == "APPLICATION_FEE":
        matched_app.payment_status = "PAID"
        inv_id = matched_app.invoice_id
    else:
        matched_app.final_fee_payment_status = "PAID"
        inv_id = matched_app.final_invoice_id
        if matched_app.status in ("SELECTED", "UNDER_REVIEW"):
            matched_app.status = "APPROVED"

    if inv_id:
        inv = db.query(Invoice).filter(Invoice.id == inv_id, Invoice.tenant_id == tid).first()
        if inv:
            inv.status = InvoiceStatus.PAID.value
            inv.paid_amount = paid_amount

    db.add(BillingWebhookEvent(
        gateway=gw_key,
        event_id=event_id,
        signature_hash=hashlib.sha256(sig_header.encode("utf-8")).hexdigest(),
        payload={"payment_reference": payment_ref, "amount": float(paid_amount), "currency": "BDT", "status": "SUCCESS"},
        processed=True,
        processed_at=now,
    ))
    db.add(AuditLog(
        tenant_id=tid,
        timestamp=now,
        actor_id=f"webhook:{gateway.lower()}",
        action_type="admission.gateway_payment_verified",
        target_entity=matched_app.application_number,
        risk_level="Low",
        event_payload={
            "payment_reference": payment_ref,
            "receipt_number": rcp_num,
            "fee_category": fee_category,
            "amount_paid": float(paid_amount),
            "currency": "BDT",
            "gateway": gateway.lower(),
        },
    ))
    db.commit()

    if matched_app.guardian_email:
        try:
            mail = enqueue_templated_email(
                db=db,
                tenant_id=tid,
                to_email=matched_app.guardian_email,
                template_key="admission_payment_verified",
                context={
                    "school_name": profile.name or "School",
                    "application_number": matched_app.application_number,
                    "receipt_number": rcp_num,
                    "amount": f"{paid_amount:.2f}",
                    "currency": "BDT",
                    "payment_method": gateway.upper(),
                    "guardian_name": matched_app.guardian_name,
                },
                idempotency_key=f"admission_payment_verified:{rcp.id}",
                commit=True,
            )
            if mail:
                schedule_background_dispatch(background_tasks, db, mail)
        except Exception as exc:
            logger.warning("Could not queue webhook payment receipt email: %s", type(exc).__name__)

    return {
        "status": "VERIFIED",
        "event_id": event_id,
        "payment_reference": payment_ref,
        "receipt_number": rcp_num,
        "fee_category": fee_category,
    }


@public_router.get("/admissions/track")
def track_public_admission_status(
    request: Request,
    application_number: str = Query(..., min_length=4, max_length=64),
    phone_last4: str = Query(..., min_length=4, max_length=4, pattern=r"^\d{4}$"),
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    db: Session = Depends(get_public_db),
):
    """
    Privacy-safe public status check requiring BOTH application/lead reference AND
    matching last 4 digits of the registered guardian contact number.
    Never exposes PII (phone, address, parent details, or fees).
    """
    tenant_id, _, _, _ = _require_resolved_public_site(db, request, slug, hostname)
    ref = application_number.strip()

    app_row = (
        db.query(AdmissionApplication)
        .filter(
            AdmissionApplication.tenant_id == str(tenant_id),
            AdmissionApplication.application_number == ref,
        )
        .first()
    )
    if app_row:
        digits = "".join(ch for ch in (app_row.guardian_phone or "") if ch.isdigit())
        if not digits.endswith(phone_last4):
            raise HTTPException(status_code=404, detail="No matching application or inquiry found.")
        receipts = (
            db.query(AdmissionReceipt)
            .filter(
                AdmissionReceipt.tenant_id == str(tenant_id),
                AdmissionReceipt.application_id == app_row.id,
            )
            .all()
        )
        provisional_num = next(
            (r.receipt_number for r in receipts if r.fee_category == "PROVISIONAL_APPLICATION"),
            None,
        )
        final_num = next(
            (r.receipt_number for r in receipts if r.fee_category != "PROVISIONAL_APPLICATION"),
            None,
        )
        return {
            "record_type": "APPLICATION",
            "reference_number": app_row.application_number,
            "class_name": app_row.class_name,
            "academic_year": app_row.academic_year,
            "status": app_row.status,
            "payment_status": app_row.payment_status,
            "final_fee_payment_status": app_row.final_fee_payment_status,
            "provisional_receipt_number": provisional_num,
            "final_receipt_number": final_num,
            "updated_at": app_row.updated_at.isoformat() if app_row.updated_at else None,
        }

    lead_row = (
        db.query(AdmissionLead)
        .filter(
            AdmissionLead.tenant_id == str(tenant_id),
            AdmissionLead.lead_reference == ref,
        )
        .first()
    )
    if lead_row:
        digits = "".join(ch for ch in (lead_row.contact_number or "") if ch.isdigit())
        if not digits.endswith(phone_last4):
            raise HTTPException(status_code=404, detail="No matching application or inquiry found.")
        return {
            "record_type": "INQUIRY_LEAD",
            "reference_number": lead_row.lead_reference,
            "class_name": lead_row.intended_class,
            "academic_year": None,
            "status": lead_row.status,
            "updated_at": lead_row.updated_at.isoformat() if lead_row.updated_at else None,
        }

    raise HTTPException(status_code=404, detail="No matching application or inquiry found.")


# ==============================================================================
# 2. UNIFIED EDUCATION OS WEBSITE ADMIN API (/api/v1/website/admin/*)
# ==============================================================================

@admin_router.get("/config")
def get_admin_website_config(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    cfg = get_or_create_website_config(db, tenant_id)
    profile = get_institution_profile(db, tenant_id)
    return {
        "config": _serialize_config(cfg),
        "school_profile": {
            "school_name": profile.name,
            "address": profile.address,
            "contact_phone": profile.phone,
            "contact_email": profile.email,
            "academic_year": profile.academic_year,
            "logo_url": profile.logo_url,
            "tagline": profile.tagline,
        },
    }


@admin_router.patch("/config")
def update_admin_website_config(
    payload: WebsiteConfigPatchPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    cfg = get_or_create_website_config(db, tenant_id)
    tid = str(tenant_id)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")

    if payload.slug is not None:
        try:
            clean_slug = sanitize_slug(payload.slug)
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))
        conflict = (
            db.query(WebsiteConfig)
            .filter(WebsiteConfig.slug == clean_slug, WebsiteConfig.id != cfg.id)
            .first()
        )
        if conflict:
            raise HTTPException(status_code=409, detail="This website slug is already in use by another institution.")
        cfg.slug = clean_slug

    for field in (
        "theme_config",
        "brand_identity",
        "home_sections",
        "about_sections",
        "academics_sections",
        "admission_sections",
        "seo_settings",
    ):
        val = getattr(payload, field)
        if val is not None:
            merged = dict(getattr(cfg, field) or {})
            merged.update(val)
            setattr(cfg, field, merged)

    cfg.updated_by_user_id = actor_id
    if cfg.workflow_status == "PUBLISHED":
        cfg.workflow_status = "DRAFT"

    db.add(
        WebsiteContentRevision(
            tenant_id=tid,
            website_config_id=cfg.id,
            revision_number=cfg.revision_number or 1,
            workflow_status="DRAFT",
            change_summary=payload.change_summary or "Draft content updated",
            snapshot=extract_config_snapshot(cfg),
            author_user_id=actor_id,
        )
    )
    db.add(
        AuditLog(
            tenant_id=tid,
            actor_id=actor_id,
            action_type="website.draft_updated",
            target_entity=f"WebsiteConfig:{cfg.id}",
            event_payload={"change_summary": payload.change_summary},
            risk_level="Low",
        )
    )
    db.commit()
    db.refresh(cfg)
    return {"message": "Website draft saved.", "config": _serialize_config(cfg)}


@admin_router.post("/workflow/{action}")
def run_website_workflow_action(
    action: str,
    payload: WebsiteWorkflowPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    act = action.strip().lower()
    if act in {"approve", "publish", "schedule", "archive", "rollback"}:
        role = str(claims.get("role") or "").lower()
        if role not in {"admin", "superadmin"}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Publishing, approval, archival, and rollback require School Admin or Superadmin privileges.",
            )

    cfg = get_or_create_website_config(db, tenant_id)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    try:
        updated = apply_website_workflow_action(
            db,
            cfg,
            act,
            actor_id,
            change_summary=payload.change_summary,
            scheduled_publish_at=payload.scheduled_publish_at,
            rollback_revision_id=payload.rollback_revision_id,
        )
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))
    except LookupError as err:
        raise HTTPException(status_code=404, detail=str(err))

    return {"message": f"Workflow action '{act}' completed.", "config": _serialize_config(updated)}


@admin_router.get("/revisions")
def list_website_revisions(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    rows = (
        db.query(WebsiteContentRevision)
        .filter(WebsiteContentRevision.tenant_id == str(tenant_id))
        .order_by(WebsiteContentRevision.created_at.desc())
        .limit(30)
        .all()
    )
    return {
        "revisions": [
            {
                "id": str(r.id),
                "revision_number": r.revision_number,
                "workflow_status": r.workflow_status,
                "change_summary": r.change_summary,
                "author_user_id": r.author_user_id,
                "publisher_user_id": r.publisher_user_id,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


# --- Unified Admin Notice Endpoints (Same authoritative `notices` table!) ---

@admin_router.get("/notices")
def list_admin_website_notices(
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.NOTICES_READ])),
):
    q = db.query(Notice).filter(Notice.tenant_id == str(tenant_id))
    if category and category.strip().upper() != "ALL":
        q = q.filter(Notice.category == category.strip().upper())
    rows = q.order_by(Notice.is_pinned.desc(), Notice.created_at.desc()).limit(100).all()
    return {"notices": [_serialize_admin_notice(n) for n in rows]}


@admin_router.post("/notices", status_code=status.HTTP_201_CREATED)
def create_admin_website_notice(
    payload: AdminNoticeUpsertPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.NOTICES_CREATE])),
):
    tid = str(tenant_id)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    cat = (payload.category or "GENERAL").strip().upper()
    if cat not in ALLOWED_NOTICE_CATEGORIES:
        cat = "GENERAL"

    author_uuid = None
    try:
        author_uuid = uuid.UUID(actor_id)
    except ValueError:
        pass

    notice = Notice(
        tenant_id=tid,
        memo_no=payload.memo_no,
        title=payload.title.strip(),
        content=payload.content.strip(),
        official_notice=payload.content.strip(),
        category=cat,
        target_audience=(payload.target_audience or "ALL").strip().upper(),
        target_class=payload.target_class,
        is_public=bool(payload.is_public),
        is_pinned=bool(payload.is_pinned),
        is_published=bool(payload.is_published),
        workflow_status=(payload.workflow_status or ("PUBLISHED" if payload.is_published else "DRAFT")).upper(),
        status="Published" if payload.is_published else "Draft",
        attachment_url=payload.attachment_url,
        expiry_date=payload.expiry_date,
        scheduled_publish_at=payload.scheduled_publish_at,
        created_by=actor_id,
        created_by_user_id=author_uuid,
    )
    db.add(notice)
    db.flush()
    emit_website_sync_event(
        db,
        tenant_id=tid,
        event_type="NOTICE_UPDATED",
        entity_type="Notice",
        entity_id=str(notice.id),
        payload={"title": notice.title, "is_public": notice.is_public, "category": notice.category},
    )
    db.commit()
    db.refresh(notice)
    return _serialize_admin_notice(notice)


@admin_router.patch("/notices/{notice_id}")
def update_admin_website_notice(
    notice_id: uuid.UUID,
    payload: AdminNoticePatchPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.NOTICES_CREATE])),
):
    tid = str(tenant_id)
    notice = db.query(Notice).filter(Notice.id == notice_id, Notice.tenant_id == tid).first()
    if not notice:
        raise HTTPException(status_code=404, detail="Notice not found.")

    data = payload.model_dump(exclude_unset=True)
    if "category" in data and data["category"]:
        cat = str(data["category"]).strip().upper()
        data["category"] = cat if cat in ALLOWED_NOTICE_CATEGORIES else "GENERAL"
    if "content" in data and data["content"] is not None:
        notice.official_notice = data["content"]
    if "is_published" in data:
        notice.status = "Published" if data["is_published"] else "Draft"
    if "workflow_status" in data and data["workflow_status"]:
        wf = str(data["workflow_status"]).upper()
        data["workflow_status"] = wf
        if wf == "ARCHIVED":
            notice.is_published = False
            notice.is_public = False
            notice.status = "Archived"

    for k, v in data.items():
        setattr(notice, k, v)

    emit_website_sync_event(
        db,
        tenant_id=tid,
        event_type="NOTICE_UPDATED",
        entity_type="Notice",
        entity_id=str(notice.id),
        payload={"title": notice.title, "is_public": notice.is_public, "workflow_status": notice.workflow_status},
    )
    db.commit()
    db.refresh(notice)
    return _serialize_admin_notice(notice)


# --- Admission Lead CRM ---

@admin_router.get("/leads")
def list_admin_admission_leads(
    status_filter: Optional[str] = Query(None, alias="status"),
    intended_class: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.ADMISSIONS_LEADS_READ])),
):
    query = db.query(AdmissionLead).filter(AdmissionLead.tenant_id == str(tenant_id))
    if status_filter and status_filter.strip().upper() != "ALL":
        query = query.filter(AdmissionLead.status == status_filter.strip().upper())
    if intended_class and intended_class.strip().upper() != "ALL":
        query = query.filter(AdmissionLead.intended_class == intended_class.strip())
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                AdmissionLead.guardian_name.ilike(term),
                AdmissionLead.student_name.ilike(term),
                AdmissionLead.contact_number.ilike(term),
                AdmissionLead.lead_reference.ilike(term),
            )
        )

    rows = query.order_by(AdmissionLead.created_at.desc()).limit(200).all()
    counts: Dict[str, int] = {st: 0 for st in ALLOWED_LEAD_STATUSES}
    for r in rows:
        if r.status in counts:
            counts[r.status] += 1

    total = len(rows)
    contacted_or_further = sum(
        counts.get(st, 0)
        for st in ("CONTACTED", "INTERESTED", "APPLICATION_STARTED", "DOCUMENTS_PENDING", "ADMITTED")
    )
    app_started_or_further = sum(
        counts.get(st, 0) for st in ("APPLICATION_STARTED", "DOCUMENTS_PENDING", "ADMITTED")
    )
    admitted_count = counts.get("ADMITTED", 0)

    cfg = get_or_create_website_config(db, str(tenant_id))
    notification_emails = _resolve_lead_notification_recipients(db, str(tenant_id), cfg)

    return {
        "total": total,
        "status_counts": counts,
        "conversion_metrics": {
            "total": total,
            "contacted_or_further": contacted_or_further,
            "application_started_or_further": app_started_or_further,
            "admitted": admitted_count,
            "closed": counts.get("CLOSED", 0),
            "contacted_rate_pct": round((contacted_or_further / total) * 100, 1) if total else 0.0,
            "admitted_rate_pct": round((admitted_count / total) * 100, 1) if total else 0.0,
        },
        "notification_emails": notification_emails,
        "leads": [
            {
                "id": str(r.id),
                "lead_reference": r.lead_reference,
                "guardian_name": r.guardian_name,
                "contact_number": r.contact_number,
                "whatsapp_number": r.whatsapp_number,
                "student_name": r.student_name,
                "intended_class": r.intended_class,
                "previous_school": r.previous_school,
                "inquiry_message": r.inquiry_message,
                "consent_to_contact": bool(r.consent_to_contact),
                "status": r.status,
                "source": r.source,
                "follow_up_notes": r.follow_up_notes,
                "follow_up_date": r.follow_up_date.isoformat() if r.follow_up_date else None,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "updated_at": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in rows
        ],
    }


@admin_router.get("/leads/export")
def export_admin_admission_leads_csv(
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.ADMISSIONS_LEADS_READ])),
):
    """Authorized-only CSV export of admission leads with formula-injection neutralization."""
    query = db.query(AdmissionLead).filter(AdmissionLead.tenant_id == str(tenant_id))
    if status_filter and status_filter.strip().upper() != "ALL":
        query = query.filter(AdmissionLead.status == status_filter.strip().upper())
    rows = query.order_by(AdmissionLead.created_at.desc()).limit(1000).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "lead_reference",
        "student_name",
        "intended_class",
        "guardian_name",
        "contact_number",
        "whatsapp_number",
        "previous_school",
        "status",
        "source",
        "consent_to_contact",
        "follow_up_notes",
        "created_at",
    ])
    for r in rows:
        writer.writerow([
            _csv_safe(r.lead_reference),
            _csv_safe(r.student_name),
            _csv_safe(r.intended_class),
            _csv_safe(r.guardian_name),
            _csv_safe(r.contact_number),
            _csv_safe(r.whatsapp_number),
            _csv_safe(r.previous_school),
            _csv_safe(r.status),
            _csv_safe(r.source),
            "YES" if r.consent_to_contact else "NO",
            _csv_safe(r.follow_up_notes),
            r.created_at.isoformat() if r.created_at else "",
        ])

    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="admission-leads.csv"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@admin_router.post("/leads/test-notification")
def test_admin_lead_email_notification(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.ADMISSIONS_LEADS_MANAGE])),
):
    """Tests enqueueing & dispatching an admission inquiry notification to configured admin recipients."""
    cfg = get_or_create_website_config(db, str(tenant_id))
    recipients = _resolve_lead_notification_recipients(db, str(tenant_id), cfg)
    if not recipients:
        raise HTTPException(status_code=400, detail="No notification_emails configured for admission leads.")

    profile = get_institution_profile(db, str(tenant_id))
    school_name = profile.name or (cfg.brand_identity or {}).get("school_name") or "EducationOS Institution"
    results: List[Dict[str, Any]] = []
    nonce = uuid.uuid4().hex[:8]
    for addr in recipients:
        item = enqueue_templated_email(
            db=db,
            tenant_id=str(tenant_id),
            to_email=addr,
            template_key="admission_inquiry_admin_alert",
            context={
                "school_name": school_name,
                "lead_reference": f"TEST-{nonce.upper()}",
                "student_name": "Verification Test Inquiry",
                "guardian_name": "Education OS Admin QA",
                "intended_class": "Play Group",
                "contact_number": profile.phone or "01971122084",
                "whatsapp_number": "",
                "inquiry_message": "Automated notification pipeline verification test.",
                "dashboard_url": "/dashboard/website",
            },
            idempotency_key=f"lead_test:{tenant_id}:{nonce}:{addr}",
            commit=True,
        )
        if item:
            send_res = dispatch_email_outbox_item(db, item.id)
            results.append({
                "recipient": addr,
                "outbox_id": str(item.id),
                "delivery_status": send_res.status,
                "delivered": bool(send_res.delivered),
                "provider": send_res.provider,
                "error": send_res.error,
            })

    db.add(
        AuditLog(
            tenant_id=str(tenant_id),
            actor_id=str(claims.get("user_id") or claims.get("sub") or "admin"),
            action_type="admission_lead.notification_test",
            target_entity=f"WebsiteConfig:{cfg.id}",
            event_payload={"results": results},
            risk_level="Low",
        )
    )
    db.commit()
    return {"recipients": recipients, "results": results}


@admin_router.patch("/leads/{lead_id}")
def update_admin_admission_lead(
    lead_id: uuid.UUID,
    payload: LeadUpdatePayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.ADMISSIONS_LEADS_MANAGE])),
):
    tid = str(tenant_id)
    lead = db.query(AdmissionLead).filter(AdmissionLead.id == lead_id, AdmissionLead.tenant_id == tid).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Admission lead not found.")

    if payload.status is not None:
        new_st = payload.status.strip().upper()
        if new_st not in ALLOWED_LEAD_STATUSES:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid lead status. Allowed: {', '.join(ALLOWED_LEAD_STATUSES)}",
            )
        lead.status = new_st

    if payload.follow_up_notes is not None:
        lead.follow_up_notes = payload.follow_up_notes.strip()
    if payload.follow_up_date is not None:
        lead.follow_up_date = payload.follow_up_date
    if payload.assigned_to_user_id is not None:
        lead.assigned_to_user_id = payload.assigned_to_user_id

    db.add(
        AuditLog(
            tenant_id=tid,
            actor_id=str(claims.get("user_id") or claims.get("sub") or "admin"),
            action_type="admission_lead.updated",
            target_entity=f"AdmissionLead:{lead.id}",
            event_payload={"status": lead.status, "lead_reference": lead.lead_reference},
            risk_level="Low",
        )
    )
    db.commit()
    db.refresh(lead)
    return {
        "id": str(lead.id),
        "lead_reference": lead.lead_reference,
        "status": lead.status,
        "follow_up_notes": lead.follow_up_notes,
        "follow_up_date": lead.follow_up_date.isoformat() if lead.follow_up_date else None,
    }


# --- Gallery Management ---

@admin_router.get("/gallery/albums")
def list_admin_gallery_albums(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    tid = str(tenant_id)
    albums = (
        db.query(WebsiteGalleryAlbum)
        .filter(WebsiteGalleryAlbum.tenant_id == tid)
        .order_by(WebsiteGalleryAlbum.sort_order.asc(), WebsiteGalleryAlbum.created_at.desc())
        .all()
    )
    items = (
        db.query(WebsiteGalleryItem)
        .filter(WebsiteGalleryItem.tenant_id == tid)
        .order_by(WebsiteGalleryItem.sort_order.asc(), WebsiteGalleryItem.created_at.asc())
        .all()
    )
    by_album: Dict[str, List[Dict[str, Any]]] = {}
    for it in items:
        by_album.setdefault(str(it.album_id), []).append({
            "id": str(it.id),
            "media_type": it.media_type,
            "media_url": it.media_url,
            "thumbnail_url": it.thumbnail_url,
            "caption": it.caption,
            "caption_bn": it.caption_bn,
            "alt_text": it.alt_text,
            "sort_order": it.sort_order,
            "is_featured": bool(it.is_featured),
            "student_privacy_cleared": bool(it.student_privacy_cleared),
        })

    return {
        "albums": [
            {
                "id": str(a.id),
                "title": a.title,
                "title_bn": a.title_bn,
                "category": a.category,
                "description": a.description,
                "description_bn": a.description_bn,
                "cover_image_url": a.cover_image_url,
                "sort_order": a.sort_order,
                "is_featured": bool(a.is_featured),
                "workflow_status": a.workflow_status,
                "is_public": bool(a.is_public),
                "student_privacy_cleared": bool(a.student_privacy_cleared),
                "items": by_album.get(str(a.id), []),
            }
            for a in albums
        ]
    }


@admin_router.post("/gallery/albums", status_code=status.HTTP_201_CREATED)
def create_admin_gallery_album(
    payload: GalleryAlbumCreatePayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    cat = (payload.category or "CAMPUS").strip().upper()
    if cat not in ALLOWED_GALLERY_CATEGORIES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid gallery category. Allowed: {', '.join(sorted(ALLOWED_GALLERY_CATEGORIES))}",
        )

    if payload.is_public and not payload.student_privacy_cleared:
        raise HTTPException(
            status_code=400,
            detail="Minor privacy clearance (student_privacy_cleared=true) is required before publishing an album publicly.",
        )

    resolved_wf = "PUBLISHED" if payload.is_public else (payload.workflow_status or "DRAFT").upper()
    album = WebsiteGalleryAlbum(
        tenant_id=tid,
        title=payload.title.strip(),
        title_bn=payload.title_bn.strip() if payload.title_bn else None,
        category=cat,
        description=payload.description,
        description_bn=payload.description_bn,
        cover_image_url=payload.cover_image_url,
        sort_order=payload.sort_order,
        is_featured=payload.is_featured,
        workflow_status=resolved_wf,
        is_public=payload.is_public,
        student_privacy_cleared=payload.student_privacy_cleared,
        created_by_user_id=str(claims.get("user_id") or claims.get("sub") or "admin"),
        published_at=datetime.datetime.now(datetime.timezone.utc) if payload.is_public else None,
    )
    db.add(album)
    db.flush()
    emit_website_sync_event(
        db,
        tenant_id=tid,
        event_type="GALLERY_UPDATED",
        entity_type="WebsiteGalleryAlbum",
        entity_id=str(album.id),
        payload={"title": album.title, "is_public": album.is_public},
    )
    db.commit()
    db.refresh(album)
    return {"id": str(album.id), "title": album.title, "category": album.category, "is_public": album.is_public}


@admin_router.patch("/gallery/albums/{album_id}")
def update_admin_gallery_album(
    album_id: uuid.UUID,
    payload: GalleryAlbumUpdatePayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    album = (
        db.query(WebsiteGalleryAlbum)
        .filter(WebsiteGalleryAlbum.id == album_id, WebsiteGalleryAlbum.tenant_id == tid)
        .first()
    )
    if not album:
        raise HTTPException(status_code=404, detail="Gallery album not found.")

    data = payload.model_dump(exclude_unset=True)
    next_public = data.get("is_public", album.is_public)
    next_cleared = data.get("student_privacy_cleared", album.student_privacy_cleared)
    if next_public and not next_cleared:
        raise HTTPException(
            status_code=400,
            detail="Minor privacy clearance (student_privacy_cleared=true) is required before publishing an album publicly.",
        )

    for k, v in data.items():
        setattr(album, k, v)
    if album.is_public and album.workflow_status != "PUBLISHED":
        album.workflow_status = "PUBLISHED"
        album.published_at = datetime.datetime.now(datetime.timezone.utc)

    emit_website_sync_event(
        db,
        tenant_id=tid,
        event_type="GALLERY_UPDATED",
        entity_type="WebsiteGalleryAlbum",
        entity_id=str(album.id),
        payload={"title": album.title, "is_public": album.is_public},
    )
    db.commit()
    db.refresh(album)
    return {"id": str(album.id), "title": album.title, "is_public": album.is_public, "workflow_status": album.workflow_status}


@admin_router.post("/gallery/albums/{album_id}/items", status_code=status.HTTP_201_CREATED)
def add_admin_gallery_item(
    album_id: uuid.UUID,
    payload: GalleryItemCreatePayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    album = (
        db.query(WebsiteGalleryAlbum)
        .filter(WebsiteGalleryAlbum.id == album_id, WebsiteGalleryAlbum.tenant_id == tid)
        .first()
    )
    if not album:
        raise HTTPException(status_code=404, detail="Gallery album not found.")

    asset_uuid = None
    if payload.asset_id:
        try:
            asset_uuid = uuid.UUID(payload.asset_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid asset_id UUID.")

    item = WebsiteGalleryItem(
        tenant_id=tid,
        album_id=album.id,
        asset_id=asset_uuid,
        media_type=payload.media_type,
        media_url=payload.media_url.strip(),
        thumbnail_url=(payload.thumbnail_url or payload.media_url).strip(),
        caption=payload.caption,
        caption_bn=payload.caption_bn,
        alt_text=payload.alt_text or payload.caption,
        sort_order=payload.sort_order,
        is_featured=payload.is_featured,
        student_privacy_cleared=payload.student_privacy_cleared,
    )
    db.add(item)
    if not album.cover_image_url and payload.media_type == "IMAGE":
        album.cover_image_url = item.media_url
    db.flush()
    emit_website_sync_event(
        db,
        tenant_id=tid,
        event_type="GALLERY_UPDATED",
        entity_type="WebsiteGalleryItem",
        entity_id=str(item.id),
        payload={"album_id": str(album.id)},
    )
    db.commit()
    db.refresh(item)
    return {"id": str(item.id), "album_id": str(album.id), "media_url": item.media_url}


@admin_router.delete("/gallery/albums/{album_id}")
def delete_admin_gallery_album(
    album_id: uuid.UUID,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    album = (
        db.query(WebsiteGalleryAlbum)
        .filter(WebsiteGalleryAlbum.id == album_id, WebsiteGalleryAlbum.tenant_id == tid)
        .first()
    )
    if not album:
        raise HTTPException(status_code=404, detail="Gallery album not found.")
    db.delete(album)
    emit_website_sync_event(
        db,
        tenant_id=tid,
        event_type="GALLERY_UPDATED",
        entity_type="WebsiteGalleryAlbum",
        entity_id=str(album_id),
        payload={"deleted": True},
    )
    db.commit()
    return {"message": "Album deleted."}


# --- Media Library (backed by existing StorageService & UploadedAsset) ---

@admin_router.get("/media")
def list_admin_media_library(
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    q = db.query(UploadedAsset).filter(UploadedAsset.tenant_id == str(tenant_id))
    if category and category.strip():
        q = q.filter(UploadedAsset.category == category.strip().lower())
    rows = q.order_by(UploadedAsset.created_at.desc()).limit(100).all()
    return {
        "assets": [
            {
                "id": str(a.id),
                "category": a.category,
                "file_name": a.file_name,
                "file_type": a.file_type,
                "mime_type": a.mime_type,
                "file_size_bytes": a.file_size_bytes,
                "is_public": bool(a.is_public),
                "public_url": f"/api/v1/public/site/media/{a.id}" if a.is_public else None,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in rows
        ]
    }


@admin_router.post("/media", status_code=status.HTTP_201_CREATED)
async def upload_admin_media_asset(
    file: UploadFile = File(...),
    category: str = Form("website_media"),
    is_public: bool = Form(True),
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    allowed_exts = {"png", "jpg", "jpeg", "webp", "pdf"}
    fname = file.filename or "asset.bin"
    ext = fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
    if ext not in allowed_exts:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unsupported media type. Allowed: PNG, JPG, JPEG, WEBP, PDF.",
        )

    raw = await file.read()
    try:
        asset = StorageService.upload_file(
            db=db,
            tenant_id=str(tenant_id),
            category=category,
            file_name=fname,
            file_bytes=raw,
            is_public=is_public,
            uploaded_by_user_id=str(claims.get("user_id") or claims.get("sub") or "admin"),
        )
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(err))

    return {
        "id": str(asset.id),
        "file_name": asset.file_name,
        "mime_type": asset.mime_type,
        "file_size_bytes": asset.file_size_bytes,
        "is_public": bool(asset.is_public),
        "public_url": f"/api/v1/public/site/media/{asset.id}" if asset.is_public else None,
    }


@admin_router.get("/media/usage")
def get_admin_media_usage(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    """Returns tenant-scoped storage usage metrics (public vs private assets)."""
    tid = str(tenant_id)
    rows = db.query(UploadedAsset).filter(UploadedAsset.tenant_id == tid).all()
    total_bytes = sum(int(a.file_size_bytes or 0) for a in rows)
    public_count = sum(1 for a in rows if a.is_public)
    private_count = len(rows) - public_count
    by_provider: Dict[str, int] = {}
    for a in rows:
        prov = str(a.storage_provider or "local")
        by_provider[prov] = by_provider.get(prov, 0) + 1
    return {
        "tenant_id": tid,
        "total_files": len(rows),
        "total_bytes": total_bytes,
        "public_files": public_count,
        "private_files": private_count,
        "by_provider": by_provider,
    }


@admin_router.get("/media/{asset_id}")
def get_admin_media_asset_detail(
    asset_id: uuid.UUID,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    """Returns asset metadata and a tenant-authorized preview/signed URL."""
    tid = str(tenant_id)
    asset = db.query(UploadedAsset).filter(
        UploadedAsset.id == asset_id,
        UploadedAsset.tenant_id == tid,
    ).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    signed_url = StorageService.generate_signed_url(db, tid, asset_id, expires_in_seconds=900)
    return {
        "id": str(asset.id),
        "category": asset.category,
        "storage_provider": asset.storage_provider,
        "file_name": asset.file_name,
        "file_type": asset.file_type,
        "mime_type": asset.mime_type,
        "file_size_bytes": asset.file_size_bytes,
        "sha256_checksum": asset.sha256_checksum,
        "is_public": bool(asset.is_public),
        "public_url": f"/api/v1/public/site/media/{asset.id}" if asset.is_public else None,
        "signed_url": signed_url,
        "created_at": asset.created_at.isoformat() if asset.created_at else None,
    }


@admin_router.put("/media/{asset_id}/replace")
async def replace_admin_media_asset(
    asset_id: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    """
    Safely replaces an existing tenant-owned media asset:
    uploads & validates the new object first, updates metadata, then removes the old object.
    """
    tid = str(tenant_id)
    old_asset = db.query(UploadedAsset).filter(
        UploadedAsset.id == asset_id,
        UploadedAsset.tenant_id == tid,
    ).first()
    if not old_asset:
        raise HTTPException(status_code=404, detail="Media asset not found.")

    allowed_exts = {"png", "jpg", "jpeg", "webp", "pdf"}
    fname = file.filename or "asset.bin"
    ext = fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
    if ext not in allowed_exts:
        raise HTTPException(status_code=422, detail="Unsupported media type. Allowed: PNG, JPG, JPEG, WEBP, PDF.")

    raw = await file.read()
    try:
        new_asset = StorageService.upload_file(
            db=db,
            tenant_id=tid,
            category=old_asset.category,
            file_name=fname,
            file_bytes=raw,
            is_public=bool(old_asset.is_public),
            uploaded_by_user_id=str(claims.get("user_id") or claims.get("sub") or "admin"),
            custom_metadata={"replaced_asset_id": str(old_asset.id)},
        )
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err))

    StorageService.delete_file(db, tid, old_asset.id)
    db.add(AuditLog(
        tenant_id=tid,
        timestamp=datetime.datetime.now(datetime.timezone.utc),
        actor_id=str(claims.get("user_id") or "admin"),
        action_type="website.media_replaced",
        target_entity=str(new_asset.id),
        risk_level="Low",
        event_payload={"old_asset_id": str(asset_id), "new_asset_id": str(new_asset.id), "file_name": new_asset.file_name},
    ))
    db.commit()
    return {
        "id": str(new_asset.id),
        "replaced_asset_id": str(asset_id),
        "file_name": new_asset.file_name,
        "mime_type": new_asset.mime_type,
        "file_size_bytes": new_asset.file_size_bytes,
        "is_public": bool(new_asset.is_public),
        "public_url": f"/api/v1/public/site/media/{new_asset.id}" if new_asset.is_public else None,
    }


@admin_router.delete("/media/{asset_id}")
def delete_admin_media_asset(
    asset_id: uuid.UUID,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    """Deletes a tenant-owned media asset from storage & metadata ledger with audit trail."""
    tid = str(tenant_id)
    deleted = StorageService.delete_file(db, tid, asset_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    db.add(AuditLog(
        tenant_id=tid,
        timestamp=datetime.datetime.now(datetime.timezone.utc),
        actor_id=str(claims.get("user_id") or "admin"),
        action_type="website.media_deleted",
        target_entity=str(asset_id),
        risk_level="Medium",
        event_payload={"asset_id": str(asset_id)},
    ))
    db.commit()
    return {"deleted": True, "asset_id": str(asset_id)}


@admin_router.post("/media/reconcile-orphans")
def reconcile_admin_media_orphans(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_roles(["admin", "superadmin"])),
):
    return StorageService.reconcile_orphans(db, tenant_id=str(tenant_id))


# --- Public Teacher Directory Approval ---

@admin_router.get("/teachers")
def list_admin_public_teachers(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.TEACHERS_READ])),
):
    tid_uuid = uuid.UUID(str(tenant_id))
    rows = (
        db.query(Teacher)
        .filter(Teacher.tenant_id == tid_uuid)
        .order_by(Teacher.public_display_order.asc(), Teacher.first_name.asc())
        .all()
    )
    return {
        "teachers": [
            {
                "id": str(t.id),
                "full_name": f"{t.first_name} {t.last_name}".strip(),
                "name_bn": getattr(t, "name_bn", None),
                "designation": t.designation,
                "subjects_taught": t.subjects_taught,
                "status": t.status,
                "is_public_directory": bool(getattr(t, "is_public_directory", False)),
                "public_display_order": int(getattr(t, "public_display_order", 0) or 0),
                "public_photo_url": getattr(t, "public_photo_url", None),
                "public_bio": getattr(t, "public_bio", None),
            }
            for t in rows
        ]
    }


@admin_router.patch("/teachers/{teacher_id}")
def update_admin_teacher_public_status(
    teacher_id: uuid.UUID,
    payload: TeacherPublicProfilePatch,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_roles(["admin", "superadmin"])),
):
    tid_uuid = uuid.UUID(str(tenant_id))
    t = db.query(Teacher).filter(Teacher.id == teacher_id, Teacher.tenant_id == tid_uuid).first()
    if not t:
        raise HTTPException(status_code=404, detail="Teacher record not found.")

    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(t, k, v)

    emit_website_sync_event(
        db,
        tenant_id=str(tenant_id),
        event_type="TEACHER_UPDATED",
        entity_type="Teacher",
        entity_id=str(t.id),
        payload={"is_public_directory": bool(t.is_public_directory)},
    )
    db.commit()
    db.refresh(t)
    return {
        "id": str(t.id),
        "is_public_directory": bool(t.is_public_directory),
        "public_display_order": int(t.public_display_order or 0),
        "public_photo_url": t.public_photo_url,
        "public_bio": t.public_bio,
    }


# --- Sync Outbox Health, Manual Retry & Reconciliation ---

@admin_router.get("/sync-health")
def get_admin_sync_health(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    tid = str(tenant_id)
    events = (
        db.query(WebsiteSyncEvent)
        .filter(WebsiteSyncEvent.tenant_id == tid)
        .order_by(WebsiteSyncEvent.created_at.desc())
        .limit(30)
        .all()
    )
    failed_count = sum(1 for e in events if e.status in {"FAILED", "DEAD_LETTER"})
    return {
        "tenant_id": tid,
        "cache_version": get_site_cache_version(tid),
        "status": "degraded" if failed_count > 0 else "healthy",
        "failed_or_dead_letter_count": failed_count,
        "recent_events": [
            {
                "id": str(e.id),
                "event_type": e.event_type,
                "entity_type": e.entity_type,
                "entity_id": e.entity_id,
                "status": e.status,
                "retry_count": e.retry_count,
                "last_error": e.last_error,
                "processed_at": e.processed_at.isoformat() if e.processed_at else None,
                "created_at": e.created_at.isoformat() if e.created_at else None,
            }
            for e in events
        ],
    }


@admin_router.post("/sync-events/{event_id}/retry")
def retry_admin_sync_event(
    event_id: uuid.UUID,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    ev = (
        db.query(WebsiteSyncEvent)
        .filter(WebsiteSyncEvent.id == event_id, WebsiteSyncEvent.tenant_id == tid)
        .first()
    )
    if not ev:
        raise HTTPException(status_code=404, detail="Sync event not found.")
    dispatch_sync_event(db, ev)
    db.commit()
    db.refresh(ev)
    return {"id": str(ev.id), "status": ev.status, "retry_count": ev.retry_count}


@admin_router.post("/reconcile")
def trigger_admin_sync_reconciliation(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    return reconcile_tenant_sync(db, tenant_id)


# --- Secure Draft Preview Token ---

@admin_router.post("/preview-token")
def issue_admin_preview_token(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.WEBSITE_READ])),
):
    """
    Issues a short-lived (15 min) cryptographically signed, tenant-scoped draft preview token.
    Never exposes raw tenant data to unauthenticated callers.
    """
    cfg = get_or_create_website_config(db, str(tenant_id))
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    ttl = 900
    token = create_website_preview_token(str(tenant_id), cfg.slug, actor_id, ttl_seconds=ttl)
    return {
        "slug": cfg.slug,
        "preview_token": token,
        "expires_in_seconds": ttl,
        "preview_url": f"/school/{cfg.slug}?preview_token={token}",
    }


# --- Fee Structure Manager ---

@admin_router.get("/fees")
def list_admin_fee_structures(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    rows = (
        db.query(WebsiteFeeStructure)
        .filter(WebsiteFeeStructure.tenant_id == str(tenant_id))
        .order_by(WebsiteFeeStructure.sort_order.asc(), WebsiteFeeStructure.class_name.asc())
        .all()
    )
    return {"fees": [_serialize_fee_structure(r) for r in rows]}


@admin_router.post("/fees", status_code=status.HTTP_201_CREATED)
def create_admin_fee_structure(
    payload: FeeStructureUpsertPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    row = WebsiteFeeStructure(
        tenant_id=tid,
        academic_year=payload.academic_year.strip(),
        class_name=payload.class_name.strip(),
        class_name_bn=payload.class_name_bn.strip() if payload.class_name_bn else None,
        admission_fee=payload.admission_fee,
        tuition_fee_monthly=payload.tuition_fee_monthly,
        session_fee=payload.session_fee,
        exam_fee=payload.exam_fee,
        waiver_summary=payload.waiver_summary,
        waiver_summary_bn=payload.waiver_summary_bn,
        notes=payload.notes,
        notes_bn=payload.notes_bn,
        sort_order=payload.sort_order,
        is_public=payload.is_public,
    )
    db.add(row)
    db.flush()
    emit_website_sync_event(
        db, tenant_id=tid, event_type="FEE_UPDATED", entity_type="WebsiteFeeStructure", entity_id=str(row.id)
    )
    db.add(
        AuditLog(
            tenant_id=tid,
            actor_id=actor_id,
            action_type="website.fee_created",
            target_entity=f"WebsiteFeeStructure:{row.id}",
            event_payload={"class_name": row.class_name},
            risk_level="Low",
        )
    )
    db.commit()
    db.refresh(row)
    return _serialize_fee_structure(row)


@admin_router.patch("/fees/{fee_id}")
def update_admin_fee_structure(
    fee_id: uuid.UUID,
    payload: FeeStructurePatchPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = db.query(WebsiteFeeStructure).filter(WebsiteFeeStructure.id == fee_id, WebsiteFeeStructure.tenant_id == tid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Fee structure entry not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    emit_website_sync_event(
        db, tenant_id=tid, event_type="FEE_UPDATED", entity_type="WebsiteFeeStructure", entity_id=str(row.id)
    )
    db.commit()
    db.refresh(row)
    return _serialize_fee_structure(row)


@admin_router.delete("/fees/{fee_id}")
def delete_admin_fee_structure(
    fee_id: uuid.UUID,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = db.query(WebsiteFeeStructure).filter(WebsiteFeeStructure.id == fee_id, WebsiteFeeStructure.tenant_id == tid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Fee structure entry not found.")
    db.delete(row)
    emit_website_sync_event(
        db, tenant_id=tid, event_type="FEE_UPDATED", entity_type="WebsiteFeeStructure", entity_id=str(fee_id)
    )
    db.commit()
    return {"message": "Fee structure entry deleted."}


# --- School Events Manager ---

@admin_router.get("/events")
def list_admin_school_events(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    rows = (
        db.query(SchoolEvent)
        .filter(SchoolEvent.tenant_id == str(tenant_id))
        .order_by(SchoolEvent.event_date.desc(), SchoolEvent.created_at.desc())
        .all()
    )
    return {"events": [_serialize_school_event(r) for r in rows]}


@admin_router.post("/events", status_code=status.HTTP_201_CREATED)
def create_admin_school_event(
    payload: SchoolEventUpsertPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    cat = (payload.category or "ACADEMIC").strip().upper()
    if cat not in ALLOWED_EVENT_CATEGORIES:
        cat = "ACADEMIC"
    row = SchoolEvent(
        tenant_id=tid,
        title=payload.title.strip(),
        title_bn=payload.title_bn.strip() if payload.title_bn else None,
        category=cat,
        event_date=payload.event_date,
        end_date=payload.end_date,
        time_label=payload.time_label,
        venue=payload.venue,
        venue_bn=payload.venue_bn,
        description=payload.description,
        description_bn=payload.description_bn,
        cover_image_url=payload.cover_image_url,
        is_featured=payload.is_featured,
        is_public=payload.is_public,
    )
    db.add(row)
    db.flush()
    emit_website_sync_event(
        db, tenant_id=tid, event_type="EVENT_UPDATED", entity_type="SchoolEvent", entity_id=str(row.id)
    )
    db.commit()
    db.refresh(row)
    return _serialize_school_event(row)


@admin_router.patch("/events/{event_id}")
def update_admin_school_event(
    event_id: uuid.UUID,
    payload: SchoolEventPatchPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = db.query(SchoolEvent).filter(SchoolEvent.id == event_id, SchoolEvent.tenant_id == tid).first()
    if not row:
        raise HTTPException(status_code=404, detail="School event not found.")
    data = payload.model_dump(exclude_unset=True)
    if "category" in data and data["category"]:
        cat = str(data["category"]).strip().upper()
        data["category"] = cat if cat in ALLOWED_EVENT_CATEGORIES else "ACADEMIC"
    for k, v in data.items():
        setattr(row, k, v)
    emit_website_sync_event(
        db, tenant_id=tid, event_type="EVENT_UPDATED", entity_type="SchoolEvent", entity_id=str(row.id)
    )
    db.commit()
    db.refresh(row)
    return _serialize_school_event(row)


@admin_router.delete("/events/{event_id}")
def delete_admin_school_event(
    event_id: uuid.UUID,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = db.query(SchoolEvent).filter(SchoolEvent.id == event_id, SchoolEvent.tenant_id == tid).first()
    if not row:
        raise HTTPException(status_code=404, detail="School event not found.")
    db.delete(row)
    emit_website_sync_event(
        db, tenant_id=tid, event_type="EVENT_UPDATED", entity_type="SchoolEvent", entity_id=str(event_id)
    )
    db.commit()
    return {"message": "School event deleted."}


# --- Marks Distribution Manager ---

@admin_router.get("/marks-distribution")
def list_admin_marks_distribution(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    rows = (
        db.query(MarksDistribution)
        .filter(MarksDistribution.tenant_id == str(tenant_id))
        .order_by(MarksDistribution.class_name.asc(), MarksDistribution.sort_order.asc())
        .all()
    )
    return {"distributions": [_serialize_marks_distribution(r) for r in rows]}


@admin_router.post("/marks-distribution", status_code=status.HTTP_201_CREATED)
def create_admin_marks_distribution(
    payload: MarksDistributionUpsertPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = MarksDistribution(
        tenant_id=tid,
        class_name=payload.class_name.strip(),
        subject_name=payload.subject_name.strip(),
        subject_name_bn=payload.subject_name_bn.strip() if payload.subject_name_bn else None,
        written_marks=payload.written_marks,
        mcq_or_oral_marks=payload.mcq_or_oral_marks,
        practical_or_ca_marks=payload.practical_or_ca_marks,
        total_marks=payload.total_marks,
        pass_marks=payload.pass_marks,
        grading_notes=payload.grading_notes,
        sort_order=payload.sort_order,
        is_public=payload.is_public,
    )
    db.add(row)
    db.flush()
    emit_website_sync_event(
        db, tenant_id=tid, event_type="MARKS_UPDATED", entity_type="MarksDistribution", entity_id=str(row.id)
    )
    db.commit()
    db.refresh(row)
    return _serialize_marks_distribution(row)


@admin_router.patch("/marks-distribution/{item_id}")
def update_admin_marks_distribution(
    item_id: uuid.UUID,
    payload: MarksDistributionPatchPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = db.query(MarksDistribution).filter(MarksDistribution.id == item_id, MarksDistribution.tenant_id == tid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Marks distribution item not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    emit_website_sync_event(
        db, tenant_id=tid, event_type="MARKS_UPDATED", entity_type="MarksDistribution", entity_id=str(row.id)
    )
    db.commit()
    db.refresh(row)
    return _serialize_marks_distribution(row)


@admin_router.delete("/marks-distribution/{item_id}")
def delete_admin_marks_distribution(
    item_id: uuid.UUID,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = db.query(MarksDistribution).filter(MarksDistribution.id == item_id, MarksDistribution.tenant_id == tid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Marks distribution item not found.")
    db.delete(row)
    emit_website_sync_event(
        db, tenant_id=tid, event_type="MARKS_UPDATED", entity_type="MarksDistribution", entity_id=str(item_id)
    )
    db.commit()
    return {"message": "Marks distribution entry deleted."}


# --- Examination Schedule Manager ---

@admin_router.get("/exams")
def list_admin_exam_schedules(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    rows = (
        db.query(WebsiteExamSchedule)
        .filter(WebsiteExamSchedule.tenant_id == str(tenant_id))
        .order_by(WebsiteExamSchedule.exam_date.asc(), WebsiteExamSchedule.class_name.asc())
        .all()
    )
    return {"schedules": [_serialize_exam_schedule(r) for r in rows]}


@admin_router.post("/exams", status_code=status.HTTP_201_CREATED)
def create_admin_exam_schedule(
    payload: ExamScheduleUpsertPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = WebsiteExamSchedule(
        tenant_id=tid,
        exam_name=payload.exam_name.strip(),
        exam_name_bn=payload.exam_name_bn.strip() if payload.exam_name_bn else None,
        term=payload.term,
        academic_year=payload.academic_year.strip(),
        class_name=payload.class_name.strip(),
        subject_name=payload.subject_name.strip(),
        subject_name_bn=payload.subject_name_bn.strip() if payload.subject_name_bn else None,
        exam_date=payload.exam_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        room_number=payload.room_number,
        syllabus_note=payload.syllabus_note,
        is_public=payload.is_public,
    )
    db.add(row)
    db.flush()
    emit_website_sync_event(
        db, tenant_id=tid, event_type="EXAM_SCHEDULE_UPDATED", entity_type="WebsiteExamSchedule", entity_id=str(row.id)
    )
    db.commit()
    db.refresh(row)
    return _serialize_exam_schedule(row)


@admin_router.patch("/exams/{schedule_id}")
def update_admin_exam_schedule(
    schedule_id: uuid.UUID,
    payload: ExamSchedulePatchPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = db.query(WebsiteExamSchedule).filter(WebsiteExamSchedule.id == schedule_id, WebsiteExamSchedule.tenant_id == tid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Exam schedule entry not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    emit_website_sync_event(
        db, tenant_id=tid, event_type="EXAM_SCHEDULE_UPDATED", entity_type="WebsiteExamSchedule", entity_id=str(row.id)
    )
    db.commit()
    db.refresh(row)
    return _serialize_exam_schedule(row)


@admin_router.delete("/exams/{schedule_id}")
def delete_admin_exam_schedule(
    schedule_id: uuid.UUID,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = db.query(WebsiteExamSchedule).filter(WebsiteExamSchedule.id == schedule_id, WebsiteExamSchedule.tenant_id == tid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Exam schedule entry not found.")
    db.delete(row)
    emit_website_sync_event(
        db, tenant_id=tid, event_type="EXAM_SCHEDULE_UPDATED", entity_type="WebsiteExamSchedule", entity_id=str(schedule_id)
    )
    db.commit()
    return {"message": "Exam schedule entry deleted."}


# --- Leadership Directory Manager ---

@admin_router.get("/leadership")
def list_admin_leadership(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_READ])),
):
    rows = (
        db.query(WebsiteLeadershipMember)
        .filter(WebsiteLeadershipMember.tenant_id == str(tenant_id))
        .order_by(WebsiteLeadershipMember.is_featured_principal.desc(), WebsiteLeadershipMember.sort_order.asc())
        .all()
    )
    return {"members": [_serialize_leadership_member(r) for r in rows]}


@admin_router.post("/leadership", status_code=status.HTTP_201_CREATED)
def create_admin_leadership_member(
    payload: LeadershipMemberUpsertPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    cat = (payload.category or "ADMINISTRATION").strip().upper()
    if cat not in ALLOWED_LEADERSHIP_CATEGORIES:
        cat = "ADMINISTRATION"
    if payload.is_featured_principal:
        db.query(WebsiteLeadershipMember).filter(
            WebsiteLeadershipMember.tenant_id == tid
        ).update({"is_featured_principal": False})
    row = WebsiteLeadershipMember(
        tenant_id=tid,
        full_name=payload.full_name.strip(),
        full_name_bn=payload.full_name_bn.strip() if payload.full_name_bn else None,
        role_title=payload.role_title.strip(),
        role_title_bn=payload.role_title_bn.strip() if payload.role_title_bn else None,
        category=cat,
        qualification=payload.qualification,
        photo_url=payload.photo_url,
        message=payload.message,
        message_bn=payload.message_bn,
        email_public=payload.email_public,
        sort_order=payload.sort_order,
        is_featured_principal=payload.is_featured_principal,
        is_public=payload.is_public,
    )
    db.add(row)
    db.flush()
    emit_website_sync_event(
        db, tenant_id=tid, event_type="LEADERSHIP_UPDATED", entity_type="WebsiteLeadershipMember", entity_id=str(row.id)
    )
    db.commit()
    db.refresh(row)
    return _serialize_leadership_member(row)


@admin_router.patch("/leadership/{member_id}")
def update_admin_leadership_member(
    member_id: uuid.UUID,
    payload: LeadershipMemberPatchPayload,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = db.query(WebsiteLeadershipMember).filter(
        WebsiteLeadershipMember.id == member_id,
        WebsiteLeadershipMember.tenant_id == tid,
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Leadership member not found.")
    data = payload.model_dump(exclude_unset=True)
    if "category" in data and data["category"]:
        cat = str(data["category"]).strip().upper()
        data["category"] = cat if cat in ALLOWED_LEADERSHIP_CATEGORIES else "ADMINISTRATION"
    if data.get("is_featured_principal"):
        db.query(WebsiteLeadershipMember).filter(
            WebsiteLeadershipMember.tenant_id == tid,
            WebsiteLeadershipMember.id != member_id,
        ).update({"is_featured_principal": False})
    for k, v in data.items():
        setattr(row, k, v)
    emit_website_sync_event(
        db, tenant_id=tid, event_type="LEADERSHIP_UPDATED", entity_type="WebsiteLeadershipMember", entity_id=str(row.id)
    )
    db.commit()
    db.refresh(row)
    return _serialize_leadership_member(row)


@admin_router.delete("/leadership/{member_id}")
def delete_admin_leadership_member(
    member_id: uuid.UUID,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    _=Depends(require_permissions([Permission.WEBSITE_MANAGE])),
):
    tid = str(tenant_id)
    row = db.query(WebsiteLeadershipMember).filter(
        WebsiteLeadershipMember.id == member_id,
        WebsiteLeadershipMember.tenant_id == tid,
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Leadership member not found.")
    db.delete(row)
    emit_website_sync_event(
        db, tenant_id=tid, event_type="LEADERSHIP_UPDATED", entity_type="WebsiteLeadershipMember", entity_id=str(member_id)
    )
    db.commit()
    return {"message": "Leadership member deleted."}
