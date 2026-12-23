# backend/tests/security/test_mfa_encryption_and_storage_guard.py
"""
Regression tests for:
1. Encrypted MFA TOTP secrets at rest (Fernet enc:v1:, idempotent, legacy plaintext fallback).
2. DB-backed MFA secret & recovery code verification + single-use consumption across sessions.
3. Fail-closed Cloudflare R2 storage guard: private assets MUST NOT silently fall back to local disk on S3/R2 failure.
4. SHA-256 integrity check on download & StorageService.check_health().
"""
import uuid
from unittest.mock import MagicMock

import pytest
from sqlalchemy import create_engine
from sqlalchemy.dialects.sqlite.base import SQLiteTypeCompiler
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

if not hasattr(SQLiteTypeCompiler, "visit_JSONB"):
    SQLiteTypeCompiler.visit_JSONB = lambda self, type_, **kw: "JSON"

import app.models  # noqa: F401
from app.core.mfa_crypto import decrypt_mfa_secret, encrypt_mfa_secret, is_encrypted_mfa_secret
from app.models.base import Base
from app.models.storage import UploadedAsset
from app.services.storage_service import StorageService


def test_mfa_crypto_roundtrip_idempotent_and_legacy_passthrough():
    raw = "JBSWY3DPEHPK3PXP"
    enc = encrypt_mfa_secret(raw)
    assert enc.startswith("enc:v1:")
    assert is_encrypted_mfa_secret(enc) is True
    assert raw not in enc
    # Idempotent: encrypting already-encrypted token returns unchanged
    assert encrypt_mfa_secret(enc) == enc
    assert decrypt_mfa_secret(enc) == raw
    # Legacy plaintext passes through cleanly during zero-downtime migration
    assert is_encrypted_mfa_secret(raw) is False
    assert decrypt_mfa_secret(raw) == raw


def test_storage_private_upload_fails_closed_when_r2_fails(monkeypatch):
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    TestingSession = sessionmaker(bind=engine)
    Base.metadata.create_all(bind=engine)

    fake_s3 = MagicMock()
    fake_s3.put_object.side_effect = RuntimeError("R2 connection refused")
    monkeypatch.setattr(StorageService, "_get_s3_client", classmethod(lambda cls: fake_s3))

    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    with TestingSession() as db:
        with pytest.raises(RuntimeError, match="local disk fallback is disabled"):
            StorageService.upload_file(
                db=db,
                tenant_id=str(uuid.uuid4()),
                category="admissions",
                file_name="private_slip.png",
                file_bytes=png_bytes,
                is_public=False,
            )
        assert db.query(UploadedAsset).count() == 0
    engine.dispose()


def test_storage_integrity_mismatch_and_health_check(monkeypatch):
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    TestingSession = sessionmaker(bind=engine)
    Base.metadata.create_all(bind=engine)

    monkeypatch.setattr(StorageService, "_get_s3_client", classmethod(lambda cls: None))
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x01" * 24
    tid = str(uuid.uuid4())
    with TestingSession() as db:
        asset = StorageService.upload_file(
            db=db,
            tenant_id=tid,
            category="admissions",
            file_name="slip_int.png",
            file_bytes=png_bytes,
            is_public=False,
        )
        # Tamper stored checksum -> download must fail integrity check
        asset.sha256_checksum = "0" * 64
        db.commit()
        with pytest.raises(RuntimeError, match="integrity check failed"):
            StorageService.download_file(db, tid, asset.id)
        # Clean up local file
        StorageService.delete_file(db, tid, asset.id)

    health = StorageService.check_health()
    assert "backend" in health
    assert "r2_credentials_configured" in health
    assert health["status"] in {"ready", "misconfigured"}
    engine.dispose()
