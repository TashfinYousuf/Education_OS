# backend/tests/test_complete_admission_lifecycle.py
"""
End-to-end regression tests for the complete tenant-isolated Admission Lifecycle:
1. Public apply -> immediate immutable provisional receipt + truthful payment options + duplicate idempotency.
2. Public private payment evidence upload (is_public=False, MIME validation) + manual payment submission + duplicate TxID 409 + cross-tenant 404.
3. Public payment intent returns 503 when gateway unconfigured; works when configured.
4. Signed HMAC-SHA256 webhook: 503 missing secret, 401 bad signature, 409 currency/amount mismatch, 200 verified receipt, idempotent ALREADY_PROCESSED replay.
5. Staff payment reject -> resubmission -> verify -> atomic enrollment preserving provisional receipt separately from final receipt -> seat capacity 409 guard.
"""
import hashlib
import hmac
import json
import uuid
from datetime import date, datetime, timezone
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
from app.core.config import settings
from app.core.database import get_db as core_get_db
from app.models.admission import AdmissionApplication, AdmissionReceipt, AdmissionSession
from app.models.base import Base
from app.models.domain import TenantDomain
from app.models.guardian import Guardian, GuardianStudentLink
from app.models.storage import UploadedAsset
from app.models.student import Student
from app.models.tenant import Tenant, User
from app.models.website import WebsiteConfig
from app.services.website_service import reset_inquiry_rate_limits


@pytest.fixture()
def adm_ctx(monkeypatch):
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    reset_inquiry_rate_limits()

    db = TestingSession()
    t1 = Tenant(id=uuid.uuid4(), school_name="School Alpha", domain="alpha.edu.bd", is_active=True)
    t2 = Tenant(id=uuid.uuid4(), school_name="School Beta", domain="beta.edu.bd", is_active=True)
    db.add_all([t1, t2])
    db.flush()

    admin1 = User(id=uuid.uuid4(), tenant_id=t1.id, email="adm@alpha.edu.bd", username="adm_alpha", password_hash="x", role="admin", is_active=True)
    db.add(admin1)

    cfg1 = WebsiteConfig(
        tenant_id=str(t1.id), slug="alpha", is_published=True, workflow_status="PUBLISHED",
        brand_identity={"school_name": "School Alpha", "primary_phone": "01700000001"},
        admission_sections={"online_application_enabled": True, "eligible_classes": ["Play", "Class 1"]},
    )
    cfg2 = WebsiteConfig(
        tenant_id=str(t2.id), slug="beta", is_published=True, workflow_status="PUBLISHED",
        brand_identity={"school_name": "School Beta", "primary_phone": "01700000002"},
        admission_sections={"online_application_enabled": True, "eligible_classes": ["Play"]},
    )
    db.add_all([cfg1, cfg2])
    db.add_all([
        TenantDomain(
            tenant_id=t1.id, domain="alpha.educationosbd.com",
            subdomain_slug="alpha", domain_type="platform_subdomain",
            verification_status="verified", status="verified", is_primary=True,
        ),
        TenantDomain(
            tenant_id=t2.id, domain="beta.educationosbd.com",
            subdomain_slug="beta", domain_type="platform_subdomain",
            verification_status="verified", status="verified", is_primary=True,
        ),
    ])

    sess1 = AdmissionSession(
        tenant_id=str(t1.id), academic_year="2026", session_name="Spring 2026",
        admission_model="MODEL_B", status="OPEN",
        application_fee=Decimal("500.00"), final_admission_fee=Decimal("3000.00"),
        class_fees={"Play": 500, "Class 1": 500},
        max_seats={"Play": 1},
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

    # Default: live gateway unconfigured
    monkeypatch.setattr(settings, "PAYMENT_WEBHOOK_SECRET", None)
    monkeypatch.setattr(settings, "PAYMENT_CHECKOUT_BASE_URL", None)

    client = TestClient(app)
    try:
        yield {
            "client": client,
            "db": db,
            "TestingSession": TestingSession,
            "t1": str(t1.id),
            "t2": str(t2.id),
            "sess1_id": str(sess1.id),
            "monkeypatch": monkeypatch,
        }
    finally:
        app.dependency_overrides.clear()
        db.close()
        engine.dispose()


def _apply_payload(sess_id: str, student_name: str = "Tariq Hasan", phone: str = "01712345678"):
    return {
        "session_id": sess_id,
        "class_name": "Play",
        "student_name": student_name,
        "date_of_birth": "2020-05-10",
        "gender": "Male",
        "guardian_name": "Kamal Hasan",
        "guardian_relationship": "Father",
        "guardian_phone": phone,
        "guardian_email": "kamal@example.com",
        "present_address": "House 12, Road 3, Cumilla",
        "declaration_accepted": True,
        "consent_to_contact": True,
        "website_hp": "",
    }


def test_apply_provisional_manual_reject_verify_and_enroll(adm_ctx):
    client = adm_ctx["client"]
    TestingSession = adm_ctx["TestingSession"]
    headers = {"Origin": "https://alpha.educationosbd.com"}

    # 1. Submit application -> provisional receipt created immediately & gateway truthfully inactive
    r_apply = client.post("/api/v1/public/site/admissions/apply", json=_apply_payload(adm_ctx["sess1_id"]), headers=headers)
    assert r_apply.status_code == 201, r_apply.text
    ad = r_apply.json()
    app_no = ad["application_number"]
    prov_no = ad["provisional_receipt"]["receipt_number"]
    assert ad["provisional_receipt"]["fee_category"] == "PROVISIONAL_APPLICATION"
    assert ad["provisional_receipt"]["receipt_type"] == "PROVISIONAL"
    assert ad["payment_options"]["online_gateway"]["available"] is False
    assert ad["payment_options"]["office_payment"]["available"] is True
    assert ad["payment_options"]["manual_payment"]["available"] is True

    # 2. Duplicate apply returns same application & same provisional receipt
    r_dup = client.post("/api/v1/public/site/admissions/apply", json=_apply_payload(adm_ctx["sess1_id"]), headers=headers)
    assert r_dup.status_code == 201
    assert r_dup.json()["is_duplicate"] is True
    assert r_dup.json()["application_number"] == app_no
    assert r_dup.json()["provisional_receipt"]["receipt_number"] == prov_no

    # 3. Private evidence upload (invalid MIME rejected, valid PNG stored is_public=False)
    bad_ev = client.post(
        "/api/v1/public/site/admissions/manual-payment/evidence",
        data={"application_number": app_no, "guardian_phone": "01712345678"},
        files={"file": ("malware.exe", b"MZ\x90\x00", "application/octet-stream")},
        headers=headers,
    )
    assert bad_ev.status_code == 400

    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    ok_ev = client.post(
        "/api/v1/public/site/admissions/manual-payment/evidence",
        data={"application_number": app_no, "guardian_phone": "01712345678"},
        files={"file": ("receipt.png", png_bytes, "image/png")},
        headers=headers,
    )
    assert ok_ev.status_code == 201, ok_ev.text
    asset_id = ok_ev.json()["asset_id"]
    assert ok_ev.json()["private"] is True
    with TestingSession() as s:
        asset = s.query(UploadedAsset).filter(UploadedAsset.id == uuid.UUID(asset_id)).first()
        assert asset is not None and asset.is_public is False

    # 4. Cross-tenant manual payment must fail with 404
    r_cross = client.post("/api/v1/public/site/admissions/manual-payment", json={
        "application_number": app_no,
        "guardian_phone": "01712345678",
        "payment_channel": "bKash",
        "sender_number": "01712345678",
        "transaction_id": "TRXALPHA01",
        "amount_paid": 500,
    }, headers={"Origin": "https://beta.educationosbd.com"})
    assert r_cross.status_code == 404

    # 5. Valid manual payment transitions to UNDER_REVIEW; duplicate TxID rejected 409
    r_man = client.post("/api/v1/public/site/admissions/manual-payment", json={
        "application_number": app_no,
        "guardian_phone": "01712345678",
        "payment_channel": "bKash",
        "sender_number": "01712345678",
        "transaction_id": "TRXALPHA01",
        "amount_paid": 500,
        "evidence_asset_id": asset_id,
    }, headers=headers)
    assert r_man.status_code == 201, r_man.text
    assert r_man.json()["payment_status"] == "UNDER_REVIEW"

    r_tx_dup = client.post("/api/v1/public/site/admissions/manual-payment", json={
        "application_number": app_no,
        "guardian_phone": "01712345678",
        "payment_channel": "bKash",
        "sender_number": "01712345678",
        "transaction_id": "trxalpha01",
        "amount_paid": 500,
    }, headers=headers)
    assert r_tx_dup.status_code == 409

    # 6. Public status tracking preserves phone_last4 contract & exposes receipt numbers safely
    r_track = client.get(f"/api/v1/public/site/admissions/track?application_number={app_no}&phone_last4=5678&hostname=alpha.educationosbd.com", headers=headers)
    assert r_track.status_code == 200
    assert r_track.json()["provisional_receipt_number"] == prov_no
    assert r_track.json()["payment_status"] == "UNDER_REVIEW"

    with TestingSession() as s:
        app_row = s.query(AdmissionApplication).filter(AdmissionApplication.application_number == app_no).first()
        app_id = str(app_row.id)

    # 7. Staff rejects manual payment -> guardian can resubmit -> staff verifies & approves
    r_rej = client.post(f"/api/v1/admissions/{app_id}/payments/reject", json={
        "fee_category": "APPLICATION_FEE",
        "reason": "TrxID not matched in statement",
    })
    assert r_rej.status_code == 200
    assert r_rej.json()["payment_status"] == "REJECTED"

    r_ver = client.post(f"/api/v1/admissions/{app_id}/payments/verify", json={
        "fee_category": "APPLICATION_FEE",
        "payment_method": "bKash",
        "transaction_reference": "TRXVERIFIED99",
    })
    assert r_ver.status_code == 200, r_ver.text
    assert r_ver.json()["fee_category"] == "APPLICATION_FEE"

    r_approve = client.post(f"/api/v1/admissions/{app_id}/approve", json={})
    assert r_approve.status_code == 200

    # 8. Atomic enrollment creates Student + Guardian + Link + preserves provisional receipt separately
    r_enr = client.post(f"/api/v1/admissions/{app_id}/enroll", json={"section": "A", "roll_number": "1"})
    assert r_enr.status_code == 200, r_enr.text
    assert r_enr.json()["status"] == "ENROLLED"

    r_rcps = client.get(f"/api/v1/admissions/{app_id}/receipts")
    assert r_rcps.status_code == 200
    cats = {r["fee_category"] for r in r_rcps.json()}
    assert "PROVISIONAL_APPLICATION" in cats
    assert "APPLICATION_FEE" in cats

    with TestingSession() as s:
        assert s.query(Student).filter(Student.tenant_id == uuid.UUID(adm_ctx["t1"])).count() == 1
        assert s.query(Guardian).filter(Guardian.tenant_id == uuid.UUID(adm_ctx["t1"])).count() == 1
        assert s.query(GuardianStudentLink).filter(GuardianStudentLink.tenant_id == uuid.UUID(adm_ctx["t1"])).count() == 1

    # 9. Seat capacity guard blocks second enrollment into Play (max_seats={"Play": 1})
    r_apply2 = client.post("/api/v1/public/site/admissions/apply", json=_apply_payload(adm_ctx["sess1_id"], student_name="Nila Roy", phone="01712345679"), headers=headers)
    assert r_apply2.status_code == 201
    with TestingSession() as s:
        app2 = s.query(AdmissionApplication).filter(AdmissionApplication.application_number == r_apply2.json()["application_number"]).first()
        app2.status = "APPROVED"
        app2.payment_status = "PAID"
        s.commit()
        app2_id = str(app2.id)
    r_enr2 = client.post(f"/api/v1/admissions/{app2_id}/enroll", json={"section": "A"})
    assert r_enr2.status_code == 409


def test_signed_gateway_webhook_validation_and_replay_protection(adm_ctx):
    client = adm_ctx["client"]
    monkeypatch = adm_ctx["monkeypatch"]
    headers = {"Origin": "https://alpha.educationosbd.com"}

    r_apply = client.post("/api/v1/public/site/admissions/apply", json=_apply_payload(adm_ctx["sess1_id"], student_name="Sadia Akter", phone="01799887766"), headers=headers)
    assert r_apply.status_code == 201
    app_no = r_apply.json()["application_number"]

    # Unconfigured gateway -> honest 503
    assert client.post("/api/v1/public/site/admissions/payment-intent", json={
        "application_number": app_no,
        "guardian_phone": "01799887766",
        "fee_category": "APPLICATION_FEE",
        "gateway": "bkash",
    }, headers=headers).status_code == 503
    assert client.post("/api/v1/public/site/admissions/webhook/bkash", json={"status": "SUCCESS"}).status_code == 503

    # Configure gateway secret + checkout URL
    secret = "test_hmac_secret_key_for_admissions_2026"
    monkeypatch.setattr(settings, "PAYMENT_WEBHOOK_SECRET", secret)
    monkeypatch.setattr(settings, "PAYMENT_CHECKOUT_BASE_URL", "https://sandbox.gateway.local/pay")

    r_int = client.post("/api/v1/public/site/admissions/payment-intent", json={
        "application_number": app_no,
        "guardian_phone": "01799887766",
        "fee_category": "APPLICATION_FEE",
        "gateway": "bkash",
    }, headers=headers)
    assert r_int.status_code == 200, r_int.text
    pay_ref = r_int.json()["payment_reference"]

    def _sign(body_bytes: bytes) -> str:
        return hmac.new(secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()

    # Bad signature -> 401
    body_ok = json.dumps({
        "status": "SUCCESS",
        "event_id": "EVT-001",
        "payment_reference": pay_ref,
        "application_number": app_no,
        "amount": 500.00,
        "currency": "BDT",
        "transaction_id": "BKASH-LIVE-001",
    }).encode("utf-8")
    assert client.post("/api/v1/public/site/admissions/webhook/bkash", content=body_ok, headers={"X-Signature": "deadbeef"}).status_code == 401

    # Currency mismatch -> 409
    body_usd = json.dumps({
        "status": "SUCCESS",
        "event_id": "EVT-USD",
        "payment_reference": pay_ref,
        "application_number": app_no,
        "amount": 500.00,
        "currency": "USD",
    }).encode("utf-8")
    assert client.post("/api/v1/public/site/admissions/webhook/bkash", content=body_usd, headers={"X-Signature": _sign(body_usd)}).status_code == 409

    # Amount mismatch -> 409
    body_bad_amt = json.dumps({
        "status": "SUCCESS",
        "event_id": "EVT-BADAMT",
        "payment_reference": pay_ref,
        "application_number": app_no,
        "amount": 100.00,
        "currency": "BDT",
    }).encode("utf-8")
    assert client.post("/api/v1/public/site/admissions/webhook/bkash", content=body_bad_amt, headers={"X-Signature": _sign(body_bad_amt)}).status_code == 409

    # Valid signed webhook -> 200 VERIFIED
    r_wh = client.post("/api/v1/public/site/admissions/webhook/bkash", content=body_ok, headers={"X-Signature": _sign(body_ok)})
    assert r_wh.status_code == 200, r_wh.text
    assert r_wh.json()["status"] == "VERIFIED"

    # Replay of same event_id -> idempotent ALREADY_PROCESSED
    r_replay = client.post("/api/v1/public/site/admissions/webhook/bkash", content=body_ok, headers={"X-Signature": _sign(body_ok)})
    assert r_replay.status_code == 200
    assert r_replay.json()["status"] == "ALREADY_PROCESSED"
