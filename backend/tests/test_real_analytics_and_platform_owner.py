# backend/tests/test_real_analytics_and_platform_owner.py
"""
Regression tests for:
1. Source-backed tenant analytics (no hardcoded 486/32/94.2, strict tenant isolation, empty state, predictive disabled).
2. Superadmin-only platform analytics & Platform Owner Control Center RBAC (403 for non-superadmin).
3. Owner-controlled support profile & public support endpoint (zero internal/secret leakage).
4. Public feedback intake + important-only alert filter (ordinary feedback does NOT alert; CRITICAL/SECURITY does).
5. Tenant service-status and CSV/JSON export operational actions.
"""
import uuid
from datetime import datetime, timezone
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
from app.models.admission import AdmissionApplication
from app.models.attendance import AttendanceEvent
from app.models.base import Base
from app.models.billing import BillingInvoice
from app.models.finance import Invoice
from app.models.notification import NotificationOutbox
from app.models.student import Student
from app.models.tenant import Tenant, User
from app.models.users import Teacher
from app.services.website_service import reset_inquiry_rate_limits


@pytest.fixture()
def test_ctx():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    reset_inquiry_rate_limits()

    db = TestingSession()
    t1 = Tenant(id=uuid.uuid4(), school_name="Alpha School", domain="alpha.test", is_active=True)
    t2 = Tenant(id=uuid.uuid4(), school_name="Beta School", domain="beta.test", is_active=True)
    db.add_all([t1, t2])
    db.flush()

    u1_admin = User(id=uuid.uuid4(), tenant_id=t1.id, email="admin@alpha.test", username="alpha_adm", password_hash="x", role="admin", is_active=True)
    u1_teacher = User(id=uuid.uuid4(), tenant_id=t1.id, email="t@alpha.test", username="alpha_t", password_hash="x", role="teacher", is_active=True)
    u_super = User(id=uuid.uuid4(), tenant_id=t1.id, email="owner@educationosbd.com", username="super_owner", password_hash="x", role="superadmin", is_active=True)
    db.add_all([u1_admin, u1_teacher, u_super])
    db.flush()

    # Populate Tenant 1 with real records (2 active students, 1 inactive, 1 teacher, 2 attendance events, 1 invoice)
    s1 = Student(id=uuid.uuid4(), tenant_id=t1.id, first_name="Amina", last_name="Khan", admission_number="A-001", class_name="Class 1", status="Active")
    s2 = Student(id=uuid.uuid4(), tenant_id=t1.id, first_name="Rafiq", last_name="Islam", admission_number="A-002", class_name="Class 1", status="Active")
    s3 = Student(id=uuid.uuid4(), tenant_id=t1.id, first_name="Old", last_name="Student", admission_number="A-003", class_name="Class 1", status="Inactive")
    db.add_all([s1, s2, s3])
    db.flush()

    tch1 = Teacher(id=uuid.uuid4(), tenant_id=t1.id, user_id=u1_teacher.id, first_name="Karim", last_name="Mia")
    db.add(tch1)
    now = datetime.now(timezone.utc)
    db.add_all([
        AttendanceEvent(id=uuid.uuid4(), tenant_id=str(t1.id), student_id=s1.id, date=now.date(), status="Present", check_in_time=now),
        AttendanceEvent(id=uuid.uuid4(), tenant_id=str(t1.id), student_id=s2.id, date=now.date(), status="Absent", check_in_time=now),
    ])
    db.add(Invoice(
        id=uuid.uuid4(), tenant_id=str(t1.id), student_id=str(s1.id),
        invoice_number="INV-A-1", billing_month="2026-12",
        total_amount=Decimal("2000.00"), paid_amount=Decimal("1200.00"), status="PARTIALLY_PAID",
    ))
    db.add(AdmissionApplication(
        id=uuid.uuid4(), tenant_id=str(t1.id), application_number="ADM-2026-0001",
        status="SUBMITTED", class_name="Class 1", first_name="Nadia", last_name="Haque",
        guardian_name="Salma", guardian_phone="01711112222", payment_status="UNDER_REVIEW",
    ))
    db.add(BillingInvoice(
        id=uuid.uuid4(), tenant_id=str(t1.id), invoice_number="SAAS-2026-0001",
        amount=Decimal("2500.00"), currency="BDT", status="PAID", billing_cycle="monthly",
        period_start=now, period_end=now, due_date=now, paid_at=now,
    ))
    db.commit()

    active_claims = {"tenant_id": str(t1.id), "user_id": str(u1_admin.id), "role": "admin", "email": "admin@alpha.test"}

    def _override_db():
        s = TestingSession()
        try:
            yield s
        finally:
            s.close()

    def _override_claims():
        return dict(active_claims)

    app.dependency_overrides[deps_get_db] = _override_db
    app.dependency_overrides[core_get_db] = _override_db
    app.dependency_overrides[get_current_user_claims] = _override_claims

    client = TestClient(app)
    try:
        yield {
            "client": client,
            "db": db,
            "TestingSession": TestingSession,
            "t1": str(t1.id),
            "t2": str(t2.id),
            "claims": active_claims,
            "super_user_id": str(u_super.id),
        }
    finally:
        app.dependency_overrides.clear()
        db.close()
        engine.dispose()


def test_tenant_analytics_source_backed_and_isolated(test_ctx):
    client = test_ctx["client"]
    claims = test_ctx["claims"]

    # Tenant 1 has real populated data (2 active students, 1 teacher, 1/2 = 50% attendance)
    res1 = client.get("/api/v1/analytics/overview")
    assert res1.status_code == 200
    d1 = res1.json()
    assert d1["total_students"] == 2
    assert d1["total_teachers"] == 1
    assert d1["attendance_rate"] == 50.0
    assert d1["predictive_enabled"] is False
    assert d1["empty_state"] is False
    assert d1["total_students"] != 486
    assert d1["finance_summary"]["total_billed"] == 2000.0
    assert d1["finance_summary"]["total_collected"] == 1200.0
    assert d1["finance_summary"]["outstanding_balance"] == 800.0
    assert d1["admissions_summary"]["payment_under_review"] == 1
    assert d1["metadata"]["tenant_id"] == test_ctx["t1"]
    assert "students" in d1["metadata"]["source_tables"]

    # Tenant 2 is empty -> honest zeros and empty_state=True
    claims["tenant_id"] = test_ctx["t2"]
    res2 = client.get("/api/v1/analytics/overview")
    assert res2.status_code == 200
    d2 = res2.json()
    assert d2["total_students"] == 0
    assert d2["total_teachers"] == 0
    assert d2["attendance_rate"] == 0.0
    assert d2["empty_state"] is True
    assert d2["finance_summary"]["empty_state"] is True


def test_platform_owner_rbac_enforced(test_ctx):
    client = test_ctx["client"]
    claims = test_ctx["claims"]

    for denied_role in ["admin", "teacher", "student", "guardian"]:
        claims["role"] = denied_role
        assert client.get("/api/v1/analytics/platform/overview").status_code == 403
        assert client.get("/api/v1/platform/owner/overview").status_code == 403
        assert client.get("/api/v1/platform/owner/admissions").status_code == 403
        assert client.get("/api/v1/platform/owner/support-config").status_code == 403
        assert client.get("/api/v1/platform/owner/feedback").status_code == 403

    claims["role"] = "superadmin"
    claims["user_id"] = test_ctx["super_user_id"]
    p_res = client.get("/api/v1/analytics/platform/overview")
    assert p_res.status_code == 200
    pd = p_res.json()
    assert pd["total_tenants"] == 2
    assert pd["total_active_students"] == 2
    assert pd["total_teachers"] == 1
    assert pd["verified_billing_revenue_bdt"] == 2500.0
    assert pd["verified_invoice_count"] == 1

    adm_res = client.get("/api/v1/platform/owner/admissions")
    assert adm_res.status_code == 200
    assert adm_res.json()["pii_exposed"] is False
    assert len(adm_res.json()["items"]) == 2


def test_support_profile_and_important_only_alerts(test_ctx):
    client = test_ctx["client"]
    claims = test_ctx["claims"]
    TestingSession = test_ctx["TestingSession"]

    # Public support profile exposes default identity without alert secrets
    pub_res = client.get("/api/v1/platform/public/support-profile")
    assert pub_res.status_code == 200
    pub = pub_res.json()
    assert pub["support_email"] == "admin@educationosbd.com"
    assert pub["support_phone"] == "+8801705587837"
    assert "alert_email" not in pub

    # Ordinary feedback must NOT enqueue critical owner alert
    f_low = client.post("/api/v1/platform/public/feedback", json={
        "category": "FEEDBACK",
        "severity": "LOW",
        "subject": "Nice dashboard layout",
        "message": "The admissions view is clear and easy to follow.",
        "reporter_name": "Teacher One",
        "reporter_contact": "teacher@alpha.test",
    })
    assert f_low.status_code == 201
    assert f_low.json()["alert_dispatched"] is False

    # Critical security complaint MUST enqueue owner alert to admin@educationosbd.com
    f_crit = client.post("/api/v1/platform/public/feedback", json={
        "category": "SECURITY",
        "severity": "CRITICAL",
        "subject": "Suspected unauthorized login attempt",
        "message": "Multiple failed attempts observed on admin portal.",
        "reporter_name": "School Admin",
        "reporter_contact": "admin@alpha.test",
    })
    assert f_crit.status_code == 201
    assert f_crit.json()["alert_dispatched"] is True

    with TestingSession() as s:
        alerts = s.query(NotificationOutbox).all()
        assert len(alerts) == 1
        assert alerts[0].recipient == "admin@educationosbd.com"
        assert "CRITICAL" in (alerts[0].subject or "")

    # Superadmin updates support config and triages feedback
    claims["role"] = "superadmin"
    upd = client.put("/api/v1/platform/owner/support-config", json={
        "support_email": "admin@educationosbd.com",
        "support_phone": "+8801705587837",
        "office_address": "Verified HQ Address",
        "support_hours": "Sun-Thu 9am-5pm BST",
        "important_alerts_only": True,
    })
    assert upd.status_code == 200
    assert client.get("/api/v1/platform/public/support-profile").json()["office_address"] == "Verified HQ Address"

    ticket_id = f_crit.json()["ticket_id"]
    tri = client.patch(f"/api/v1/platform/owner/feedback/{ticket_id}", json={
        "status": "IN_REVIEW",
        "resolution_notes": "Investigating source IP logs.",
    })
    assert tri.status_code == 200
    assert tri.json()["status"] == "IN_REVIEW"

    # Operational tenant service status & CSV export
    svc = client.get(f"/api/v1/platform/owner/tenants/{test_ctx['t1']}/service-status")
    assert svc.status_code == 200
    assert svc.json()["active_students"] == 2

    exp_csv = client.post(f"/api/v1/platform/owner/tenants/{test_ctx['t1']}/actions", json={"action": "export_summary_csv"})
    assert exp_csv.status_code == 200
    assert "text/csv" in exp_csv.headers["content-type"]
    assert "Alpha School" in exp_csv.text
