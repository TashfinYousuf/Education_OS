# backend/app/api/endpoints/recruitment.py
"""
EducationOS Multi-Tenant Recruitment & Omnichannel Workspace API.

Three strictly separated routers:
1. `public_router` (/api/v1/public/careers):
   - Tenant resolved STRICTLY from verified hostname or public website slug via
     `_require_resolved_public_site(...)`. Never trusts candidate-supplied tenant_id.
   - Exposes ONLY published vacancies.
   - Accepts structured vacancy applications & general CV submissions with
     explicit consent, honeypot, rate limiting, and Idempotency-Key deduplication.
   - Private CV multipart upload protected by single-application upload_token,
     MIME/magic-byte validation, zip-bomb/PDF-JS checks, 5MB cap, and fail-closed
     `pending_scan` quarantine.
   - Confirmation status lookup exposes ZERO candidate PII.

2. `admin_router` (/api/v1/recruitment/admin):
   - Authenticated, tenant-scoped, RBAC-protected HR/Admin workspace.
   - Overview metrics, JobPosting CRUD/lifecycle, Application list/filter/detail,
     strict state-machine status transitions, append-only notes/timeline,
     quarantine-gated audited CV downloads, malware scan updates, advisory AI
     screening, interview scheduling, idempotent NotificationOutbox dispatch,
     audited CSV export, and retention/anonymization deletion.

3. `omnichannel_router` (/api/v1/omnichannel/admin):
   - Central content drafts, channel previews, human approval workflow, and
     honest connection/capability status for Website CMS, Facebook Page,
     Instagram, Messenger, and WhatsApp Business. Never fabricates delivery.
"""
from __future__ import annotations

import csv
import datetime
import io
import logging
import uuid
from typing import Any, Dict, List, Optional

from fastapi import (
    APIRouter,
    Depends,
    File,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import (
    get_current_tenant_id,
    get_db,
    require_permissions,
)
from app.api.endpoints.website import _csv_safe, _require_resolved_public_site
from app.core.database import get_db as get_public_db
from app.core.db_utils import count_rows
from app.core.rbac import Permission
from app.models.audit import AuditLog
from app.models.recruitment import (
    ApplicationEvent,
    CandidateDocument,
    InterviewEvent,
    JobApplication,
    JobPosting,
    OmnichannelDraft,
    ScreeningRun,
)
from app.services.recruitment_service import (
    ALLOWED_APPLICATION_STATUSES,
    DEFAULT_RETENTION_DAYS,
    DOCUMENT_SCAN_STATUSES,
    EMPLOYMENT_TYPES,
    INTERVIEW_MODES,
    INTERVIEW_STATUSES,
    JOB_POSTING_STATUSES,
    build_channel_previews,
    check_careers_rate_limit,
    compute_application_fingerprint,
    compute_draft_fingerprint,
    enqueue_candidate_notification,
    fetch_verified_candidate_cv,
    generate_public_reference,
    generate_upload_token,
    get_omnichannel_channel_status,
    record_application_event,
    run_advisory_screening,
    sanitize_job_slug,
    store_candidate_cv,
    utcnow,
    validate_status_transition,
    verify_upload_token,
)
from app.services.storage_service import StorageService

public_router = APIRouter()
admin_router = APIRouter()
omnichannel_router = APIRouter()
logger = logging.getLogger("educationos.recruitment.api")


# ==============================================================================
# Serializers (Strictly Separating Public vs Admin Payloads)
# ==============================================================================

def _serialize_public_vacancy(job: JobPosting) -> Dict[str, Any]:
    return {
        "id": str(job.id),
        "slug": job.slug,
        "title": job.title,
        "title_bn": job.title_bn,
        "department": job.department,
        "employment_type": job.employment_type,
        "location": job.location,
        "compensation_note": job.compensation_note,
        "description": job.description,
        "responsibilities": job.responsibilities,
        "required_qualifications": job.required_qualifications,
        "preferred_qualifications": job.preferred_qualifications,
        "deadline": job.deadline.isoformat() if job.deadline else None,
        "published_at": job.published_at.isoformat() if job.published_at else None,
    }


def _serialize_admin_job(job: JobPosting, applicant_count: int = 0) -> Dict[str, Any]:
    return {
        **_serialize_public_vacancy(job),
        "status": job.status,
        "screening_criteria": job.screening_criteria or {},
        "applicant_count": applicant_count,
        "created_by_user_id": job.created_by_user_id,
        "created_at": job.created_at.isoformat() if job.created_at else None,
        "updated_at": job.updated_at.isoformat() if job.updated_at else None,
    }


def _serialize_document_meta(doc: CandidateDocument) -> Dict[str, Any]:
    """Never exposes raw storage_key or public URLs."""
    return {
        "id": str(doc.id),
        "original_filename": doc.original_filename,
        "detected_mime": doc.detected_mime,
        "file_size_bytes": doc.file_size_bytes,
        "sha256_checksum": doc.sha256_checksum,
        "scan_status": doc.scan_status,
        "retention_state": doc.retention_state,
        "uploaded_at": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
        "scanned_at": doc.scanned_at.isoformat() if doc.scanned_at else None,
        "download_allowed": doc.scan_status == "clean" and doc.retention_state == "active",
    }


def _serialize_event(ev: ApplicationEvent) -> Dict[str, Any]:
    return {
        "id": str(ev.id),
        "event_type": ev.event_type,
        "from_status": ev.from_status,
        "to_status": ev.to_status,
        "actor_user_id": ev.actor_user_id,
        "actor_role": ev.actor_role,
        "note": ev.note,
        "correlation_id": ev.correlation_id,
        "metadata": ev.metadata_payload or {},
        "created_at": ev.created_at.isoformat() if ev.created_at else None,
    }


def _serialize_screening(run: ScreeningRun) -> Dict[str, Any]:
    return {
        "id": str(run.id),
        "provider": run.provider,
        "model_name": run.model_name,
        "prompt_version": run.prompt_version,
        "rubric_version": run.rubric_version,
        "criteria_snapshot": run.criteria_snapshot or {},
        "status": run.status,
        "advisory_only": True,
        "overall_score": run.overall_score,
        "recommendation_band": run.recommendation_band,
        "evidence_items": run.evidence_items or [],
        "missing_evidence": run.missing_evidence or [],
        "confidence": run.confidence,
        "limitations": run.limitations,
        "prompt_injection_detected": bool(run.prompt_injection_detected),
        "raw_summary": run.raw_summary,
        "requested_by_user_id": run.requested_by_user_id,
        "created_at": run.created_at.isoformat() if run.created_at else None,
    }


def _serialize_interview(iv: InterviewEvent) -> Dict[str, Any]:
    return {
        "id": str(iv.id),
        "scheduled_at": iv.scheduled_at.isoformat() if iv.scheduled_at else None,
        "timezone_name": iv.timezone_name,
        "mode": iv.mode,
        "location_or_link": iv.location_or_link,
        "interviewer_name": iv.interviewer_name,
        "interviewer_user_id": iv.interviewer_user_id,
        "status": iv.status,
        "notes": iv.notes,
        "created_at": iv.created_at.isoformat() if iv.created_at else None,
    }


def _serialize_admin_application(
    app_row: JobApplication,
    posting: Optional[JobPosting] = None,
    docs: Optional[List[CandidateDocument]] = None,
    events: Optional[List[ApplicationEvent]] = None,
    screenings: Optional[List[ScreeningRun]] = None,
    interviews: Optional[List[InterviewEvent]] = None,
) -> Dict[str, Any]:
    out: Dict[str, Any] = {
        "id": str(app_row.id),
        "public_reference": app_row.public_reference,
        "job_posting_id": str(app_row.job_posting_id) if app_row.job_posting_id else None,
        "job_title": posting.title if posting else None,
        "job_slug": posting.slug if posting else None,
        "application_type": app_row.application_type,
        "desired_department": app_row.desired_department,
        "candidate_name": app_row.candidate_name,
        "candidate_email": app_row.candidate_email,
        "candidate_phone": app_row.candidate_phone,
        "structured_answers": app_row.structured_answers or {},
        "cover_note": app_row.cover_note,
        "consent_accepted": bool(app_row.consent_accepted),
        "consent_version": app_row.consent_version,
        "status": app_row.status,
        "human_contact_requested": bool(app_row.human_contact_requested),
        "automation_paused": bool(app_row.automation_paused),
        "is_anonymized": bool(app_row.is_anonymized),
        "retention_expires_at": app_row.retention_expires_at.isoformat() if app_row.retention_expires_at else None,
        "submitted_at": app_row.submitted_at.isoformat() if app_row.submitted_at else None,
        "updated_at": app_row.updated_at.isoformat() if app_row.updated_at else None,
    }
    if docs is not None:
        out["documents"] = [_serialize_document_meta(d) for d in docs]
    if events is not None:
        out["events"] = [_serialize_event(e) for e in events]
    if screenings is not None:
        out["screening_runs"] = [_serialize_screening(s) for s in screenings]
    if interviews is not None:
        out["interviews"] = [_serialize_interview(i) for i in interviews]
    return out


def _serialize_draft(d: OmnichannelDraft) -> Dict[str, Any]:
    return {
        "id": str(d.id),
        "title": d.title,
        "content_type": d.content_type,
        "body_en": d.body_en,
        "body_bn": d.body_bn,
        "media_urls": d.media_urls or [],
        "target_channels": d.target_channels or [],
        "channel_previews": d.channel_previews or {},
        "publish_results": d.publish_results or {},
        "approval_status": d.approval_status,
        "scheduled_for": d.scheduled_for.isoformat() if d.scheduled_for else None,
        "source_entity_type": d.source_entity_type,
        "source_entity_id": d.source_entity_id,
        "content_fingerprint": d.content_fingerprint,
        "approved_by_user_id": d.approved_by_user_id,
        "approved_at": d.approved_at.isoformat() if d.approved_at else None,
        "created_by_user_id": d.created_by_user_id,
        "created_at": d.created_at.isoformat() if d.created_at else None,
        "updated_at": d.updated_at.isoformat() if d.updated_at else None,
    }


def _parse_uuid(raw: str, label: str = "identifier") -> uuid.UUID:
    try:
        return uuid.UUID(str(raw))
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Invalid {label}.") from exc


# ==============================================================================
# Pydantic Request Schemas
# ==============================================================================

class PublicCareerApplicationPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    job_slug: Optional[str] = Field(None, max_length=120)
    application_type: str = Field(default="vacancy", pattern="^(vacancy|general_cv)$")
    desired_department: Optional[str] = Field(None, max_length=120)
    candidate_name: str = Field(..., min_length=2, max_length=180)
    candidate_email: str = Field(..., min_length=5, max_length=200)
    candidate_phone: str = Field(..., min_length=8, max_length=32)
    structured_answers: Dict[str, Any] = Field(default_factory=dict)
    cover_note: Optional[str] = Field(None, max_length=4000)
    consent_accepted: bool = Field(...)
    consent_version: str = Field(default="2026-v1", max_length=32)
    human_contact_requested: bool = False
    idempotency_key: Optional[str] = Field(None, max_length=128)
    website_hp: Optional[str] = Field(default="", max_length=100)


class JobPostingCreatePayload(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    title_bn: Optional[str] = Field(None, max_length=200)
    slug: Optional[str] = Field(None, max_length=120)
    department: str = Field(default="Academics", max_length=120)
    employment_type: str = Field(default="full_time", max_length=40)
    location: Optional[str] = Field(None, max_length=200)
    compensation_note: Optional[str] = Field(None, max_length=200)
    description: str = Field(..., min_length=10, max_length=10000)
    responsibilities: Optional[str] = Field(None, max_length=10000)
    required_qualifications: Optional[str] = Field(None, max_length=5000)
    preferred_qualifications: Optional[str] = Field(None, max_length=5000)
    screening_criteria: Dict[str, Any] = Field(default_factory=dict)
    deadline: Optional[datetime.datetime] = None


class JobPostingUpdatePayload(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=200)
    title_bn: Optional[str] = Field(None, max_length=200)
    department: Optional[str] = Field(None, max_length=120)
    employment_type: Optional[str] = Field(None, max_length=40)
    location: Optional[str] = Field(None, max_length=200)
    compensation_note: Optional[str] = Field(None, max_length=200)
    description: Optional[str] = Field(None, min_length=10, max_length=10000)
    responsibilities: Optional[str] = Field(None, max_length=10000)
    required_qualifications: Optional[str] = Field(None, max_length=5000)
    preferred_qualifications: Optional[str] = Field(None, max_length=5000)
    screening_criteria: Optional[Dict[str, Any]] = None
    deadline: Optional[datetime.datetime] = None


class ApplicationStatusPatchPayload(BaseModel):
    status: str = Field(..., min_length=2, max_length=32)
    note: Optional[str] = Field(None, max_length=2000)


class ApplicationNotePayload(BaseModel):
    note: str = Field(..., min_length=2, max_length=2000)


class DocumentScanUpdatePayload(BaseModel):
    scan_status: str = Field(..., min_length=3, max_length=32)
    scanner_engine: Optional[str] = Field(default="admin_verified_scan", max_length=80)
    details: Optional[str] = Field(None, max_length=1000)
    extracted_text: Optional[str] = Field(None, max_length=20000)


class ScreeningRequestPayload(BaseModel):
    rubric_override: Optional[Dict[str, Any]] = None


class InterviewCreatePayload(BaseModel):
    scheduled_at: datetime.datetime
    timezone_name: str = Field(default="Asia/Dhaka", max_length=64)
    mode: str = Field(default="in_person", max_length=32)
    location_or_link: Optional[str] = Field(None, max_length=500)
    interviewer_name: Optional[str] = Field(None, max_length=150)
    notes: Optional[str] = Field(None, max_length=2000)


class InterviewUpdatePayload(BaseModel):
    scheduled_at: Optional[datetime.datetime] = None
    status: Optional[str] = Field(None, max_length=32)
    mode: Optional[str] = Field(None, max_length=32)
    location_or_link: Optional[str] = Field(None, max_length=500)
    interviewer_name: Optional[str] = Field(None, max_length=150)
    notes: Optional[str] = Field(None, max_length=2000)


class CandidateNotifyPayload(BaseModel):
    channel: str = Field(default="EMAIL", max_length=32)
    subject: Optional[str] = Field(None, max_length=200)
    body: str = Field(..., min_length=5, max_length=4000)
    idempotency_key: Optional[str] = Field(None, max_length=128)


class OmnichannelDraftCreatePayload(BaseModel):
    title: str = Field(..., min_length=3, max_length=220)
    content_type: str = Field(default="vacancy_announcement", max_length=48)
    body_en: str = Field(..., min_length=5, max_length=8000)
    body_bn: Optional[str] = Field(None, max_length=8000)
    media_urls: List[str] = Field(default_factory=list)
    target_channels: List[str] = Field(default_factory=lambda: ["website"])
    scheduled_for: Optional[datetime.datetime] = None
    source_entity_type: Optional[str] = Field(None, max_length=64)
    source_entity_id: Optional[str] = Field(None, max_length=64)


class OmnichannelDraftUpdatePayload(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=220)
    body_en: Optional[str] = Field(None, min_length=5, max_length=8000)
    body_bn: Optional[str] = Field(None, max_length=8000)
    media_urls: Optional[List[str]] = None
    target_channels: Optional[List[str]] = None
    scheduled_for: Optional[datetime.datetime] = None


# ==============================================================================
# 1. PUBLIC CAREERS ROUTER (/api/v1/public/careers)
# ==============================================================================

@public_router.get("/vacancies")
def list_public_vacancies(
    request: Request,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    department: Optional[str] = Query(None, max_length=120),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, _ = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    now = utcnow()
    q = db.query(JobPosting).filter(
        JobPosting.tenant_id == str(tenant_id),
        JobPosting.status == "published",
        or_(JobPosting.deadline.is_(None), JobPosting.deadline >= now),
    )
    if department and department.strip() and department.upper() != "ALL":
        q = q.filter(JobPosting.department == department.strip())

    rows = q.order_by(JobPosting.published_at.desc(), JobPosting.created_at.desc()).limit(100).all()
    return {
        "slug": cfg.slug,
        "total": len(rows),
        "vacancies": [_serialize_public_vacancy(j) for j in rows],
    }


@public_router.get("/vacancies/{job_slug}")
def get_public_vacancy_detail(
    job_slug: str,
    request: Request,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    preview_token: Optional[str] = Query(None, max_length=1024),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, _ = _require_resolved_public_site(
        db, request, slug, hostname, preview_token=preview_token
    )
    job = (
        db.query(JobPosting)
        .filter(
            JobPosting.tenant_id == str(tenant_id),
            JobPosting.slug == job_slug.strip().lower(),
            JobPosting.status == "published",
        )
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vacancy not found or no longer open.")
    if job.deadline:
        dl = job.deadline if job.deadline.tzinfo else job.deadline.replace(tzinfo=datetime.timezone.utc)
        if dl < utcnow():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vacancy application deadline has passed.")
    return {
        "slug": cfg.slug,
        "vacancy": _serialize_public_vacancy(job),
    }


@public_router.post("/applications", status_code=status.HTTP_201_CREATED)
def submit_public_career_application(
    payload: PublicCareerApplicationPayload,
    request: Request,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    idempotency_key_header: Optional[str] = Header(None, alias="Idempotency-Key"),
    db: Session = Depends(get_public_db),
):
    tenant_id, cfg, _, _ = _require_resolved_public_site(db, request, slug, hostname)

    if payload.website_hp and payload.website_hp.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Submission rejected.")
    if not payload.consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Explicit candidate privacy and data-processing consent is required.",
        )
    if "@" not in payload.candidate_email or "." not in payload.candidate_email.split("@")[-1]:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Enter a valid email address.")

    client_ip = (request.client.host if request.client else "unknown")
    if not check_careers_rate_limit(f"{tenant_id}:{client_ip}"):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many career submissions from this network. Please wait a few minutes.",
        )

    posting: Optional[JobPosting] = None
    app_type = payload.application_type
    if payload.job_slug:
        posting = (
            db.query(JobPosting)
            .filter(
                JobPosting.tenant_id == str(tenant_id),
                JobPosting.slug == payload.job_slug.strip().lower(),
                JobPosting.status == "published",
            )
            .first()
        )
        if not posting:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target vacancy is not open for applications.")
        if posting.deadline:
            dl = posting.deadline if posting.deadline.tzinfo else posting.deadline.replace(tzinfo=datetime.timezone.utc)
            if dl < utcnow():
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Vacancy deadline has passed.")
        app_type = "vacancy"
    elif app_type == "vacancy":
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="job_slug is required for vacancy applications.")

    idem_key = (idempotency_key_header or payload.idempotency_key or "").strip()[:128] or None
    fingerprint = compute_application_fingerprint(
        str(tenant_id),
        str(posting.id) if posting else None,
        payload.candidate_email,
        payload.candidate_phone,
    )

    # Idempotency-Key deduplication: returns same safe confirmation without duplicating records
    if idem_key:
        existing_idem = (
            db.query(JobApplication)
            .filter(
                JobApplication.tenant_id == str(tenant_id),
                JobApplication.idempotency_key == idem_key,
            )
            .first()
        )
        if existing_idem:
            return {
                "public_reference": existing_idem.public_reference,
                "status": existing_idem.status,
                "application_type": existing_idem.application_type,
                "submitted_at": existing_idem.submitted_at.isoformat() if existing_idem.submitted_at else None,
                "message": "Application received.",
            }

    # Silent duplicate window check (24h): prevents duplicate DB clutter WITHOUT leaking email/phone existence
    recent_cutoff = utcnow() - datetime.timedelta(hours=24)
    recent_dup = (
        db.query(JobApplication)
        .filter(
            JobApplication.tenant_id == str(tenant_id),
            JobApplication.dedupe_fingerprint == fingerprint,
            JobApplication.submitted_at >= recent_cutoff,
        )
        .first()
    )
    if recent_dup:
        raw_upload_token, token_hash = generate_upload_token()
        recent_dup.upload_token_hash = token_hash
        db.commit()
        return {
            "public_reference": recent_dup.public_reference,
            "upload_token": raw_upload_token,
            "status": recent_dup.status,
            "application_type": recent_dup.application_type,
            "submitted_at": recent_dup.submitted_at.isoformat() if recent_dup.submitted_at else None,
            "message": "Application received.",
        }

    public_ref = generate_public_reference()
    raw_upload_token, token_hash = generate_upload_token()
    correlation_id = request.headers.get("x-correlation-id") or str(uuid.uuid4())

    app_row = JobApplication(
        tenant_id=str(tenant_id),
        job_posting_id=posting.id if posting else None,
        public_reference=public_ref,
        upload_token_hash=token_hash,
        application_type=app_type,
        desired_department=(payload.desired_department or (posting.department if posting else None)),
        candidate_name=payload.candidate_name.strip(),
        candidate_email=payload.candidate_email.strip().lower(),
        candidate_phone=payload.candidate_phone.strip(),
        structured_answers=payload.structured_answers or {},
        cover_note=payload.cover_note.strip() if payload.cover_note else None,
        consent_accepted=True,
        consent_version=payload.consent_version,
        status="submitted",
        idempotency_key=idem_key,
        dedupe_fingerprint=fingerprint,
        source_metadata={
            "site_slug": cfg.slug,
            "channel": "public_careers_portal",
        },
        human_contact_requested=bool(payload.human_contact_requested),
        retention_expires_at=utcnow() + datetime.timedelta(days=DEFAULT_RETENTION_DAYS),
    )
    db.add(app_row)
    db.flush()

    record_application_event(
        db,
        tenant_id=str(tenant_id),
        application_id=app_row.id,
        event_type="submitted",
        to_status="submitted",
        correlation_id=correlation_id,
        metadata={
            "application_type": app_type,
            "job_slug": posting.slug if posting else None,
            "consent_version": payload.consent_version,
        },
    )
    db.commit()
    db.refresh(app_row)

    return {
        "public_reference": app_row.public_reference,
        "upload_token": raw_upload_token,
        "status": app_row.status,
        "application_type": app_row.application_type,
        "submitted_at": app_row.submitted_at.isoformat() if app_row.submitted_at else None,
        "message": "Your application has been received. Keep your reference code for future communication.",
    }


@public_router.post("/applications/{public_reference}/documents", status_code=status.HTTP_201_CREATED)
async def upload_public_candidate_cv(
    public_reference: str,
    request: Request,
    file: UploadFile = File(...),
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    upload_token: Optional[str] = Header(None, alias="X-Application-Upload-Token"),
    db: Session = Depends(get_public_db),
):
    tenant_id, _, _, _ = _require_resolved_public_site(db, request, slug, hostname)

    app_row = (
        db.query(JobApplication)
        .filter(
            JobApplication.tenant_id == str(tenant_id),
            JobApplication.public_reference == public_reference.strip(),
        )
        .first()
    )
    if not app_row or not verify_upload_token(upload_token, app_row.upload_token_hash):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or expired application upload authorization.",
        )

    file_bytes = await file.read()
    correlation_id = request.headers.get("x-correlation-id") or str(uuid.uuid4())
    try:
        doc = store_candidate_cv(
            db,
            tenant_id=str(tenant_id),
            application=app_row,
            file_bytes=file_bytes,
            raw_filename=file.filename or "cv.pdf",
            correlation_id=correlation_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    return {
        "document_id": str(doc.id),
        "public_reference": app_row.public_reference,
        "original_filename": doc.original_filename,
        "detected_mime": doc.detected_mime,
        "file_size_bytes": doc.file_size_bytes,
        "scan_status": doc.scan_status,
        "message": "CV uploaded securely and queued for safety verification.",
    }


@public_router.get("/applications/status/{public_reference}")
def get_public_application_confirmation(
    public_reference: str,
    request: Request,
    slug: Optional[str] = Query(None, max_length=80),
    hostname: Optional[str] = Query(None, max_length=255),
    db: Session = Depends(get_public_db),
):
    """
    Returns non-sensitive confirmation metadata ONLY.
    Never exposes candidate name, email, phone, CV details, or internal notes.
    """
    tenant_id, cfg, _, _ = _require_resolved_public_site(db, request, slug, hostname)
    app_row = (
        db.query(JobApplication)
        .filter(
            JobApplication.tenant_id == str(tenant_id),
            JobApplication.public_reference == public_reference.strip(),
        )
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application reference not found.")

    doc_count = count_rows(
        db,
        CandidateDocument,
        CandidateDocument.tenant_id == str(tenant_id),
        CandidateDocument.application_id == app_row.id,
    )
    return {
        "slug": cfg.slug,
        "public_reference": app_row.public_reference,
        "application_type": app_row.application_type,
        "status": app_row.status,
        "documents_attached": doc_count,
        "submitted_at": app_row.submitted_at.isoformat() if app_row.submitted_at else None,
    }


# ==============================================================================
# 2. ADMIN RECRUITMENT ROUTER (/api/v1/recruitment/admin)
# ==============================================================================

@admin_router.get("/overview")
def get_recruitment_overview(
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_READ])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    total_jobs = count_rows(db, JobPosting, JobPosting.tenant_id == tid)
    published_jobs = count_rows(db, JobPosting, JobPosting.tenant_id == tid, JobPosting.status == "published")
    total_apps = count_rows(db, JobApplication, JobApplication.tenant_id == tid)
    shortlisted = count_rows(db, JobApplication, JobApplication.tenant_id == tid, JobApplication.status == "shortlisted")
    interview_scheduled = count_rows(
        db, JobApplication, JobApplication.tenant_id == tid, JobApplication.status == "interview_scheduled"
    )
    pending_scans = count_rows(
        db, CandidateDocument, CandidateDocument.tenant_id == tid, CandidateDocument.scan_status == "pending_scan"
    )
    upcoming_interviews = count_rows(
        db,
        InterviewEvent,
        InterviewEvent.tenant_id == tid,
        InterviewEvent.status == "scheduled",
        InterviewEvent.scheduled_at >= utcnow(),
    )
    return {
        "total_jobs": total_jobs,
        "published_jobs": published_jobs,
        "total_applications": total_apps,
        "shortlisted_applications": shortlisted,
        "interview_scheduled_applications": interview_scheduled,
        "pending_cv_scans": pending_scans,
        "upcoming_interviews": upcoming_interviews,
    }


@admin_router.get("/jobs")
def list_admin_jobs(
    status_filter: Optional[str] = Query(None, alias="status"),
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_READ])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    q = db.query(JobPosting).filter(JobPosting.tenant_id == tid)
    if status_filter and status_filter.lower() in JOB_POSTING_STATUSES:
        q = q.filter(JobPosting.status == status_filter.lower())
    jobs = q.order_by(JobPosting.created_at.desc()).all()
    items = []
    for job in jobs:
        cnt = count_rows(
            db, JobApplication, JobApplication.tenant_id == tid, JobApplication.job_posting_id == job.id
        )
        items.append(_serialize_admin_job(job, applicant_count=cnt))
    return {"jobs": items, "total": len(items)}


@admin_router.post("/jobs", status_code=status.HTTP_201_CREATED)
def create_admin_job(
    payload: JobPostingCreatePayload,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    if payload.employment_type not in EMPLOYMENT_TYPES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported employment_type.")

    slug = sanitize_job_slug(payload.slug or payload.title)
    existing = (
        db.query(JobPosting)
        .filter(JobPosting.tenant_id == tid, JobPosting.slug == slug)
        .first()
    )
    if existing:
        slug = f"{slug}-{str(uuid.uuid4())[:6]}"

    job = JobPosting(
        tenant_id=tid,
        slug=slug,
        title=payload.title.strip(),
        title_bn=payload.title_bn.strip() if payload.title_bn else None,
        department=payload.department.strip(),
        employment_type=payload.employment_type,
        location=payload.location.strip() if payload.location else None,
        compensation_note=payload.compensation_note.strip() if payload.compensation_note else None,
        description=payload.description.strip(),
        responsibilities=payload.responsibilities,
        required_qualifications=payload.required_qualifications,
        preferred_qualifications=payload.preferred_qualifications,
        screening_criteria=payload.screening_criteria or {},
        deadline=payload.deadline,
        status="draft",
        created_by_user_id=claims["user_id"],
        updated_by_user_id=claims["user_id"],
    )
    db.add(job)
    db.add(
        AuditLog(
            tenant_id=tid,
            actor_id=claims["user_id"],
            action_type="recruitment.job_created",
            target_entity=f"JobPosting:{slug}",
            event_payload={"title": job.title, "status": "draft"},
            risk_level="Low",
        )
    )
    db.commit()
    db.refresh(job)
    return _serialize_admin_job(job, applicant_count=0)


@admin_router.patch("/jobs/{job_id}")
def update_admin_job(
    job_id: str,
    payload: JobPostingUpdatePayload,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    jid = _parse_uuid(job_id, "job_id")
    job = db.query(JobPosting).filter(JobPosting.tenant_id == tid, JobPosting.id == jid).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job posting not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "employment_type" in updates and updates["employment_type"] not in EMPLOYMENT_TYPES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported employment_type.")
    for k, v in updates.items():
        setattr(job, k, v)
    job.updated_by_user_id = claims["user_id"]
    db.commit()
    db.refresh(job)
    cnt = count_rows(db, JobApplication, JobApplication.tenant_id == tid, JobApplication.job_posting_id == job.id)
    return _serialize_admin_job(job, applicant_count=cnt)


@admin_router.post("/jobs/{job_id}/{action}")
def transition_admin_job_status(
    job_id: str,
    action: str,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    action_map = {"publish": "published", "close": "closed", "archive": "archived", "reopen": "draft"}
    if action not in action_map:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported job action.")
    tid = str(tenant_id)
    jid = _parse_uuid(job_id, "job_id")
    job = db.query(JobPosting).filter(JobPosting.tenant_id == tid, JobPosting.id == jid).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job posting not found.")

    prev = job.status
    job.status = action_map[action]
    if job.status == "published" and not job.published_at:
        job.published_at = utcnow()
    job.updated_by_user_id = claims["user_id"]
    db.add(
        AuditLog(
            tenant_id=tid,
            actor_id=claims["user_id"],
            action_type=f"recruitment.job_{action}",
            target_entity=f"JobPosting:{job.id}",
            event_payload={"from_status": prev, "to_status": job.status, "slug": job.slug},
            risk_level="Medium",
        )
    )
    db.commit()
    db.refresh(job)
    cnt = count_rows(db, JobApplication, JobApplication.tenant_id == tid, JobApplication.job_posting_id == job.id)
    return _serialize_admin_job(job, applicant_count=cnt)


@admin_router.get("/applications")
def list_admin_applications(
    status_filter: Optional[str] = Query(None, alias="status"),
    job_id: Optional[str] = Query(None),
    application_type: Optional[str] = Query(None),
    q: Optional[str] = Query(None, max_length=120),
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_READ])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    query = db.query(JobApplication).filter(JobApplication.tenant_id == tid)
    if status_filter and status_filter.lower() in ALLOWED_APPLICATION_STATUSES:
        query = query.filter(JobApplication.status == status_filter.lower())
    if job_id:
        query = query.filter(JobApplication.job_posting_id == _parse_uuid(job_id, "job_id"))
    if application_type in ("vacancy", "general_cv"):
        query = query.filter(JobApplication.application_type == application_type)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                JobApplication.candidate_name.ilike(like),
                JobApplication.candidate_email.ilike(like),
                JobApplication.public_reference.ilike(like),
                JobApplication.desired_department.ilike(like),
            )
        )

    rows = query.order_by(JobApplication.submitted_at.desc()).limit(200).all()
    job_ids = {r.job_posting_id for r in rows if r.job_posting_id}
    jobs_map: Dict[uuid.UUID, JobPosting] = {}
    if job_ids:
        for jp in db.query(JobPosting).filter(JobPosting.tenant_id == tid, JobPosting.id.in_(job_ids)).all():
            jobs_map[jp.id] = jp

    return {
        "total": len(rows),
        "applications": [
            _serialize_admin_application(r, posting=jobs_map.get(r.job_posting_id)) for r in rows
        ],
    }


@admin_router.get("/applications/export")
def export_admin_applications_csv(
    status_filter: Optional[str] = Query(None, alias="status"),
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_EXPORT])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    q = db.query(JobApplication).filter(JobApplication.tenant_id == tid)
    if status_filter and status_filter.lower() in ALLOWED_APPLICATION_STATUSES:
        q = q.filter(JobApplication.status == status_filter.lower())
    rows = q.order_by(JobApplication.submitted_at.desc()).limit(1000).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "public_reference", "application_type", "desired_department",
        "candidate_name", "candidate_email", "candidate_phone", "status", "submitted_at"
    ])
    for r in rows:
        writer.writerow([
            _csv_safe(r.public_reference),
            _csv_safe(r.application_type),
            _csv_safe(r.desired_department),
            _csv_safe(r.candidate_name),
            _csv_safe(r.candidate_email),
            _csv_safe(r.candidate_phone),
            _csv_safe(r.status),
            r.submitted_at.isoformat() if r.submitted_at else "",
        ])

    db.add(
        AuditLog(
            tenant_id=tid,
            actor_id=claims["user_id"],
            action_type="recruitment.applications_exported",
            target_entity=f"Tenant:{tid}",
            event_payload={"row_count": len(rows), "status_filter": status_filter},
            risk_level="High",
        )
    )
    db.commit()

    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="recruitment-applications.csv"'},
    )


@admin_router.get("/applications/{application_id}")
def get_admin_application_detail(
    application_id: str,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_READ])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    aid = _parse_uuid(application_id, "application_id")
    app_row = db.query(JobApplication).filter(JobApplication.tenant_id == tid, JobApplication.id == aid).first()
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    posting = (
        db.query(JobPosting).filter(JobPosting.tenant_id == tid, JobPosting.id == app_row.job_posting_id).first()
        if app_row.job_posting_id
        else None
    )
    docs = (
        db.query(CandidateDocument)
        .filter(CandidateDocument.tenant_id == tid, CandidateDocument.application_id == aid)
        .order_by(CandidateDocument.uploaded_at.desc())
        .all()
    )
    events = (
        db.query(ApplicationEvent)
        .filter(ApplicationEvent.tenant_id == tid, ApplicationEvent.application_id == aid)
        .order_by(ApplicationEvent.created_at.desc())
        .all()
    )
    screenings = (
        db.query(ScreeningRun)
        .filter(ScreeningRun.tenant_id == tid, ScreeningRun.application_id == aid)
        .order_by(ScreeningRun.created_at.desc())
        .all()
    )
    interviews = (
        db.query(InterviewEvent)
        .filter(InterviewEvent.tenant_id == tid, InterviewEvent.application_id == aid)
        .order_by(InterviewEvent.scheduled_at.asc())
        .all()
    )
    return _serialize_admin_application(
        app_row, posting=posting, docs=docs, events=events, screenings=screenings, interviews=interviews
    )


@admin_router.patch("/applications/{application_id}/status")
def update_application_status(
    application_id: str,
    payload: ApplicationStatusPatchPayload,
    request: Request,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    aid = _parse_uuid(application_id, "application_id")
    app_row = db.query(JobApplication).filter(JobApplication.tenant_id == tid, JobApplication.id == aid).first()
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    next_status = payload.status.strip().lower()
    try:
        validate_status_transition(app_row.status, next_status)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    prev_status = app_row.status
    app_row.status = next_status
    record_application_event(
        db,
        tenant_id=tid,
        application_id=app_row.id,
        event_type="status_changed",
        from_status=prev_status,
        to_status=next_status,
        actor_user_id=claims["user_id"],
        actor_role=claims["role"],
        note=payload.note,
        correlation_id=request.headers.get("x-correlation-id"),
        risk_level="Medium" if next_status in {"offered", "hired", "rejected"} else "Low",
    )
    db.commit()
    db.refresh(app_row)
    return _serialize_admin_application(app_row)


@admin_router.post("/applications/{application_id}/notes", status_code=status.HTTP_201_CREATED)
def add_application_note(
    application_id: str,
    payload: ApplicationNotePayload,
    request: Request,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    aid = _parse_uuid(application_id, "application_id")
    app_row = db.query(JobApplication).filter(JobApplication.tenant_id == tid, JobApplication.id == aid).first()
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    ev = record_application_event(
        db,
        tenant_id=tid,
        application_id=app_row.id,
        event_type="note_added",
        actor_user_id=claims["user_id"],
        actor_role=claims["role"],
        note=payload.note.strip(),
        correlation_id=request.headers.get("x-correlation-id"),
    )
    db.commit()
    db.refresh(ev)
    return _serialize_event(ev)


@admin_router.post("/applications/{application_id}/documents/{document_id}/scan")
def update_candidate_document_scan(
    application_id: str,
    document_id: str,
    payload: DocumentScanUpdatePayload,
    request: Request,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    aid = _parse_uuid(application_id, "application_id")
    did = _parse_uuid(document_id, "document_id")
    next_scan = payload.scan_status.strip().lower()
    if next_scan not in DOCUMENT_SCAN_STATUSES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported scan_status.")

    doc = (
        db.query(CandidateDocument)
        .filter(
            CandidateDocument.tenant_id == tid,
            CandidateDocument.application_id == aid,
            CandidateDocument.id == did,
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    prev = doc.scan_status
    doc.scan_status = next_scan
    doc.scanned_at = utcnow()
    doc.scan_details = {
        "engine": payload.scanner_engine,
        "details": payload.details or "",
        "verified_by": claims["user_id"],
    }
    if payload.extracted_text is not None and next_scan == "clean":
        doc.extracted_text = payload.extracted_text

    record_application_event(
        db,
        tenant_id=tid,
        application_id=aid,
        event_type="cv_scan_updated",
        actor_user_id=claims["user_id"],
        actor_role=claims["role"],
        correlation_id=request.headers.get("x-correlation-id"),
        metadata={"document_id": str(doc.id), "from_scan": prev, "to_scan": next_scan},
        risk_level="Medium",
    )
    db.commit()
    db.refresh(doc)
    return _serialize_document_meta(doc)


@admin_router.get("/applications/{application_id}/documents/{document_id}/download")
def download_candidate_document(
    application_id: str,
    document_id: str,
    request: Request,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_READ])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    aid = _parse_uuid(application_id, "application_id")
    did = _parse_uuid(document_id, "document_id")
    doc = (
        db.query(CandidateDocument)
        .filter(
            CandidateDocument.tenant_id == tid,
            CandidateDocument.application_id == aid,
            CandidateDocument.id == did,
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    try:
        file_bytes, verified_doc = fetch_verified_candidate_cv(
            db,
            tenant_id=tid,
            doc=doc,
            actor_user_id=claims["user_id"],
            actor_role=claims["role"],
            correlation_id=request.headers.get("x-correlation-id"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_423_LOCKED, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc

    return Response(
        content=file_bytes,
        media_type=verified_doc.detected_mime,
        headers={
            "Content-Disposition": f'attachment; filename="{verified_doc.original_filename}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@admin_router.post("/applications/{application_id}/screen", status_code=status.HTTP_201_CREATED)
def run_application_advisory_screening(
    application_id: str,
    payload: ScreeningRequestPayload,
    request: Request,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    aid = _parse_uuid(application_id, "application_id")
    app_row = db.query(JobApplication).filter(JobApplication.tenant_id == tid, JobApplication.id == aid).first()
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    posting = (
        db.query(JobPosting).filter(JobPosting.tenant_id == tid, JobPosting.id == app_row.job_posting_id).first()
        if app_row.job_posting_id
        else None
    )
    run = run_advisory_screening(
        db,
        tenant_id=tid,
        application=app_row,
        posting=posting,
        actor_user_id=claims["user_id"],
        actor_role=claims["role"],
        rubric_override=payload.rubric_override,
        correlation_id=request.headers.get("x-correlation-id"),
    )
    return _serialize_screening(run)


@admin_router.post("/applications/{application_id}/interviews", status_code=status.HTTP_201_CREATED)
def schedule_application_interview(
    application_id: str,
    payload: InterviewCreatePayload,
    request: Request,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    aid = _parse_uuid(application_id, "application_id")
    if payload.mode not in INTERVIEW_MODES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported interview mode.")
    app_row = db.query(JobApplication).filter(JobApplication.tenant_id == tid, JobApplication.id == aid).first()
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    iv = InterviewEvent(
        tenant_id=tid,
        application_id=app_row.id,
        scheduled_at=payload.scheduled_at,
        timezone_name=payload.timezone_name,
        mode=payload.mode,
        location_or_link=payload.location_or_link,
        interviewer_name=payload.interviewer_name,
        status="scheduled",
        notes=payload.notes,
        created_by_user_id=claims["user_id"],
    )
    db.add(iv)
    db.flush()

    record_application_event(
        db,
        tenant_id=tid,
        application_id=app_row.id,
        event_type="interview_scheduled",
        actor_user_id=claims["user_id"],
        actor_role=claims["role"],
        correlation_id=request.headers.get("x-correlation-id"),
        metadata={"interview_id": str(iv.id), "mode": iv.mode, "scheduled_at": iv.scheduled_at.isoformat()},
    )
    db.commit()
    db.refresh(iv)
    return _serialize_interview(iv)


@admin_router.patch("/interviews/{interview_id}")
def update_application_interview(
    interview_id: str,
    payload: InterviewUpdatePayload,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    iid = _parse_uuid(interview_id, "interview_id")
    iv = db.query(InterviewEvent).filter(InterviewEvent.tenant_id == tid, InterviewEvent.id == iid).first()
    if not iv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview event not found.")
    updates = payload.model_dump(exclude_unset=True)
    if "status" in updates and updates["status"] not in INTERVIEW_STATUSES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported interview status.")
    if "mode" in updates and updates["mode"] not in INTERVIEW_MODES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported interview mode.")
    for k, v in updates.items():
        setattr(iv, k, v)
    db.commit()
    db.refresh(iv)
    return _serialize_interview(iv)


@admin_router.post("/applications/{application_id}/notify")
def notify_candidate_via_outbox(
    application_id: str,
    payload: CandidateNotifyPayload,
    request: Request,
    idempotency_key_header: Optional[str] = Header(None, alias="Idempotency-Key"),
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    aid = _parse_uuid(application_id, "application_id")
    app_row = db.query(JobApplication).filter(JobApplication.tenant_id == tid, JobApplication.id == aid).first()
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    idem = (idempotency_key_header or payload.idempotency_key or f"rec-notify-{aid}-{uuid.uuid4()}").strip()[:128]
    try:
        outbox, created = enqueue_candidate_notification(
            db,
            tenant_id=tid,
            application=app_row,
            channel=payload.channel,
            subject=payload.subject,
            body=payload.body,
            actor_user_id=claims["user_id"],
            actor_role=claims["role"],
            idempotency_key=idem,
            correlation_id=request.headers.get("x-correlation-id"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return {
        "outbox_id": str(outbox.id),
        "channel": outbox.channel,
        "status": outbox.status,
        "created_new": created,
        "idempotency_key": idem,
        "provider_note": (
            "WhatsApp Business API credentials are not configured; queued only without external dispatch."
            if outbox.provider == "unconfigured_whatsapp"
            else "Queued in transactional notification outbox."
        ),
    }


@admin_router.delete("/applications/{application_id}/retention")
def apply_application_retention_deletion(
    application_id: str,
    request: Request,
    claims: dict = Depends(require_permissions([Permission.RECRUITMENT_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    """
    Anonymizes candidate PII and deletes stored CVs under retention/erasure policy
    while keeping the immutable audit ledger intact.
    """
    tid = str(tenant_id)
    aid = _parse_uuid(application_id, "application_id")
    app_row = db.query(JobApplication).filter(JobApplication.tenant_id == tid, JobApplication.id == aid).first()
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    docs = (
        db.query(CandidateDocument)
        .filter(CandidateDocument.tenant_id == tid, CandidateDocument.application_id == aid)
        .all()
    )
    deleted_docs = 0
    for d in docs:
        if d.uploaded_asset_id:
            StorageService.delete_file(db, tid, d.uploaded_asset_id)
        d.retention_state = "deleted"
        d.extracted_text = None
        deleted_docs += 1

    app_row.candidate_name = "Anonymized Candidate"
    app_row.candidate_email = f"anonymized+{app_row.public_reference.lower()}@redacted.local"
    app_row.candidate_phone = "REDACTED"
    app_row.cover_note = None
    app_row.structured_answers = {}
    app_row.is_anonymized = True
    app_row.status = "archived"

    record_application_event(
        db,
        tenant_id=tid,
        application_id=app_row.id,
        event_type="retention_deleted",
        to_status="archived",
        actor_user_id=claims["user_id"],
        actor_role=claims["role"],
        correlation_id=request.headers.get("x-correlation-id"),
        metadata={"documents_deleted": deleted_docs},
        risk_level="High",
    )
    db.commit()
    return {
        "application_id": str(app_row.id),
        "is_anonymized": True,
        "documents_deleted": deleted_docs,
    }


# ==============================================================================
# 3. OMNICHANNEL WORKSPACE ROUTER (/api/v1/omnichannel/admin)
# ==============================================================================

@omnichannel_router.get("/channels")
def list_omnichannel_channels(
    claims: dict = Depends(require_permissions([Permission.OMNICHANNEL_READ])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    channels = get_omnichannel_channel_status(db, str(tenant_id))
    return {"channels": channels}


@omnichannel_router.get("/drafts")
def list_omnichannel_drafts(
    claims: dict = Depends(require_permissions([Permission.OMNICHANNEL_READ])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(OmnichannelDraft)
        .filter(OmnichannelDraft.tenant_id == str(tenant_id))
        .order_by(OmnichannelDraft.updated_at.desc())
        .limit(100)
        .all()
    )
    return {"drafts": [_serialize_draft(d) for d in rows], "total": len(rows)}


@omnichannel_router.post("/drafts", status_code=status.HTTP_201_CREATED)
def create_omnichannel_draft(
    payload: OmnichannelDraftCreatePayload,
    claims: dict = Depends(require_permissions([Permission.OMNICHANNEL_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    allowed_channels = {"website", "facebook_page", "instagram", "messenger", "whatsapp_business"}
    channels = [c for c in payload.target_channels if c in allowed_channels] or ["website"]
    previews = build_channel_previews(payload.title, payload.body_en, payload.body_bn, channels)
    fp = compute_draft_fingerprint(tid, payload.title, payload.body_en, channels)

    draft = OmnichannelDraft(
        tenant_id=tid,
        title=payload.title.strip(),
        content_type=payload.content_type.strip(),
        body_en=payload.body_en.strip(),
        body_bn=payload.body_bn.strip() if payload.body_bn else None,
        media_urls=payload.media_urls or [],
        target_channels=channels,
        channel_previews=previews,
        publish_results={},
        approval_status="draft",
        scheduled_for=payload.scheduled_for,
        source_entity_type=payload.source_entity_type,
        source_entity_id=payload.source_entity_id,
        content_fingerprint=fp,
        created_by_user_id=claims["user_id"],
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return _serialize_draft(draft)


@omnichannel_router.post("/drafts/{draft_id}/submit-approval")
def submit_omnichannel_draft_for_approval(
    draft_id: str,
    claims: dict = Depends(require_permissions([Permission.OMNICHANNEL_MANAGE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    did = _parse_uuid(draft_id, "draft_id")
    draft = db.query(OmnichannelDraft).filter(OmnichannelDraft.tenant_id == tid, OmnichannelDraft.id == did).first()
    if not draft:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Draft not found.")
    draft.approval_status = "pending_approval"
    db.commit()
    db.refresh(draft)
    return _serialize_draft(draft)


@omnichannel_router.post("/drafts/{draft_id}/approve")
def approve_omnichannel_draft(
    draft_id: str,
    claims: dict = Depends(require_permissions([Permission.OMNICHANNEL_APPROVE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tid = str(tenant_id)
    did = _parse_uuid(draft_id, "draft_id")
    draft = db.query(OmnichannelDraft).filter(OmnichannelDraft.tenant_id == tid, OmnichannelDraft.id == did).first()
    if not draft:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Draft not found.")
    draft.approval_status = "approved"
    draft.approved_by_user_id = claims["user_id"]
    draft.approved_at = utcnow()
    db.add(
        AuditLog(
            tenant_id=tid,
            actor_id=claims["user_id"],
            action_type="omnichannel.draft_approved",
            target_entity=f"OmnichannelDraft:{draft.id}",
            event_payload={"title": draft.title, "channels": draft.target_channels},
            risk_level="Medium",
        )
    )
    db.commit()
    db.refresh(draft)
    return _serialize_draft(draft)


@omnichannel_router.post("/drafts/{draft_id}/publish")
def publish_omnichannel_draft(
    draft_id: str,
    claims: dict = Depends(require_permissions([Permission.OMNICHANNEL_APPROVE])),
    tenant_id: str = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    """
    Executes channel-by-channel publication checks honestly:
    - Requires prior human approval (`approval_status == 'approved'`).
    - Never fabricates external Facebook/Instagram/Messenger/WhatsApp delivery:
      any channel without verified credentials returns `status: 'not_configured'`.
    """
    tid = str(tenant_id)
    did = _parse_uuid(draft_id, "draft_id")
    draft = db.query(OmnichannelDraft).filter(OmnichannelDraft.tenant_id == tid, OmnichannelDraft.id == did).first()
    if not draft:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Draft not found.")
    if draft.approval_status != "approved":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Human approval is required before publishing a draft.",
        )

    channel_map = {c["channel"]: c for c in get_omnichannel_channel_status(db, tid)}
    results: Dict[str, Any] = {}
    any_published = False

    for ch in (draft.target_channels or []):
        info = channel_map.get(ch)
        if not info or not info["connected"]:
            results[ch] = {
                "status": "not_configured",
                "delivered": False,
                "message": (info["setup_note"] if info else "Channel adapter not configured."),
            }
        elif ch == "website":
            results[ch] = {
                "status": "staged_for_cms",
                "delivered": True,
                "message": "Approved and staged for institutional Website CMS publication.",
            }
            any_published = True
        else:
            # Real external Meta adapter dispatch is intentionally gated until verified tenant OAuth/tokens exist
            results[ch] = {
                "status": "queued_external_adapter",
                "delivered": False,
                "message": "Queued for external Meta Graph API worker verification.",
            }

    draft.publish_results = results
    if any_published:
        draft.approval_status = "published"
    db.add(
        AuditLog(
            tenant_id=tid,
            actor_id=claims["user_id"],
            action_type="omnichannel.draft_publish_attempted",
            target_entity=f"OmnichannelDraft:{draft.id}",
            event_payload={"results": results},
            risk_level="Medium",
        )
    )
    db.commit()
    db.refresh(draft)
    return _serialize_draft(draft)
