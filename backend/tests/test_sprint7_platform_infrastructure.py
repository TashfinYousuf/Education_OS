# backend/tests/test_sprint7_platform_infrastructure.py
"""
Sprint 7 Backend Infrastructure Regression & Security Suite:
- Non-destructive Tenant Lifecycle (Provisioning..Restored..Offboarding..Permanent Delete)
- Separation of Website Deletion vs Tenant Deletion vs User Deletion
- Tenant & Website Data Portability Export
- Domain 12-State Lifecycle & Safe Non-Destructive Release
- SEC-1/SEC-2 Public Resolution Isolation (Archived tenants & unverified domains blocked)
- Persistent Cloudflare R2 S3v4 Client, Signed Uploads, Pillow Image Variants, Soft Delete,
  Orphan Reconciliation, and Safe Local-to-R2 Backfill Migration
- Platform Superadmin Website Registry & Observability RBAC
"""
import io
import uuid
import httpx
import pytest
from PIL import Image
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.api.deps import get_db as deps_get_db
from app.core.database import get_db as core_get_db
from app.core.security import create_access_token
from app.models.base import Base
from app.models.domain import TenantDomain
from app.models.storage import UploadedAsset
from app.models.subscription import InstitutionSubscription
from app.models.tenant import SchoolProfile, Tenant, User
from app.models.website import WebsiteConfig, WebsiteContentRevision
from app.services.domain_service import (
    DNS_CNAME_TARGET,
    compute_domain_lifecycle_state,
    register_custom_domain,
    register_platform_subdomain,
    release_tenant_domain,
    set_primary_domain,
    verify_domain_ownership,
)
from app.services.lifecycle import LifecycleService
from app.services.storage_service import R2S3Client, StorageService
from app.services.website_service import resolve_public_site_tenant


@pytest.fixture()
def sprint7_db(tmp_path):
    db_file = tmp_path / "sprint7_infra.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def _override():
        s = TestingSession()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[deps_get_db] = _override
    app.dependency_overrides[core_get_db] = _override
    db = TestingSession()
    yield db
    db.close()
    app.dependency_overrides.clear()


def _seed_tenant(db, name: str, slug: str, legacy_domain: str):
    tid = uuid.uuid4()
    admin_id = uuid.uuid4()
    super_id = uuid.uuid4()
    db.add(Tenant(id=tid, school_name=name, domain=legacy_domain, is_active=True))
    db.add(SchoolProfile(tenant_id=str(tid), school_name=name, academic_year="2026-27"))
    db.add(
        User(
            id=admin_id,
            tenant_id=tid,
            email=f"admin@{slug}.test",
            password_hash="x",
            role="admin",
            is_active=True,
        )
    )
    db.add(
        User(
            id=super_id,
            tenant_id=tid,
            email=f"super@{slug}.test",
            password_hash="x",
            role="superadmin",
            is_active=True,
        )
    )
    cfg = WebsiteConfig(
        tenant_id=str(tid),
        slug=slug,
        workflow_status="PUBLISHED",
        is_published=True,
        revision_number=1,
        brand_identity={"school_name": name, "institution_type": "college"},
        published_snapshot={"brand_identity": {"school_name": name}},
    )
    db.add(cfg)
    db.flush()
    db.add(
        WebsiteContentRevision(
            tenant_id=str(tid),
            website_config_id=cfg.id,
            revision_number=1,
            workflow_status="PUBLISHED",
            change_summary="Initial publish",
            snapshot={"brand_identity": {"school_name": name}},
        )
    )
    db.commit()
    return tid, admin_id, super_id


def _make_png_bytes(width: int = 800, height: int = 600) -> bytes:
    img = Image.new("RGB", (width, height), color=(23, 59, 103))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_tenant_lifecycle_guarantees_export_restore_and_separate_website_delete(sprint7_db):
    tid, admin_id, super_id = _seed_tenant(sprint7_db, "Cumilla Model College", "cumilla-college", "cumilla.edu.bd")
    sub_dom = register_platform_subdomain(sprint7_db, tenant_id=tid, slug="cumilla-college", actor_id=str(admin_id))
    cust_dom = register_custom_domain(sprint7_db, tenant_id=tid, raw_domain="cumillacollege.edu.bd", actor_id=str(admin_id))
    verify_domain_ownership(
        sprint7_db,
        tenant_id=tid,
        domain_id=cust_dom.id,
        dns_resolver=lambda fqdn, rt: [cust_dom.verification_token] if rt == "TXT" else [DNS_CNAME_TARGET],
        tls_checker=lambda h: ("active", None),
    )
    set_primary_domain(sprint7_db, tenant_id=tid, domain_id=cust_dom.id, actor_id=str(admin_id))
    asset = StorageService.upload_file(
        db=sprint7_db,
        tenant_id=str(tid),
        category="website_logo",
        file_name="college_crest.png",
        file_bytes=_make_png_bytes(600, 600),
        is_public=True,
    )

    # 1. Deleting an admin user NEVER deletes tenant, domain, website, or uploaded media
    res_user_del = LifecycleService.delete_user_permanent(
        sprint7_db, str(tid), admin_id, str(super_id), confirmed=True
    )
    assert res_user_del["success"] is True
    assert sprint7_db.query(Tenant).filter(Tenant.id == tid).first() is not None
    assert sprint7_db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == str(tid)).first() is not None
    assert sprint7_db.query(TenantDomain).filter(TenantDomain.tenant_id == tid).count() == 2
    assert sprint7_db.query(UploadedAsset).filter(UploadedAsset.id == asset.id).first() is not None

    # 2. Unverified legacy Tenant.domain hostname NEVER resolves public website (SEC-2)
    assert resolve_public_site_tenant(sprint7_db, hostname="cumilla.edu.bd") is None
    assert resolve_public_site_tenant(sprint7_db, hostname="cumillacollege.edu.bd") is not None

    # 3. Archiving preserves website, domains, revisions, media while blocking public website serving (SEC-1)
    arch = LifecycleService.archive_tenant(sprint7_db, str(tid), str(super_id), grace_days=90)
    assert arch["success"] is True
    assert arch["lifecycle_status"] == "ARCHIVED"
    assert resolve_public_site_tenant(sprint7_db, slug="cumilla-college") is None
    assert sprint7_db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == str(tid)).first() is not None
    assert sprint7_db.query(TenantDomain).filter(TenantDomain.tenant_id == tid).count() == 2

    # 4. Dependency inventory includes domains, website, revisions, and storage
    inv = LifecycleService.get_tenant_dependencies(sprint7_db, str(tid))
    assert inv["lifecycle_status"] == "ARCHIVED"
    assert inv["institution_type"] == "college"
    assert inv["inventory"]["domains"] == 2
    assert inv["inventory"]["uploaded_assets"] == 1
    assert inv["inventory"]["website_revisions"] >= 1

    # 5. Restoring brings back active tenant, non-anonymized users, and public resolution
    rest = LifecycleService.restore_tenant(sprint7_db, str(tid), str(super_id))
    assert rest["success"] is True
    assert rest["lifecycle_status"] == "RESTORED"
    assert resolve_public_site_tenant(sprint7_db, slug="cumilla-college") is not None

    # 6. Export website-only & full bundles
    exp_web = LifecycleService.export_tenant_bundle(sprint7_db, str(tid), str(super_id), scope="website")
    assert exp_web["found"] is True
    assert exp_web["bundle"]["website_config"]["slug"] == "cumilla-college"
    assert "admission_leads" not in exp_web["bundle"]

    exp_all = LifecycleService.export_tenant_bundle(sprint7_db, str(tid), str(super_id), scope="all")
    assert "admission_leads" in exp_all["bundle"]

    # 7. Safe domain release deactivates custom domain without deleting website or backups
    rel = release_tenant_domain(sprint7_db, tenant_id=tid, domain_id=cust_dom.id, actor_id=str(super_id))
    assert rel.status == "released"
    assert compute_domain_lifecycle_state(rel) == "released"
    refetched_sub = sprint7_db.query(TenantDomain).filter(TenantDomain.id == sub_dom.id).first()
    assert refetched_sub.is_primary is True

    # 8. Separate website deletion removes WebsiteConfig/Revisions while preserving Tenant & TenantDomains
    wdel = LifecycleService.delete_website_permanent(sprint7_db, str(tid), str(super_id), confirmed=True)
    assert wdel["success"] is True
    assert sprint7_db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == str(tid)).first() is None
    assert sprint7_db.query(Tenant).filter(Tenant.id == tid).first() is not None
    assert sprint7_db.query(TenantDomain).filter(TenantDomain.tenant_id == tid).count() == 2

    # 9. Permanent tenant deletion cleans remaining records cleanly
    tdel = LifecycleService.delete_tenant_permanent(sprint7_db, str(tid), str(super_id), confirmed=True)
    assert tdel["success"] is True
    assert sprint7_db.query(Tenant).filter(Tenant.id == tid).first() is None


def test_r2_s3v4_signed_pipeline_variants_migration_and_soft_delete(sprint7_db, monkeypatch):
    tid, admin_id, _ = _seed_tenant(sprint7_db, "Apex Tech School", "apex-tech", "apextech.bd")

    # Mock R2 S3 server using httpx.MockTransport
    r2_objects = {}

    def _mock_s3(request: httpx.Request) -> httpx.Response:
        assert "AWS4-HMAC-SHA256" in request.headers.get("Authorization", "")
        key = request.url.path.split("/test-bucket/", 1)[-1]
        if request.method == "PUT":
            r2_objects[key] = (request.content, request.headers.get("content-type", "application/octet-stream"))
            return httpx.Response(200, headers={"ETag": '"mock-etag-123"'})
        if request.method == "HEAD":
            return httpx.Response(200 if key in r2_objects else 404)
        if request.method == "GET":
            if key not in r2_objects:
                return httpx.Response(404)
            blob, ctype = r2_objects[key]
            return httpx.Response(200, content=blob, headers={"Content-Type": ctype})
        if request.method == "DELETE":
            r2_objects.pop(key, None)
            return httpx.Response(204)
        return httpx.Response(405)

    r2_client = R2S3Client(
        endpoint_url="https://mock-account.r2.cloudflarestorage.com",
        access_key_id="AKIA_MOCK_KEY",
        secret_access_key="SECRET_MOCK_KEY",
        region_name="auto",
        transport=httpx.MockTransport(_mock_s3),
    )

    # 1. Presigned PUT & GET URL generation (contains AWS4 signature, never exposes secret key)
    monkeypatch.setenv("STORAGE_ENDPOINT_URL", "https://mock-account.r2.cloudflarestorage.com")
    monkeypatch.setenv("STORAGE_ACCESS_KEY_ID", "AKIA_MOCK_KEY")
    monkeypatch.setenv("STORAGE_SECRET_ACCESS_KEY", "SECRET_MOCK_KEY")
    monkeypatch.setenv("STORAGE_BUCKET_NAME", "test-bucket")

    signed_put = StorageService.generate_signed_upload_url(
        tenant_id=str(tid),
        category="website_media",
        file_name="hero banner.png",
        mime_type="image/png",
        s3_client_override=r2_client,
    )
    assert signed_put["provider"] == "r2"
    assert "X-Amz-Signature=" in signed_put["upload_url"]
    assert "SECRET_MOCK_KEY" not in signed_put["upload_url"]

    # 2. Local upload generates Pillow thumb + webp variants, soft-deletes & restores cleanly
    raw_png = _make_png_bytes(1600, 900)
    monkeypatch.delenv("STORAGE_ENDPOINT_URL", raising=False)
    local_asset = StorageService.upload_file(
        db=sprint7_db,
        tenant_id=str(tid),
        category="website_media",
        file_name="campus.png",
        file_bytes=raw_png,
        is_public=True,
    )
    assert local_asset.storage_provider == "local"
    assert "thumb" in (local_asset.metadata_payload.get("variants") or {})
    assert "webp" in (local_asset.metadata_payload.get("variants") or {})

    thumb_bytes, _ = StorageService.download_file(sprint7_db, str(tid), local_asset.id, variant="thumb")
    assert len(thumb_bytes) > 0 and thumb_bytes[:4] == b"RIFF"

    integrity = StorageService.verify_asset_integrity(sprint7_db, str(tid), local_asset.id)
    assert integrity["ok"] is True and integrity["sha256_match"] is True

    # Soft delete blocks downloads; restore brings access back
    StorageService.soft_delete_file(sprint7_db, str(tid), local_asset.id, actor_id=str(admin_id))
    with pytest.raises(FileNotFoundError):
        StorageService.download_file(sprint7_db, str(tid), local_asset.id)
    StorageService.restore_file(sprint7_db, str(tid), local_asset.id)
    restored_bytes, _ = StorageService.download_file(sprint7_db, str(tid), local_asset.id)
    assert restored_bytes == raw_png

    # 3. Safe local-to-R2 backfill preserves exact UUID & storage_key and uploads variants
    monkeypatch.setenv("STORAGE_ENDPOINT_URL", "https://mock-account.r2.cloudflarestorage.com")
    dry_res = StorageService.migrate_local_assets_to_r2(
        sprint7_db, tenant_id=str(tid), dry_run=True, s3_client_override=r2_client
    )
    assert dry_res["ok"] is True and dry_res["migrated"] == 1
    exec_res = StorageService.migrate_local_assets_to_r2(
        sprint7_db, tenant_id=str(tid), dry_run=False, remove_local_after_verify=True, s3_client_override=r2_client
    )
    assert exec_res["ok"] is True and exec_res["migrated"] == 1
    sprint7_db.refresh(local_asset)
    assert local_asset.storage_provider == "r2"
    assert local_asset.storage_key in r2_objects

    # Verify download now pulls from R2 seamlessly even though local file was removed
    r2_bytes, _ = StorageService.download_file(
        sprint7_db, str(tid), local_asset.id, s3_client_override=r2_client
    )
    assert r2_bytes == raw_png


def test_platform_control_plane_rbac_and_observability(sprint7_db):
    tid, admin_id, super_id = _seed_tenant(sprint7_db, "Sylhet Grammar", "sylhet-grammar", "sylhet.bd")
    client = TestClient(app)

    admin_hdrs = {
        "Authorization": f"Bearer {create_access_token({'sub': str(admin_id), 'user_id': str(admin_id), 'tenant_id': str(tid), 'role': 'admin'})}",
        "X-Tenant-ID": str(tid),
    }
    super_hdrs = {
        "Authorization": f"Bearer {create_access_token({'sub': str(super_id), 'user_id': str(super_id), 'tenant_id': str(tid), 'role': 'superadmin'})}",
        "X-Tenant-ID": str(tid),
    }

    # Tenant admin CANNOT call platform-wide Superadmin controls
    assert client.get("/api/v1/tenants/website-registry", headers=admin_hdrs).status_code == 403
    assert client.get("/api/v1/tenants/observability/websites", headers=admin_hdrs).status_code == 403
    assert client.get(f"/api/v1/tenants/{tid}/export", headers=admin_hdrs).status_code == 403

    # Superadmin accesses registry, observability, and cache invalidation
    reg = client.get("/api/v1/tenants/website-registry", headers=super_hdrs)
    assert reg.status_code == 200
    assert any(row["tenant_id"] == str(tid) for row in reg.json()["institutions"])

    obs = client.get("/api/v1/tenants/observability/websites", headers=super_hdrs)
    assert obs.status_code == 200
    assert obs.json()["database"]["healthy"] is True

    inv_res = client.post(f"/api/v1/tenants/{tid}/cache/invalidate", headers=super_hdrs)
    assert inv_res.status_code == 200
    assert inv_res.json()["status"] == "invalidated"
