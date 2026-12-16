import datetime
import uuid
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base
from app.models.domain import TenantDomain
from app.models.tenant import Tenant
from app.models.website import WebsiteConfig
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
            TenantDomain.__table__,
            WebsiteConfig.__table__,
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
