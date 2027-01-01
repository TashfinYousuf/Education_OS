"""recruitment_and_omnichannel_workspace

Revision ID: d3e4f5a6b7c8
Revises: c2d3e4f5a6b7
Create Date: 2027-01-01 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import context, op
import sqlalchemy as sa

revision: str = "d3e4f5a6b7c8"
down_revision: Union[str, Sequence[str], None] = "c2d3e4f5a6b7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _now_default(is_pg: bool):
    return sa.text("now()") if is_pg else sa.func.now()


def upgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"
    offline = context.is_offline_mode()
    existing_tables: set[str] = set()
    if not offline:
        insp = sa.inspect(bind)
        existing_tables = set(insp.get_table_names())

    # 1. job_postings
    if "job_postings" not in existing_tables:
        op.create_table(
            "job_postings",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("slug", sa.String(length=120), nullable=False),
            sa.Column("title", sa.String(length=200), nullable=False),
            sa.Column("title_bn", sa.String(length=200), nullable=True),
            sa.Column("department", sa.String(length=120), nullable=False, server_default="Academics"),
            sa.Column("employment_type", sa.String(length=40), nullable=False, server_default="full_time"),
            sa.Column("location", sa.String(length=200), nullable=True),
            sa.Column("compensation_note", sa.String(length=200), nullable=True),
            sa.Column("description", sa.Text(), nullable=False),
            sa.Column("responsibilities", sa.Text(), nullable=True),
            sa.Column("required_qualifications", sa.Text(), nullable=True),
            sa.Column("preferred_qualifications", sa.Text(), nullable=True),
            sa.Column("screening_criteria", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
            sa.Column("deadline", sa.DateTime(timezone=True), nullable=True),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="draft"),
            sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_by_user_id", sa.String(length=64), nullable=True),
            sa.Column("updated_by_user_id", sa.String(length=64), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("tenant_id", "slug", name="uq_job_postings_tenant_slug"),
        )
        op.create_index("ix_job_postings_tenant_id", "job_postings", ["tenant_id"], unique=False)
        op.create_index("ix_job_postings_status", "job_postings", ["status"], unique=False)
        op.create_index("ix_job_postings_tenant_status", "job_postings", ["tenant_id", "status"], unique=False)
        op.create_index("ix_job_postings_tenant_deadline", "job_postings", ["tenant_id", "deadline"], unique=False)

    # 2. job_applications
    if "job_applications" not in existing_tables:
        op.create_table(
            "job_applications",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("job_posting_id", sa.UUID(), nullable=True),
            sa.Column("public_reference", sa.String(length=48), nullable=False),
            sa.Column("upload_token_hash", sa.String(length=64), nullable=True),
            sa.Column("application_type", sa.String(length=32), nullable=False, server_default="vacancy"),
            sa.Column("desired_department", sa.String(length=120), nullable=True),
            sa.Column("candidate_name", sa.String(length=180), nullable=False),
            sa.Column("candidate_email", sa.String(length=200), nullable=False),
            sa.Column("candidate_phone", sa.String(length=32), nullable=False),
            sa.Column("structured_answers", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
            sa.Column("cover_note", sa.Text(), nullable=True),
            sa.Column("consent_accepted", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("consent_version", sa.String(length=32), nullable=False, server_default="2026-v1"),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="submitted"),
            sa.Column("idempotency_key", sa.String(length=128), nullable=True),
            sa.Column("dedupe_fingerprint", sa.String(length=64), nullable=False),
            sa.Column("source_metadata", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
            sa.Column("human_contact_requested", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("automation_paused", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("retention_expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("is_anonymized", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("submitted_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.ForeignKeyConstraint(["job_posting_id"], ["job_postings.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("public_reference"),
            sa.UniqueConstraint("tenant_id", "public_reference", name="uq_job_applications_tenant_ref"),
        )
        op.create_index("ix_job_applications_tenant_id", "job_applications", ["tenant_id"], unique=False)
        op.create_index("ix_job_applications_public_reference", "job_applications", ["public_reference"], unique=True)
        op.create_index("ix_job_applications_status", "job_applications", ["status"], unique=False)
        op.create_index("ix_job_applications_dedupe_fingerprint", "job_applications", ["dedupe_fingerprint"], unique=False)
        op.create_index("ix_job_applications_tenant_status", "job_applications", ["tenant_id", "status"], unique=False)
        op.create_index("ix_job_applications_tenant_posting", "job_applications", ["tenant_id", "job_posting_id"], unique=False)
        op.create_index("ix_job_applications_tenant_dedupe", "job_applications", ["tenant_id", "dedupe_fingerprint"], unique=False)
        op.create_index("ix_job_applications_tenant_idem", "job_applications", ["tenant_id", "idempotency_key"], unique=False)

    # 3. candidate_documents
    if "candidate_documents" not in existing_tables:
        op.create_table(
            "candidate_documents",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("application_id", sa.UUID(), nullable=False),
            sa.Column("uploaded_asset_id", sa.UUID(), nullable=True),
            sa.Column("storage_key", sa.String(length=512), nullable=False),
            sa.Column("original_filename", sa.String(length=255), nullable=False),
            sa.Column("detected_mime", sa.String(length=128), nullable=False),
            sa.Column("file_size_bytes", sa.BigInteger(), nullable=False),
            sa.Column("sha256_checksum", sa.String(length=64), nullable=False),
            sa.Column("scan_status", sa.String(length=32), nullable=False, server_default="pending_scan"),
            sa.Column("scan_details", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
            sa.Column("extracted_text", sa.Text(), nullable=True),
            sa.Column("retention_state", sa.String(length=32), nullable=False, server_default="active"),
            sa.Column("uploaded_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.Column("scanned_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(["application_id"], ["job_applications.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["uploaded_asset_id"], ["uploaded_assets.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("storage_key"),
        )
        op.create_index("ix_candidate_documents_tenant_id", "candidate_documents", ["tenant_id"], unique=False)
        op.create_index("ix_candidate_documents_application_id", "candidate_documents", ["application_id"], unique=False)
        op.create_index("ix_candidate_documents_sha256_checksum", "candidate_documents", ["sha256_checksum"], unique=False)
        op.create_index("ix_candidate_documents_scan_status", "candidate_documents", ["scan_status"], unique=False)
        op.create_index("ix_candidate_documents_tenant_app", "candidate_documents", ["tenant_id", "application_id"], unique=False)
        op.create_index("ix_candidate_documents_tenant_scan", "candidate_documents", ["tenant_id", "scan_status"], unique=False)

    # 4. application_events
    if "application_events" not in existing_tables:
        op.create_table(
            "application_events",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("application_id", sa.UUID(), nullable=False),
            sa.Column("event_type", sa.String(length=64), nullable=False),
            sa.Column("from_status", sa.String(length=32), nullable=True),
            sa.Column("to_status", sa.String(length=32), nullable=True),
            sa.Column("actor_user_id", sa.String(length=64), nullable=True),
            sa.Column("actor_role", sa.String(length=32), nullable=True),
            sa.Column("note", sa.Text(), nullable=True),
            sa.Column("correlation_id", sa.String(length=64), nullable=True),
            sa.Column("metadata_payload", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.ForeignKeyConstraint(["application_id"], ["job_applications.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_application_events_tenant_id", "application_events", ["tenant_id"], unique=False)
        op.create_index("ix_application_events_application_id", "application_events", ["application_id"], unique=False)
        op.create_index("ix_application_events_event_type", "application_events", ["event_type"], unique=False)
        op.create_index("ix_application_events_tenant_app_time", "application_events", ["tenant_id", "application_id", "created_at"], unique=False)

    # 5. screening_runs
    if "screening_runs" not in existing_tables:
        op.create_table(
            "screening_runs",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("application_id", sa.UUID(), nullable=False),
            sa.Column("provider", sa.String(length=64), nullable=False, server_default="unconfigured"),
            sa.Column("model_name", sa.String(length=128), nullable=False, server_default="none"),
            sa.Column("prompt_version", sa.String(length=64), nullable=False, server_default="recruitment-screen-v1"),
            sa.Column("rubric_version", sa.String(length=64), nullable=False, server_default="rubric-v1"),
            sa.Column("criteria_snapshot", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="unavailable"),
            sa.Column("advisory_only", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("overall_score", sa.Integer(), nullable=True),
            sa.Column("recommendation_band", sa.String(length=40), nullable=False, server_default="unavailable"),
            sa.Column("evidence_items", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
            sa.Column("missing_evidence", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
            sa.Column("confidence", sa.Float(), nullable=True),
            sa.Column("limitations", sa.Text(), nullable=True),
            sa.Column("prompt_injection_detected", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("raw_summary", sa.Text(), nullable=True),
            sa.Column("requested_by_user_id", sa.String(length=64), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.ForeignKeyConstraint(["application_id"], ["job_applications.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_screening_runs_tenant_id", "screening_runs", ["tenant_id"], unique=False)
        op.create_index("ix_screening_runs_application_id", "screening_runs", ["application_id"], unique=False)
        op.create_index("ix_screening_runs_tenant_app", "screening_runs", ["tenant_id", "application_id", "created_at"], unique=False)

    # 6. interview_events
    if "interview_events" not in existing_tables:
        op.create_table(
            "interview_events",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("application_id", sa.UUID(), nullable=False),
            sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("timezone_name", sa.String(length=64), nullable=False, server_default="Asia/Dhaka"),
            sa.Column("mode", sa.String(length=32), nullable=False, server_default="in_person"),
            sa.Column("location_or_link", sa.String(length=500), nullable=True),
            sa.Column("interviewer_name", sa.String(length=150), nullable=True),
            sa.Column("interviewer_user_id", sa.String(length=64), nullable=True),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="scheduled"),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("created_by_user_id", sa.String(length=64), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.ForeignKeyConstraint(["application_id"], ["job_applications.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_interview_events_tenant_id", "interview_events", ["tenant_id"], unique=False)
        op.create_index("ix_interview_events_application_id", "interview_events", ["application_id"], unique=False)
        op.create_index("ix_interview_events_tenant_app", "interview_events", ["tenant_id", "application_id"], unique=False)
        op.create_index("ix_interview_events_tenant_sched", "interview_events", ["tenant_id", "scheduled_at"], unique=False)

    # 7. omnichannel_drafts
    if "omnichannel_drafts" not in existing_tables:
        op.create_table(
            "omnichannel_drafts",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("title", sa.String(length=220), nullable=False),
            sa.Column("content_type", sa.String(length=48), nullable=False, server_default="vacancy_announcement"),
            sa.Column("body_en", sa.Text(), nullable=False),
            sa.Column("body_bn", sa.Text(), nullable=True),
            sa.Column("media_urls", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
            sa.Column("target_channels", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
            sa.Column("channel_previews", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
            sa.Column("publish_results", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
            sa.Column("approval_status", sa.String(length=32), nullable=False, server_default="draft"),
            sa.Column("scheduled_for", sa.DateTime(timezone=True), nullable=True),
            sa.Column("source_entity_type", sa.String(length=64), nullable=True),
            sa.Column("source_entity_id", sa.String(length=64), nullable=True),
            sa.Column("content_fingerprint", sa.String(length=64), nullable=False),
            sa.Column("approved_by_user_id", sa.String(length=64), nullable=True),
            sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_by_user_id", sa.String(length=64), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=_now_default(is_pg), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_omnichannel_drafts_tenant_id", "omnichannel_drafts", ["tenant_id"], unique=False)
        op.create_index("ix_omnichannel_drafts_approval_status", "omnichannel_drafts", ["approval_status"], unique=False)
        op.create_index("ix_omnichannel_drafts_content_fingerprint", "omnichannel_drafts", ["content_fingerprint"], unique=False)
        op.create_index("ix_omnichannel_drafts_tenant_status", "omnichannel_drafts", ["tenant_id", "approval_status"], unique=False)
        op.create_index("ix_omnichannel_drafts_tenant_fp", "omnichannel_drafts", ["tenant_id", "content_fingerprint"], unique=False)

    # 8. Native PostgreSQL RLS policies for strict tenant isolation
    if is_pg:
        strict_tenant_tables = [
            "job_postings",
            "job_applications",
            "candidate_documents",
            "application_events",
            "screening_runs",
            "interview_events",
            "omnichannel_drafts",
        ]
        for tbl in strict_tenant_tables:
            op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;")
            op.execute(f"ALTER TABLE {tbl} FORCE ROW LEVEL SECURITY;")
            op.execute(f"DROP POLICY IF EXISTS tenant_isolation_{tbl} ON {tbl};")
            op.execute(
                f"""
                CREATE POLICY tenant_isolation_{tbl} ON {tbl}
                AS PERMISSIVE FOR ALL
                TO authenticated
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
                """
            )
            op.execute(f"GRANT ALL ON {tbl} TO authenticated;")


def downgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"
    for tbl in [
        "omnichannel_drafts",
        "interview_events",
        "screening_runs",
        "application_events",
        "candidate_documents",
        "job_applications",
        "job_postings",
    ]:
        if is_pg:
            op.execute(f"DROP POLICY IF EXISTS tenant_isolation_{tbl} ON {tbl};")
            op.execute(f"ALTER TABLE {tbl} NO FORCE ROW LEVEL SECURITY;")
            op.execute(f"ALTER TABLE {tbl} DISABLE ROW LEVEL SECURITY;")
        op.drop_table(tbl)
