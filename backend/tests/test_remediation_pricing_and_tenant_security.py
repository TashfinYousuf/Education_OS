import datetime
import uuid
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from fastapi.testclient import TestClient

from app.core.database import Base
from app.main import app
from app.models.admission import AdmissionApplication, AdmissionReceipt, AdmissionSession
from app.models.audit import AuditLog
from app.models.domain import TenantDomain
from app.models.notification import NotificationOutbox
from app.models.tenant import SchoolProfile, Tenant, User
from app.models.website import WebsiteConfig
from app.api.endpoints.website import get_public_db
from app.services.pricing_engine import PricingEngine, PricingQuoteRequest, IS_OWNER_APPROVED
from app.services.website_service import resolve_public_site_tenant


@pytest.fixture()
def isolated_db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(
        bind=engine,
        tables=[
            Tenant.__table__,
            SchoolProfile.__table__,
            User.__table__,
            TenantDomain.__table__,
            WebsiteConfig.__table__,
            AdmissionSession.__table__,
            AdmissionApplication.__table__,
            AdmissionReceipt.__table__,
            AuditLog.__table__,
            NotificationOutbox.__table__,
        ],
    )
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def test_pricing_engine_parity_dedupe_and_owner_approval_flag():
    assert IS_OWNER_APPROVED is False

    req = PricingQuoteRequest(
        institution_type="school",
        student_count=250,
        selected_modules=["module_ai_assistant", "module_ai_assistant", "module_advanced_finance"],
        add_ons={"sms_bundle_500": 1},
        billing_cycle="annual",
    )
    quote = PricingEngine.calculate_quote(req)
    assert quote.is_owner_approved is False
    assert quote.monthly_gross_bdt == 6675.0
    assert quote.discount_percent == 15.0
    assert quote.discount_amount_bdt == 12015.0
    assert quote.total_due_bdt == 68085.0
    assert quote.monthly_net_bdt == 5673.75

    pilot_quote = PricingEngine.calculate_quote(
        PricingQuoteRequest(
            institution_type="school",
            student_count=250,
            selected_modules=["module_advanced_finance"],
            billing_cycle="monthly",
            pilot_code="KIDSSHINE",
        )
    )
    assert pilot_quote.is_complimentary_pilot is True
    assert pilot_quote.total_due_bdt == 0.0
    assert pilot_quote.monthly_net_bdt == 0.0


def test_public_site_resolver_blocks_inactive_tenants_and_unverified_tenant_domain_column(isolated_db):
    active_tid = uuid.uuid4()
    inactive_tid = uuid.uuid4()

    isolated_db.add_all(
        [
            Tenant(
                id=active_tid,
                school_name="Alpha School",
                domain="unverified-claim.example.bd",
                is_active=True,
                deleted_at=None,
            ),
            Tenant(
                id=inactive_tid,
                school_name="Archived School",
                domain="archived.example.bd",
                is_active=False,
                deleted_at=datetime.datetime.now(datetime.timezone.utc),
            ),
            WebsiteConfig(
                tenant_id=str(active_tid),
                slug="alpha-school",
                is_published=True,
                workflow_status="PUBLISHED",
            ),
            WebsiteConfig(
                tenant_id=str(inactive_tid),
                slug="archived-school",
                is_published=True,
                workflow_status="PUBLISHED",
            ),
        ]
    )
    isolated_db.commit()

    # Active tenant resolves by slug
    found = resolve_public_site_tenant(isolated_db, slug="alpha-school")
    assert found is not None
    assert found[0] == str(active_tid)

    # Inactive/deleted tenant must NOT resolve even if WebsiteConfig.is_published=True
    assert resolve_public_site_tenant(isolated_db, slug="archived-school") is None

    # Unverified Tenant.domain column without a verified TenantDomain record must NOT resolve
    assert resolve_public_site_tenant(isolated_db, hostname="unverified-claim.example.bd") is None


def test_public_admissions_origin_resolution_honeypot_dedupe_and_pii_safe_tracking(isolated_db):
    tid = uuid.uuid4()
    session_id = uuid.uuid4()
    isolated_db.add_all(
        [
            Tenant(id=tid, school_name="Sunrise Academy", is_active=True),
            TenantDomain(
                id=uuid.uuid4(),
                tenant_id=tid,
                domain="sunrise.example.bd",
                domain_type="custom_domain",
                is_primary=True,
                verification_status="verified",
                ssl_status="active",
                status="active",
            ),
            WebsiteConfig(
                tenant_id=str(tid),
                slug="sunrise-academy",
                is_published=True,
                workflow_status="PUBLISHED",
                brand_identity={"school_name": "Sunrise Academy"},
                admission_sections={
                    "online_application_enabled": True,
                    "eligible_classes": ["Play Group", "Class 1"],
                },
            ),
            AdmissionSession(
                id=session_id,
                tenant_id=str(tid),
                session_name="2026-27 Intake",
                academic_year="2026-27",
                status="OPEN",
            ),
        ]
    )
    isolated_db.commit()

    def _override_db():
        yield isolated_db

    app.dependency_overrides[get_public_db] = _override_db
    try:
        client = TestClient(app)

        # 1. Missing Origin rejected with 400
        res_no_origin = client.get("/api/v1/public/site/admissions/options")
        assert res_no_origin.status_code == 400

        # 2. Valid Origin resolves exact tenant sessions & classes
        res_opts = client.get(
            "/api/v1/public/site/admissions/options",
            headers={"Origin": "https://sunrise.example.bd"},
        )
        assert res_opts.status_code == 200
        data_opts = res_opts.json()
        assert data_opts["application_enabled"] is True
        assert len(data_opts["sessions"]) == 1
        assert data_opts["sessions"][0]["classes"] == ["Play Group", "Class 1"]

        base_payload = {
            "session_id": str(session_id),
            "class_name": "Class 1",
            "student_name": "Arafat Rahman",
            "date_of_birth": "2019-05-12",
            "gender": "Male",
            "guardian_name": "Tariq Rahman",
            "guardian_relationship": "Father",
            "guardian_phone": "01712345678",
            "present_address": "12 Station Road, Cumilla",
            "declaration_accepted": True,
            "consent_to_contact": True,
        }

        # 3. Honeypot rejection
        res_hp = client.post(
            "/api/v1/public/site/admissions/apply",
            json={**base_payload, "website_hp": "http://spam.invalid"},
            headers={"Origin": "https://sunrise.example.bd"},
        )
        assert res_hp.status_code == 400

        # 4. Missing guardian consent rejected
        res_no_consent = client.post(
            "/api/v1/public/site/admissions/apply",
            json={**base_payload, "consent_to_contact": False},
            headers={"Origin": "https://sunrise.example.bd"},
        )
        assert res_no_consent.status_code == 422

        # 5. Valid submission creates application
        res_ok = client.post(
            "/api/v1/public/site/admissions/apply",
            json=base_payload,
            headers={"Origin": "https://sunrise.example.bd"},
        )
        assert res_ok.status_code == 201
        created = res_ok.json()
        ref = created["application_number"]
        assert ref.startswith("ADM-2026-27-")

        # 6. Duplicate submission is idempotent (no duplicate DB row)
        res_dup = client.post(
            "/api/v1/public/site/admissions/apply",
            json=base_payload,
            headers={"Origin": "https://sunrise.example.bd"},
        )
        assert res_dup.status_code == 201
        assert res_dup.json()["is_duplicate"] is True
        assert res_dup.json()["application_number"] == ref
        assert isolated_db.query(AdmissionApplication).count() == 1

        # 7. Privacy-safe tracking requires matching last 4 digits and exposes zero PII
        res_track_bad = client.get(
            f"/api/v1/public/site/admissions/track?application_number={ref}&phone_last4=9999&hostname=sunrise.example.bd"
        )
        assert res_track_bad.status_code == 404

        res_track_ok = client.get(
            f"/api/v1/public/site/admissions/track?application_number={ref}&phone_last4=5678&hostname=sunrise.example.bd"
        )
        assert res_track_ok.status_code == 200
        track_body = res_track_ok.json()
        assert track_body["status"] == "SUBMITTED"
        assert "01712345678" not in str(track_body)
        assert "12 Station Road" not in str(track_body)
    finally:
        app.dependency_overrides.pop(get_public_db, None)
