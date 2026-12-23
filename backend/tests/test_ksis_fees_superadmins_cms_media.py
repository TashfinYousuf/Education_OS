# backend/tests/test_ksis_fees_superadmins_cms_media.py
"""
Regression tests for Phases 2, 3, 5, and 6:
1. Kids Shine 2026-27 Decimal fee engine (Bangla/English, Play Group-KG vs Standard I-V).
2. Mutually exclusive 30% standard vs 40% online discount (never stacked!).
3. Separate Academic & Admission Program charges.
4. Tenant admin fee config update immediately reflects in next public quote (live sync).
5. Four superadmin reconciliation (preserves existing password hashes, no duplicates,
   single-use 24h setup token, replay blocked).
6. CMS Media Library full lifecycle (upload, list, usage, detail/signed URL, replace,
   delete, orphan reconcile, cross-tenant isolation) & private evidence authorization.
"""
import uuid
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.dialects.sqlite.base import SQLiteTypeCompiler
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

if not hasattr(SQLiteTypeCompiler, "visit_JSONB"):
    SQLiteTypeCompiler.visit_JSONB = lambda self, type_, **kw: "JSON"

import app.models  # noqa: F401
from app.main import app
from app.api.deps import get_current_user_claims, get_db as deps_get_db
from app.core.database import get_db as core_get_db
from app.core.security import get_password_hash, verify_password
from app.models.admission import AdmissionSession
from app.models.base import Base
from app.models.domain import TenantDomain
from app.models.tenant import Tenant, User
from app.models.website import WebsiteConfig
from app.cli.provision_superadmins import (
    PLATFORM_TENANT_ID,
    issue_setup_token,
    reconcile_four_superadmins,
)
from app.services.admission_fee_engine import (
    REFERENCE_PROSPECTUS_FEE_CONFIG_2026_27 as KSIS_PROSPECTUS_FEE_CONFIG_2026_27,
    calculate_admission_fee_quote,
)
from app.services.website_service import get_site_cache_version, reset_inquiry_rate_limits


@pytest.fixture()
def ctx():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    reset_inquiry_rate_limits()

    db = TestingSession()
    t1 = Tenant(id=uuid.uuid4(), school_name="KSIS Test", domain="ksis.test", is_active=True)
    t2 = Tenant(id=uuid.uuid4(), school_name="Other School", domain="other.test", is_active=True)
    db.add_all([t1, t2])
    db.flush()

    admin1 = User(
        id=uuid.uuid4(), tenant_id=t1.id, email="admin@ksis.test", username="adm_ksis",
        password_hash=get_password_hash("AdminPass123"), role="admin", is_active=True,
    )
    admin2 = User(
        id=uuid.uuid4(), tenant_id=t2.id, email="admin@other.test", username="adm_other",
        password_hash=get_password_hash("AdminPass123"), role="admin", is_active=True,
    )
    db.add_all([admin1, admin2])

    db.add_all([
        WebsiteConfig(
            tenant_id=str(t1.id), slug="ksis-test", is_published=True, workflow_status="PUBLISHED",
            brand_identity={"school_name": "KSIS Test"},
            admission_sections={"online_application_enabled": True, "eligible_classes": ["Play Group", "Standard I"]},
        ),
        TenantDomain(
            tenant_id=t1.id, domain="ksis.educationosbd.com", subdomain_slug="ksis-test",
            domain_type="platform_subdomain", verification_status="verified", status="verified", is_primary=True,
        ),
    ])

    sess1 = AdmissionSession(
        tenant_id=str(t1.id), academic_year="2026-27", session_name="Session 2026-27",
        admission_model="MODEL_B", status="OPEN",
        class_fees={"fee_matrix": KSIS_PROSPECTUS_FEE_CONFIG_2026_27},
    )
    db.add(sess1)
    db.commit()

    active_claims = {"tenant_id": str(t1.id), "user_id": str(admin1.id), "role": "admin", "email": admin1.email}

    def _override_db():
        s = TestingSession()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[deps_get_db] = _override_db
    app.dependency_overrides[core_get_db] = _override_db
    app.dependency_overrides[get_current_user_claims] = lambda: dict(active_claims)

    client = TestClient(app)
    try:
        yield {
            "client": client,
            "TestingSession": TestingSession,
            "t1": str(t1.id),
            "t2": str(t2.id),
            "sess1_id": str(sess1.id),
            "claims": active_claims,
        }
    finally:
        app.dependency_overrides.clear()
        db.close()
        engine.dispose()


def test_ksis_prospectus_fee_engine_exact_decimal_and_no_stacking():
    # Play Group Bangla: 2500 + 1500 + 2500 + 700 = 7200.00
    q_off = calculate_admission_fee_quote(
        fee_matrix=KSIS_PROSPECTUS_FEE_CONFIG_2026_27,
        academic_year="2026-27",
        class_name="Play Group",
        medium="Bangla",
        channel="OFFICE",
    )
    assert q_off["gross_total"] == "7200.00"
    assert q_off["discount_type"] == "STANDARD_DISCOUNT"
    assert q_off["discount_pct"] == "30.00"
    assert q_off["discount_amount"] == "2160.00"
    assert q_off["net_total"] == "5040.00"
    assert q_off["discounts_stacked"] is False

    # Play Group Bangla ONLINE: 40% replaces 30% (NEVER 70% stacked!)
    q_on = calculate_admission_fee_quote(
        fee_matrix=KSIS_PROSPECTUS_FEE_CONFIG_2026_27,
        academic_year="2026-27",
        class_name="Play Group",
        medium="Bangla",
        channel="ONLINE",
    )
    assert q_on["gross_total"] == "7200.00"
    assert q_on["discount_type"] == "ONLINE_APPLICATION_DISCOUNT"
    assert q_on["discount_pct"] == "40.00"
    assert q_on["discount_amount"] == "2880.00"
    assert q_on["net_total"] == "4320.00"
    assert q_on["discounts_stacked"] is False

    # Standard I English: 4500 + 2500 + 2500 + 1500 = 11000.00
    q_en = calculate_admission_fee_quote(
        fee_matrix=KSIS_PROSPECTUS_FEE_CONFIG_2026_27,
        academic_year="2026-27",
        class_name="Standard I",
        medium="English",
        channel="ONLINE",
    )
    assert q_en["gross_total"] == "11000.00"
    assert q_en["discount_amount"] == "4400.00"
    assert q_en["net_total"] == "6600.00"

    # Separate Academic & Admission Program charge is excluded from regular discount
    matrix_with_prog = {
        **KSIS_PROSPECTUS_FEE_CONFIG_2026_27,
        "academic_program_charges": [{"key": "model_test", "label": "Model Test Program", "amount": "1000.00"}],
    }
    q_prog = calculate_admission_fee_quote(
        fee_matrix=matrix_with_prog,
        academic_year="2026-27",
        class_name="Standard I",
        medium="Bangla",
        channel="ONLINE",
        include_academic_programs=True,
    )
    assert q_prog["gross_total"] == "7300.00"  # 2500+1500+2500+800
    assert q_prog["academic_program_total"] == "1000.00"
    assert q_prog["academic_program_charges"][0]["separate_from_admission"] is True


def test_live_admin_fee_update_propagates_to_public_quote(ctx):
    client = ctx["client"]
    headers = {"Origin": "https://ksis.educationosbd.com"}

    r1 = client.get("/api/v1/public/site/admissions/quote?class_name=Play%20Group&medium=Bangla&channel=ONLINE", headers=headers)
    assert r1.status_code == 200
    assert r1.json()["quote"]["net_total"] == "4320.00"

    v_before = get_site_cache_version(ctx["t1"])
    updated_matrix = {
        **KSIS_PROSPECTUS_FEE_CONFIG_2026_27,
        "components": {
            **KSIS_PROSPECTUS_FEE_CONFIG_2026_27["components"],
            "admission_readmission": {"label": "Admission / Readmission Fee", "Bangla": "3000.00", "English": "4500.00"},
        },
    }
    upd = client.put(f"/api/v1/admissions/sessions/{ctx['sess1_id']}/fee-config", json={"fee_matrix": updated_matrix})
    assert upd.status_code == 200, upd.text
    assert get_site_cache_version(ctx["t1"]) > v_before

    # Next public quote immediately reflects +500 gross (7700) - 40% (3080) = 4620.00
    r2 = client.get("/api/v1/public/site/admissions/quote?class_name=Play%20Group&medium=Bangla&channel=ONLINE", headers=headers)
    assert r2.status_code == 200
    assert r2.json()["quote"]["gross_total"] == "7700.00"
    assert r2.json()["quote"]["net_total"] == "4620.00"


def test_four_superadmin_registry_preserves_hashes_and_single_use_tokens(ctx):
    client = ctx["client"]
    TestingSession = ctx["TestingSession"]
    with TestingSession() as db:
        orig_hash = get_password_hash("ExistingOwnerPass1")
        db.add(User(
            id=uuid.uuid4(), tenant_id=PLATFORM_TENANT_ID,
            email="owner@educationos.internal", username="owner_sa",
            password_hash=orig_hash, role="superadmin", is_active=True,
        ))
        db.add(User(
            id=uuid.uuid4(), tenant_id=PLATFORM_TENANT_ID,
            email="superadmin@educationos.internal", username="main_sa",
            password_hash=get_password_hash("ExistingSuperPass2"), role="superadmin", is_active=True,
        ))
        db.commit()

        rep = reconcile_four_superadmins(db, create_missing=True, issue_tokens_for_new=True)
        assert rep["intended_count"] == 4
        assert rep["current_superadmin_count"] == 4
        assert len(rep["issued_tokens"]) == 2

        owner = db.query(User).filter(User.email == "owner@educationos.internal").first()
        assert owner.password_hash == orig_hash  # Existing password hash strictly preserved!

        # Re-running must NOT create duplicates
        rep2 = reconcile_four_superadmins(db, create_missing=True, issue_tokens_for_new=True)
        assert rep2["current_superadmin_count"] == 4
        assert len(rep2["issued_tokens"]) == 0

        raw_tok = rep["issued_tokens"][0]["setup_token"]
        target_email = rep["issued_tokens"][0]["email"]

    # Consume setup token via API -> succeeds once
    r_ok = client.post("/api/v1/platform/auth/setup-password", json={
        "setup_token": raw_tok,
        "new_password": "NewIndependentPass99",
    })
    assert r_ok.status_code == 200, r_ok.text
    assert r_ok.json()["email"] == target_email

    # Replay MUST fail with 400
    r_replay = client.post("/api/v1/platform/auth/setup-password", json={
        "setup_token": raw_tok,
        "new_password": "AnotherPassword999",
    })
    assert r_replay.status_code == 400

    with TestingSession() as db:
        u = db.query(User).filter(User.email == target_email).first()
        assert verify_password("NewIndependentPass99", u.password_hash) is True


def test_cms_media_lifecycle_and_cross_tenant_isolation(ctx):
    client = ctx["client"]
    claims = ctx["claims"]

    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x01" * 64
    up = client.post(
        "/api/v1/website/admin/media",
        data={"category": "website_gallery", "is_public": "true"},
        files={"file": ("campus.png", png_bytes, "image/png")},
    )
    assert up.status_code == 201, up.text
    asset_id = up.json()["id"]

    # Usage & detail
    usage = client.get("/api/v1/website/admin/media/usage")
    assert usage.status_code == 200
    assert usage.json()["total_files"] == 1
    assert usage.json()["public_files"] == 1

    det = client.get(f"/api/v1/website/admin/media/{asset_id}")
    assert det.status_code == 200
    assert det.json()["signed_url"] is not None

    # Cross-tenant access blocked (404)
    claims["tenant_id"] = ctx["t2"]
    assert client.get(f"/api/v1/website/admin/media/{asset_id}").status_code == 404
    assert client.delete(f"/api/v1/website/admin/media/{asset_id}").status_code == 404

    # Switch back to owner tenant -> replace -> delete -> reconcile orphans
    claims["tenant_id"] = ctx["t1"]
    rep = client.put(
        f"/api/v1/website/admin/media/{asset_id}/replace",
        files={"file": ("campus_v2.png", png_bytes, "image/png")},
    )
    assert rep.status_code == 200, rep.text
    new_id = rep.json()["id"]
    assert new_id != asset_id

    rec = client.post("/api/v1/website/admin/media/reconcile-orphans")
    assert rec.status_code == 200
    assert rec.json()["reconciliation_status"] == "synced"

    # Private evidence download scoped to tenant
    ev_up = client.post(
        "/api/v1/website/admin/media",
        data={"category": "admissions", "is_public": "false"},
        files={"file": ("slip.png", png_bytes, "image/png")},
    )
    assert ev_up.status_code == 201
    ev_id = ev_up.json()["id"]
    dl = client.get(f"/api/v1/admissions/evidence/{ev_id}")
    assert dl.status_code == 200
    assert dl.headers["cache-control"] == "private, no-store"

    # Delete replaced asset
    assert client.delete(f"/api/v1/website/admin/media/{new_id}").status_code == 200
    assert client.delete(f"/api/v1/website/admin/media/{ev_id}").status_code == 200
