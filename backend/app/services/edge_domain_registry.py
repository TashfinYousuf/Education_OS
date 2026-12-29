"""
Authoritative Edge Domain Registry Sync Service.

Synchronizes verified domain-to-tenant mappings (and revocations) from the
PostgreSQL TenantDomain registry to a durable edge KV store:
- Vercel Global Config / Edge Config (`VERCEL_EDGE_CONFIG_ID` + `VERCEL_API_TOKEN`)
- Cloudflare Workers KV (`CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_KV_NAMESPACE_ID` + `CLOUDFLARE_API_TOKEN`)

Security invariants:
- Only explicitly verified, active domains are written as `status="active"`.
- Revoked or deleted domains are immediately overwritten/deleted in the edge store.
- Keys always include the full normalized hostname (`host__<normalized>`), never slug-only.
- Never raises unhandled exceptions into DB write transactions; logs structured warnings on failure.
"""

from __future__ import annotations

import json
import logging
import os
import re
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import httpx
from sqlalchemy.orm import Session

from app.core.db_utils import optional_query
from app.models.website import WebsiteConfig
from app.services.domain_service import resolve_public_hostname

logger = logging.getLogger("educationos.edge_domain_registry")

_KEY_SAFE_RE = re.compile(r"[^a-z0-9]")


def encode_edge_host_key(hostname: str) -> str:
    clean = (hostname or "").strip().lower().rstrip(".")
    if not clean:
        return ""
    return f"host__{_KEY_SAFE_RE.sub('_', clean)}"


def build_edge_domain_record(db: Session, hostname: str) -> Optional[Dict[str, Any]]:
    resolved = resolve_public_hostname(db, hostname)
    if not resolved or not resolved.found or resolved.is_platform_host:
        return None

    website_slug = None
    website_published = False
    if resolved.tenant_id:
        wcfg = optional_query(
            db,
            lambda: (
                db.query(WebsiteConfig)
                .filter(WebsiteConfig.tenant_id == str(resolved.tenant_id))
                .first()
            ),
            default=None,
            label="edge_registry.website_config",
            tenant_id=str(resolved.tenant_id),
        )
        if wcfg:
            website_slug = wcfg.slug
            website_published = bool(wcfg.is_published)

    return {
        "found": True,
        "is_platform_host": False,
        "hostname": resolved.hostname,
        "tenant_id": resolved.tenant_id,
        "domain_id": resolved.domain_id,
        "domain_type": resolved.domain_type,
        "is_primary": resolved.is_primary,
        "should_redirect": resolved.should_redirect,
        "canonical_hostname": resolved.canonical_hostname,
        "canonical_url": resolved.canonical_url,
        "ssl_status": resolved.ssl_status,
        "status": "active",
        "revocation_version": 1,
        "verified_at": datetime.now(timezone.utc).isoformat(),
        "school_name": resolved.school_name,
        "school_code": resolved.school_code,
        "tagline": resolved.tagline,
        "eiin_or_code": resolved.eiin_or_code,
        "address": resolved.address,
        "contact_phone": resolved.contact_phone,
        "contact_email": resolved.contact_email,
        "academic_year": resolved.academic_year,
        "logo_url": resolved.logo_url,
        "website_slug": website_slug,
        "website_published": website_published,
    }


def _patch_vercel_edge_config(operation: str, key: str, value: Optional[Dict[str, Any]] = None) -> bool:
    ecfg_id = os.getenv("VERCEL_EDGE_CONFIG_ID", "").strip()
    token = os.getenv("VERCEL_API_TOKEN", "").strip()
    team_id = os.getenv("VERCEL_TEAM_ID", "").strip()
    if not ecfg_id or not token or not key:
        return False

    url = f"https://api.vercel.com/v1/edge-config/{ecfg_id}/items"
    if team_id:
        url = f"{url}?teamId={team_id}"

    item: Dict[str, Any] = {"operation": operation, "key": key}
    if operation != "delete":
        item["value"] = value

    try:
        with httpx.Client(timeout=5.0) as client:
            res = client.patch(
                url,
                headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                json={"items": [item]},
            )
            if res.status_code >= 300:
                logger.warning(
                    "Vercel Edge Config sync failed key=%s op=%s status=%s",
                    key,
                    operation,
                    res.status_code,
                )
                return False
            return True
    except Exception as exc:
        logger.warning("Vercel Edge Config sync error key=%s op=%s err=%s", key, operation, type(exc).__name__)
        return False


def _sync_cloudflare_kv(operation: str, key: str, value: Optional[Dict[str, Any]] = None) -> bool:
    acct = os.getenv("CLOUDFLARE_ACCOUNT_ID", "").strip()
    ns = os.getenv("CLOUDFLARE_KV_NAMESPACE_ID", "").strip()
    token = os.getenv("CLOUDFLARE_API_TOKEN", "").strip()
    if not acct or not ns or not token or not key:
        return False

    url = f"https://api.cloudflare.com/client/v4/accounts/{acct}/storage/kv/namespaces/{ns}/values/{key}"
    headers = {"Authorization": f"Bearer {token}"}
    try:
        with httpx.Client(timeout=5.0) as client:
            if operation == "delete":
                res = client.delete(url, headers=headers)
            else:
                res = client.put(
                    url,
                    headers={**headers, "Content-Type": "application/json"},
                    content=json.dumps(value or {}),
                )
            if res.status_code >= 300:
                logger.warning(
                    "Cloudflare KV sync failed key=%s op=%s status=%s",
                    key,
                    operation,
                    res.status_code,
                )
                return False
            return True
    except Exception as exc:
        logger.warning("Cloudflare KV sync error key=%s op=%s err=%s", key, operation, type(exc).__name__)
        return False


def sync_verified_domain_to_edge(db: Session, hostname: str) -> Dict[str, bool]:
    key = encode_edge_host_key(hostname)
    if not key:
        return {"vercel": False, "cloudflare": False}
    record = build_edge_domain_record(db, hostname)
    if not record:
        return revoke_domain_in_edge(hostname)
    return {
        "vercel": _patch_vercel_edge_config("upsert", key, record),
        "cloudflare": _sync_cloudflare_kv("upsert", key, record),
    }


def revoke_domain_in_edge(hostname: str) -> Dict[str, bool]:
    key = encode_edge_host_key(hostname)
    if not key:
        return {"vercel": False, "cloudflare": False}
    return {
        "vercel": _patch_vercel_edge_config("delete", key),
        "cloudflare": _sync_cloudflare_kv("delete", key),
    }
