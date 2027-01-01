# backend/tests/test_academics_and_health_performance.py
"""
Regression tests for P0 Production Performance Recovery:
1. GET /api/v1/public/site/academics must NEVER raise TypeError/HTTP 500
   (previously passed invalid `degraded=` kwarg to `optional_query`, which expects `failures=`).
   Tests valid academics, empty academics, cross-tenant isolation, and DB savepoint degradation.
2. Infrastructure health probes (/livez, /readyz, /healthz) remain bounded and resilient.
3. Database connection pool defaults and env overrides behave safely.
"""
import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.api.deps import get_db as deps_get_db
from app.api.endpoints import website as website_ep
from app.core import database as db_mod
from app.core.database import get_db as core_get_db
from app.models.academic import ClassRoutine, GradeLevel, Subject
from app.models.base import Base
from app.models.tenant import SchoolProfile, Tenant
from app.models.website import WebsiteConfig


@pytest.fixture()
def academics_env(tmp_path):
    db_file = tmp_path / "academics_perf_test.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def _override_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[deps_get_db] = _override_db
    app.dependency_overrides[core_get_db] = _override_db
    app.dependency_overrides[website_ep.get_public_db] = _override_db

    db = TestingSession()
    t_a_id = uuid.uuid4()
    t_b_id = uuid.uuid4()

    db.add_all([
        Tenant(id=t_a_id, school_name="Alpha School", domain="alpha.test", is_active=True),
        Tenant(id=t_b_id, school_name="Beta School", domain="beta.test", is_active=True),
        SchoolProfile(tenant_id=str(t_a_id), school_name="Alpha School", academic_year="2026-27"),
        SchoolProfile(tenant_id=str(t_b_id), school_name="Beta School", academic_year="2026-27"),
        WebsiteConfig(
            tenant_id=str(t_a_id),
            slug="alpha-school",
            is_published=True,
            published_snapshot={"academics_sections": {"overview": "Alpha curriculum"}},
        ),
        WebsiteConfig(
            tenant_id=str(t_b_id),
            slug="beta-school",
            is_published=True,
            published_snapshot={"academics_sections": {"overview": "Beta curriculum"}},
        ),
    ])
    db.flush()

    grade_a = GradeLevel(
        tenant_id=t_a_id,
        name="Class 1",
        description="Primary entry",
        academic_year="2026-27",
    )
    db.add(grade_a)
    db.flush()

    db.add(Subject(tenant_id=t_a_id, grade_id=grade_a.id, name="Mathematics", subject_code="MATH-101"))
    db.add(
        ClassRoutine(
            tenant_id=str(t_a_id),
            class_name="Class 1",
            section="A",
            shift="Morning",
            day_of_week="Sunday",
            period_number="1",
            start_time="08:30",
            end_time="09:15",
            subject="Mathematics",
            teacher_name="Ms. Rahman",
            room_number="101",
        )
    )
    db.commit()
    db.close()

    client = TestClient(app)
    yield {"client": client, "session_factory": TestingSession, "tenant_a": t_a_id, "tenant_b": t_b_id}

    app.dependency_overrides.clear()
    engine.dispose()


def test_public_academics_returns_200_with_valid_data_and_tenant_isolation(academics_env):
    client = academics_env["client"]

    # Tenant A has grades, subjects, and routines
    res_a = client.get("/api/v1/public/site/academics?slug=alpha-school")
    assert res_a.status_code == 200, res_a.text
    body_a = res_a.json()
    assert body_a["slug"] == "alpha-school"
    assert body_a["degraded"] == []
    assert len(body_a["grade_levels"]) == 1
    assert body_a["grade_levels"][0]["name"] == "Class 1"
    assert len(body_a["grade_levels"][0]["subjects"]) == 1
    assert body_a["grade_levels"][0]["subjects"][0]["name"] == "Mathematics"
    assert len(body_a["routines"]) == 1

    # Tenant B has empty academics -> returns clean 200 with empty lists, zero Tenant A leakage
    res_b = client.get("/api/v1/public/site/academics?slug=beta-school")
    assert res_b.status_code == 200, res_b.text
    body_b = res_b.json()
    assert body_b["slug"] == "beta-school"
    assert body_b["grade_levels"] == []
    assert body_b["routines"] == []
    assert body_b["degraded"] == []


def test_public_academics_degrades_gracefully_on_optional_query_failure(academics_env, monkeypatch):
    """If one optional read-only query fails inside its savepoint, endpoint returns HTTP 200 with degraded label."""
    client = academics_env["client"]
    real_optional = website_ep.optional_query

    def _failing_routines(db, fn, default, label, failures=None, tenant_id=None):
        if label == "public_site.academics.routines":
            def _boom():
                raise OperationalError("SELECT 1", {}, Exception("simulated timeout"))
            return real_optional(db, _boom, default=default, label=label, failures=failures, tenant_id=tenant_id)
        return real_optional(db, fn, default=default, label=label, failures=failures, tenant_id=tenant_id)

    monkeypatch.setattr(website_ep, "optional_query", _failing_routines)

    res = client.get("/api/v1/public/site/academics?slug=alpha-school")
    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body["grade_levels"]) == 1
    assert body["routines"] == []
    assert "public_site.academics.routines" in body["degraded"]


def test_livez_readyz_and_healthz_probes_are_bounded_and_distinct(monkeypatch):
    client = TestClient(app)

    live = client.get("/livez")
    assert live.status_code == 200
    assert live.json()["status"] == "alive"

    # Simulate DB engine connection failure to ensure /healthz returns 200 degraded quickly
    # while /readyz strictly returns HTTP 503 not_ready.
    from app import main as main_mod

    class _BrokenEngine:
        def connect(self):
            raise OperationalError("connect", {}, Exception("pool exhausted"))

    monkeypatch.setattr(main_mod, "engine", _BrokenEngine())

    hz = client.get("/healthz")
    assert hz.status_code == 200
    hz_body = hz.json()
    assert hz_body["status"] == "online"
    assert hz_body["database"] == "unhealthy"
    assert isinstance(hz_body["latency_ms"], (int, float))

    rz = client.get("/readyz")
    assert rz.status_code == 503
    assert rz.json()["status"] == "not_ready"


def test_db_pool_env_helper_bounds(monkeypatch):
    monkeypatch.delenv("DB_POOL_SIZE", raising=False)
    assert db_mod._int_env("DB_POOL_SIZE", 5) == 5
    monkeypatch.setenv("DB_POOL_SIZE", "8")
    assert db_mod._int_env("DB_POOL_SIZE", 5) == 8
    monkeypatch.setenv("DB_POOL_SIZE", "not-a-number")
    assert db_mod._int_env("DB_POOL_SIZE", 5) == 5
    monkeypatch.setenv("DB_POOL_SIZE", "0")
    assert db_mod._int_env("DB_POOL_SIZE", 5, minimum=1) == 1
