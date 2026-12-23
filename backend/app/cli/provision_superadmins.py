# backend/app/cli/provision_superadmins.py
"""
Idempotent Platform Superadmin Registry & Single-Use Setup Token Generator.

Ensures the platform has exactly the four intended active superadmin identities:
  1. Existing owner account (owner@educationos.internal)
  2. Existing superadmin account (superadmin@educationos.internal)
  3. admin@educationosbd.com
  4. yousufaltashfin@gmail.com

Security guarantees:
- NEVER stores or prints plaintext passwords.
- NEVER resets or overwrites an existing account's password hash.
- Never creates duplicate accounts.
- Issues short-lived (24h), single-use setup tokens stored ONLY as SHA-256 hashes in audit_logs.
- Provisions accounts under the canonical Platform Control Plane UUID (c0000000-0000-0000-0000-000000000001).
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import os
import secrets
import sys
import uuid
from typing import Any, Dict, List

backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.security import get_password_hash
from app.models.audit import AuditLog
from app.models.tenant import Tenant, User

PLATFORM_TENANT_ID = uuid.UUID("c0000000-0000-0000-0000-000000000001")

INTENDED_SUPERADMIN_EMAILS: tuple[str, ...] = (
    "owner@educationos.internal",
    "superadmin@educationos.internal",
    "admin@educationosbd.com",
    "yousufaltashfin@gmail.com",
)

SETUP_TOKEN_TTL_HOURS = 24


def hash_setup_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def ensure_platform_tenant(db: Session) -> Tenant:
    tenant = db.query(Tenant).filter(Tenant.id == PLATFORM_TENANT_ID).first()
    if not tenant:
        tenant = Tenant(
            id=PLATFORM_TENANT_ID,
            school_name="EducationOS Platform Control Plane",
            domain="platform.educationosbd.com",
            address="Platform Global",
            is_active=True,
        )
        db.add(tenant)
        db.flush()
    return tenant


def issue_setup_token(
    db: Session,
    *,
    user: User,
    actor_id: str = "cli:provision_superadmins",
    ttl_hours: int = SETUP_TOKEN_TTL_HOURS,
) -> Dict[str, Any]:
    """
    Creates a short-lived, single-use setup token for an existing or newly created superadmin.
    Stores ONLY the SHA-256 hash inside audit_logs; returns the raw token strictly once.
    """
    raw_token = f"EOS-SA-{secrets.token_urlsafe(32)}"
    token_hash = hash_setup_token(raw_token)
    now = datetime.datetime.now(datetime.timezone.utc)
    expires_at = now + datetime.timedelta(hours=ttl_hours)

    db.add(AuditLog(
        tenant_id=str(PLATFORM_TENANT_ID),
        timestamp=now,
        actor_id=actor_id,
        action_type="platform.superadmin.setup_token_issued",
        target_entity=f"user:{user.id}",
        risk_level="High",
        event_payload={
            "user_id": str(user.id),
            "email": user.email,
            "token_hash": token_hash,
            "expires_at": expires_at.isoformat(),
            "consumed": False,
        },
    ))
    db.flush()
    return {
        "user_id": str(user.id),
        "email": user.email,
        "setup_token": raw_token,
        "expires_at": expires_at.isoformat(),
    }


def reconcile_four_superadmins(
    db: Session,
    *,
    create_missing: bool = False,
    issue_tokens_for_new: bool = False,
) -> Dict[str, Any]:
    """
    Audits (and optionally provisions missing accounts for) the exact four intended superadmins.
    Never overwrites existing password hashes or duplicates accounts.
    """
    ensure_platform_tenant(db)
    existing_all = db.query(User).filter(func.lower(User.role) == "superadmin").all()
    existing_by_email = {str(u.email or "").strip().lower(): u for u in existing_all}

    statuses: List[Dict[str, Any]] = []
    issued_tokens: List[Dict[str, Any]] = []
    intended_set = {e.lower() for e in INTENDED_SUPERADMIN_EMAILS}

    for email in INTENDED_SUPERADMIN_EMAILS:
        user = existing_by_email.get(email)
        if not user:
            # Also check if user exists under another role to prevent duplicate email creation
            user_any = db.query(User).filter(func.lower(User.email) == email).first()
            if user_any:
                statuses.append({
                    "email": email,
                    "status": "EXISTS_NON_SUPERADMIN",
                    "user_id": str(user_any.id),
                    "role": user_any.role,
                    "is_active": bool(user_any.is_active),
                    "password_preserved": True,
                })
                continue

            if not create_missing:
                statuses.append({
                    "email": email,
                    "status": "MISSING",
                    "user_id": None,
                    "is_active": False,
                    "password_preserved": False,
                })
                continue

            # Create account with an unguessable random placeholder hash (cannot be guessed;
            # independent password MUST be established via the single-use setup token).
            random_unusable = secrets.token_urlsafe(48)[:60]
            username = email.split("@", 1)[0].replace(".", "_")[:40]
            user = User(
                id=uuid.uuid4(),
                tenant_id=PLATFORM_TENANT_ID,
                email=email,
                username=f"sa_{username}_{secrets.token_hex(2)}",
                password_hash=get_password_hash(random_unusable),
                role="superadmin",
                is_active=True,
            )
            db.add(user)
            db.flush()

            db.add(AuditLog(
                tenant_id=str(PLATFORM_TENANT_ID),
                timestamp=datetime.datetime.now(datetime.timezone.utc),
                actor_id="cli:provision_superadmins",
                action_type="platform.superadmin.provisioned",
                target_entity=f"user:{user.id}",
                risk_level="High",
                event_payload={"email": email, "tenant_id": str(PLATFORM_TENANT_ID)},
            ))

            if issue_tokens_for_new:
                issued_tokens.append(issue_setup_token(db, user=user))

            statuses.append({
                "email": email,
                "status": "CREATED_PENDING_PASSWORD_SETUP",
                "user_id": str(user.id),
                "is_active": True,
                "password_preserved": False,
            })
        else:
            statuses.append({
                "email": email,
                "status": "ACTIVE" if user.is_active else "INACTIVE",
                "user_id": str(user.id),
                "tenant_id": str(user.tenant_id),
                "is_active": bool(user.is_active),
                "password_preserved": True,
            })

    extra_superadmins = [
        {"user_id": str(u.id), "email": u.email, "is_active": bool(u.is_active)}
        for u in existing_all
        if str(u.email or "").strip().lower() not in intended_set
    ]

    if create_missing:
        db.commit()

    return {
        "intended_count": len(INTENDED_SUPERADMIN_EMAILS),
        "current_superadmin_count": len(existing_all) + sum(1 for s in statuses if s["status"] == "CREATED_PENDING_PASSWORD_SETUP"),
        "accounts": statuses,
        "unexpected_extra_superadmins": extra_superadmins,
        "issued_tokens": issued_tokens,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Audit or provision the four intended EducationOS superadmins.")
    parser.add_argument("--create-missing", action="store_true", help="Create missing superadmin accounts with pending setup.")
    parser.add_argument("--issue-setup-tokens", action="store_true", help="Issue single-use 24h setup tokens for newly created accounts.")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        report = reconcile_four_superadmins(
            db,
            create_missing=args.create_missing,
            issue_tokens_for_new=args.issue_setup_tokens,
        )
        print(f"Intended superadmins: {report['intended_count']}")
        for acc in report["accounts"]:
            print(f"  - {acc['email']}: {acc['status']} (password_preserved={acc['password_preserved']})")
        if report["unexpected_extra_superadmins"]:
            print("WARNING: Unexpected extra superadmins found:")
            for ex in report["unexpected_extra_superadmins"]:
                print(f"  - {ex['email']} (active={ex['is_active']})")
        if report["issued_tokens"]:
            print("SETUP TOKENS ISSUED (deliver out-of-band; shown once; never commit):")
            for tok in report["issued_tokens"]:
                print(f"  - {tok['email']}: expires_at={tok['expires_at']} token_length={len(tok['setup_token'])}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
