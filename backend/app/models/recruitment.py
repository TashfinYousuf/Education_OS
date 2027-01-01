# backend/app/models/recruitment.py
"""
Multi-Tenant Recruitment & Omnichannel Workspace Models.
All entities are strictly tenant-scoped (tenant_id String(64) indexed) with
PostgreSQL Row-Level Security enforcement via Alembic migration d3e4f5a6b7c8.
"""
import datetime
import uuid

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)

from app.models.base import Base, SafeUUID


def _utcnow() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


class JobPosting(Base):
    """Tenant-scoped vacancy managed by authorized school/HR staff."""

    __tablename__ = "job_postings"
    __table_args__ = (
        UniqueConstraint("tenant_id", "slug", name="uq_job_postings_tenant_slug"),
        Index("ix_job_postings_tenant_status", "tenant_id", "status"),
        Index("ix_job_postings_tenant_deadline", "tenant_id", "deadline"),
    )

    id = Column(SafeUUID(), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(String(64), nullable=False, index=True)
    slug = Column(String(120), nullable=False)
    title = Column(String(200), nullable=False)
    title_bn = Column(String(200), nullable=True)
    department = Column(String(120), nullable=False, default="Academics")
    employment_type = Column(String(40), nullable=False, default="full_time")
    location = Column(String(200), nullable=True)
    compensation_note = Column(String(200), nullable=True)
    description = Column(Text, nullable=False)
    responsibilities = Column(Text, nullable=True)
    required_qualifications = Column(Text, nullable=True)
    preferred_qualifications = Column(Text, nullable=True)
    screening_criteria = Column(JSON, nullable=False, default=dict)
    deadline = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(32), nullable=False, default="draft", index=True)
    published_at = Column(DateTime(timezone=True), nullable=True)
    created_by_user_id = Column(String(64), nullable=True)
    updated_by_user_id = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


class JobApplication(Base):
    """Candidate application for a specific vacancy or general CV pool."""

    __tablename__ = "job_applications"
    __table_args__ = (
        UniqueConstraint("tenant_id", "public_reference", name="uq_job_applications_tenant_ref"),
        Index("ix_job_applications_tenant_status", "tenant_id", "status"),
        Index("ix_job_applications_tenant_posting", "tenant_id", "job_posting_id"),
        Index("ix_job_applications_tenant_dedupe", "tenant_id", "dedupe_fingerprint"),
        Index("ix_job_applications_tenant_idem", "tenant_id", "idempotency_key"),
    )

    id = Column(SafeUUID(), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(String(64), nullable=False, index=True)
    job_posting_id = Column(SafeUUID(), ForeignKey("job_postings.id", ondelete="SET NULL"), nullable=True)
    public_reference = Column(String(48), nullable=False, unique=True, index=True)
    upload_token_hash = Column(String(64), nullable=True)
    application_type = Column(String(32), nullable=False, default="vacancy")  # vacancy | general_cv
    desired_department = Column(String(120), nullable=True)
    candidate_name = Column(String(180), nullable=False)
    candidate_email = Column(String(200), nullable=False)
    candidate_phone = Column(String(32), nullable=False)
    structured_answers = Column(JSON, nullable=False, default=dict)
    cover_note = Column(Text, nullable=True)
    consent_accepted = Column(Boolean, nullable=False, default=True)
    consent_version = Column(String(32), nullable=False, default="2026-v1")
    status = Column(String(32), nullable=False, default="submitted", index=True)
    idempotency_key = Column(String(128), nullable=True)
    dedupe_fingerprint = Column(String(64), nullable=False, index=True)
    source_metadata = Column(JSON, nullable=False, default=dict)
    human_contact_requested = Column(Boolean, nullable=False, default=False)
    automation_paused = Column(Boolean, nullable=False, default=False)
    retention_expires_at = Column(DateTime(timezone=True), nullable=True)
    is_anonymized = Column(Boolean, nullable=False, default=False)
    submitted_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


class CandidateDocument(Base):
    """
    Private candidate CV / supporting document record.
    NEVER stores public URLs; access requires private signed download after clean scan.
    """

    __tablename__ = "candidate_documents"
    __table_args__ = (
        Index("ix_candidate_documents_tenant_app", "tenant_id", "application_id"),
        Index("ix_candidate_documents_tenant_scan", "tenant_id", "scan_status"),
    )

    id = Column(SafeUUID(), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(String(64), nullable=False, index=True)
    application_id = Column(SafeUUID(), ForeignKey("job_applications.id", ondelete="CASCADE"), nullable=False, index=True)
    uploaded_asset_id = Column(SafeUUID(), ForeignKey("uploaded_assets.id", ondelete="SET NULL"), nullable=True)
    storage_key = Column(String(512), nullable=False, unique=True)
    original_filename = Column(String(255), nullable=False)
    detected_mime = Column(String(128), nullable=False)
    file_size_bytes = Column(BigInteger, nullable=False)
    sha256_checksum = Column(String(64), nullable=False, index=True)
    scan_status = Column(String(32), nullable=False, default="pending_scan", index=True)
    scan_details = Column(JSON, nullable=False, default=dict)
    extracted_text = Column(Text, nullable=True)
    retention_state = Column(String(32), nullable=False, default="active")
    uploaded_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    scanned_at = Column(DateTime(timezone=True), nullable=True)


class ApplicationEvent(Base):
    """Append-only immutable audit & workflow timeline for every recruitment action."""

    __tablename__ = "application_events"
    __table_args__ = (
        Index("ix_application_events_tenant_app_time", "tenant_id", "application_id", "created_at"),
    )

    id = Column(SafeUUID(), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(String(64), nullable=False, index=True)
    application_id = Column(SafeUUID(), ForeignKey("job_applications.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type = Column(String(64), nullable=False, index=True)
    from_status = Column(String(32), nullable=True)
    to_status = Column(String(32), nullable=True)
    actor_user_id = Column(String(64), nullable=True)
    actor_role = Column(String(32), nullable=True)
    note = Column(Text, nullable=True)
    correlation_id = Column(String(64), nullable=True)
    metadata_payload = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class ScreeningRun(Base):
    """Advisory AI-assisted screening run with rubric versioning and evidence grounding."""

    __tablename__ = "screening_runs"
    __table_args__ = (
        Index("ix_screening_runs_tenant_app", "tenant_id", "application_id", "created_at"),
    )

    id = Column(SafeUUID(), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(String(64), nullable=False, index=True)
    application_id = Column(SafeUUID(), ForeignKey("job_applications.id", ondelete="CASCADE"), nullable=False, index=True)
    provider = Column(String(64), nullable=False, default="unconfigured")
    model_name = Column(String(128), nullable=False, default="none")
    prompt_version = Column(String(64), nullable=False, default="recruitment-screen-v1")
    rubric_version = Column(String(64), nullable=False, default="rubric-v1")
    criteria_snapshot = Column(JSON, nullable=False, default=dict)
    status = Column(String(32), nullable=False, default="unavailable")  # completed | unavailable | failed
    advisory_only = Column(Boolean, nullable=False, default=True)
    overall_score = Column(Integer, nullable=True)
    recommendation_band = Column(String(40), nullable=False, default="unavailable")
    evidence_items = Column(JSON, nullable=False, default=list)
    missing_evidence = Column(JSON, nullable=False, default=list)
    confidence = Column(Float, nullable=True)
    limitations = Column(Text, nullable=True)
    prompt_injection_detected = Column(Boolean, nullable=False, default=False)
    raw_summary = Column(Text, nullable=True)
    requested_by_user_id = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class InterviewEvent(Base):
    """Interview scheduling record for a candidate application."""

    __tablename__ = "interview_events"
    __table_args__ = (
        Index("ix_interview_events_tenant_app", "tenant_id", "application_id"),
        Index("ix_interview_events_tenant_sched", "tenant_id", "scheduled_at"),
    )

    id = Column(SafeUUID(), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(String(64), nullable=False, index=True)
    application_id = Column(SafeUUID(), ForeignKey("job_applications.id", ondelete="CASCADE"), nullable=False, index=True)
    scheduled_at = Column(DateTime(timezone=True), nullable=False)
    timezone_name = Column(String(64), nullable=False, default="Asia/Dhaka")
    mode = Column(String(32), nullable=False, default="in_person")  # in_person | video | phone
    location_or_link = Column(String(500), nullable=True)
    interviewer_name = Column(String(150), nullable=True)
    interviewer_user_id = Column(String(64), nullable=True)
    status = Column(String(32), nullable=False, default="scheduled")  # scheduled | completed | cancelled | rescheduled | no_show
    notes = Column(Text, nullable=True)
    created_by_user_id = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


class OmnichannelDraft(Base):
    """
    Canonical multi-channel institutional content draft.
    Supports draft -> review/preview -> human approval -> channel dispatch
    with honest capability and credential boundaries for external Meta channels.
    """

    __tablename__ = "omnichannel_drafts"
    __table_args__ = (
        Index("ix_omnichannel_drafts_tenant_status", "tenant_id", "approval_status"),
        Index("ix_omnichannel_drafts_tenant_fp", "tenant_id", "content_fingerprint"),
    )

    id = Column(SafeUUID(), primary_key=True, default=uuid.uuid4)
    tenant_id = Column(String(64), nullable=False, index=True)
    title = Column(String(220), nullable=False)
    content_type = Column(String(48), nullable=False, default="vacancy_announcement")
    body_en = Column(Text, nullable=False)
    body_bn = Column(Text, nullable=True)
    media_urls = Column(JSON, nullable=False, default=list)
    target_channels = Column(JSON, nullable=False, default=list)
    channel_previews = Column(JSON, nullable=False, default=dict)
    publish_results = Column(JSON, nullable=False, default=dict)
    approval_status = Column(String(32), nullable=False, default="draft", index=True)
    scheduled_for = Column(DateTime(timezone=True), nullable=True)
    source_entity_type = Column(String(64), nullable=True)
    source_entity_id = Column(String(64), nullable=True)
    content_fingerprint = Column(String(64), nullable=False, index=True)
    approved_by_user_id = Column(String(64), nullable=True)
    approved_at = Column(DateTime(timezone=True), nullable=True)
    created_by_user_id = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)
