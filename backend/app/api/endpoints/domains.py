# backend/app/api/endpoints/domains.py
from __future__ import annotations

import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.deps import get_current_tenant_id, get_db, require_roles
from app.core.database import get_db as get_public_db
from app.core.db_utils import optional_query
from app.models.domain import TenantDomain
from app.models.website import WebsiteConfig
from app.services.domain_service import (
    DNS_CNAME_TARGET,
    PLATFORM_BASE_DOMAIN,
    build_dns_instructions,
    check_domain_ssl_status,
    compute_domain_lifecycle_state,
    delete_tenant_domain,
    inspect_live_tls_certificate,
    register_custom_domain,
    register_platform_subdomain,
    release_tenant_domain,
    resolve_public_hostname,
    set_primary_domain,
    verify_domain_ownership,
)

router = APIRouter()


class SubdomainPayload(BaseModel):
    slug: str = Field(..., min_length=3, max_length=48)
    set_primary: bool = False
    tenant_id: Optional[str] = None


class CustomDomainPayload(BaseModel):
    domain: str = Field(..., min_length=3, max_length=253)
    verification_method: str = Field(default="DNS_TXT", pattern="^(DNS_TXT|CNAME)$")
    include_www: bool = False
    tenant_id: Optional[str] = None


def _resolve_target_tenant(
    claims: dict,
    jwt_tenant_id: str,
    explicit_tenant_id: Optional[str],
    db: Session,
) -> str:
    role = str(claims.get("role") or "").lower()
    if explicit_tenant_id and explicit_tenant_id.strip():
        if role != "superadmin" and explicit_tenant_id.strip() != str(jwt_tenant_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-tenant domain management requires superadmin privileges.",
            )
        target = explicit_tenant_id.strip()
        try:
            uuid.UUID(target)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid tenant_id UUID.")
        if role == "superadmin" and db.bind and db.bind.dialect.name == "postgresql":
            db.execute(text("SELECT set_config('app.current_tenant_id', :tid, true)"), {"tid": target})
        return target
    return str(jwt_tenant_id)


def _serialize_domain(row: TenantDomain, include_challenge: bool = True) -> Dict[str, Any]:
    return {
        "id": str(row.id),
        "tenant_id": str(row.tenant_id),
        "domain": row.domain,
        "subdomain_slug": row.subdomain_slug,
        "domain_type": row.domain_type,
        "is_primary": bool(row.is_primary),
        "service_model": "managed" if row.domain_type == "platform_subdomain" else "byod",
        "lifecycle_state": compute_domain_lifecycle_state(row),
        "verification_method": row.verification_method,
        "verification_status": row.verification_status,
        "verification_expires_at": (
            row.verification_expires_at.isoformat() if row.verification_expires_at else None
        ),
        "verified_at": row.verified_at.isoformat() if row.verified_at else None,
        "ssl_status": row.ssl_status,
        "status": row.status,
        "last_checked_at": row.last_checked_at.isoformat() if row.last_checked_at else None,
        "last_error": row.last_error,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        "dns_instructions": build_dns_instructions(row, include_challenge_value=include_challenge),
    }


@router.get("/resolve", status_code=status.HTTP_200_OK)
def resolve_domain_public(
    request: Request,
    response: Response,
    hostname: Optional[str] = Query(default=None, min_length=1, max_length=255),
    db: Session = Depends(get_public_db),
):
    """
    Public read-only hostname resolution endpoint.
    Resolves verified custom domains and *.educationosbd.com platform subdomains to
    school branding and canonical redirect metadata.
    Returns HTTP 404 for unknown or unverified domains.
    NEVER grants authentication or tenant data authorization.
    """
    raw_host = (
        hostname
        or request.headers.get("x-forwarded-host")
        or request.headers.get("host")
        or ""
    ).split(",")[0].strip()

    resolved = resolve_public_hostname(db, raw_host)
    if not resolved or not resolved.found:
        response.headers["Cache-Control"] = "no-store"
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Domain is not verified or registered.")

    website_slug = None
    website_published = False
    if resolved.tenant_id and not resolved.is_platform_host:
        wcfg = optional_query(
            db,
            lambda: (
                db.query(WebsiteConfig)
                .filter(WebsiteConfig.tenant_id == str(resolved.tenant_id))
                .first()
            ),
            default=None,
            label="domains.resolve.website_config",
            tenant_id=str(resolved.tenant_id),
        )
        if wcfg:
            website_slug = wcfg.slug
            website_published = bool(wcfg.is_published)

    response.headers["Cache-Control"] = "public, max-age=30, must-revalidate"
    response.headers["Vary"] = "Host, X-Forwarded-Host, Origin"
    return {
        "found": True,
        "is_platform_host": resolved.is_platform_host,
        "hostname": resolved.hostname,
        "tenant_id": resolved.tenant_id,
        "domain_id": resolved.domain_id,
        "domain_type": resolved.domain_type,
        "is_primary": resolved.is_primary,
        "should_redirect": resolved.should_redirect,
        "canonical_hostname": resolved.canonical_hostname,
        "canonical_url": resolved.canonical_url,
        "ssl_status": resolved.ssl_status,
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


@router.get("", status_code=status.HTTP_200_OK)
@router.get("/", status_code=status.HTTP_200_OK, include_in_schema=False)
def list_tenant_domains(
    tenant_id_param: Optional[str] = Query(default=None, alias="tenant_id"),
    db: Session = Depends(get_db),
    jwt_tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "superadmin", "content_manager"])),
):
    target_tid = _resolve_target_tenant(claims, jwt_tenant_id, tenant_id_param, db)
    role = str(claims.get("role") or "").lower()
    include_challenge = role in {"admin", "superadmin"}
    rows: List[TenantDomain] = (
        db.query(TenantDomain)
        .filter(TenantDomain.tenant_id == uuid.UUID(target_tid))
        .order_by(TenantDomain.is_primary.desc(), TenantDomain.created_at.asc())
        .all()
    )
    return {
        "tenant_id": target_tid,
        "platform_base_domain": PLATFORM_BASE_DOMAIN,
        "cname_target": DNS_CNAME_TARGET,
        "domains": [_serialize_domain(r, include_challenge=include_challenge) for r in rows],
    }


@router.post("/subdomain", status_code=status.HTTP_200_OK)
def claim_or_update_subdomain(
    payload: SubdomainPayload,
    db: Session = Depends(get_db),
    jwt_tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "superadmin"])),
):
    target_tid = _resolve_target_tenant(claims, jwt_tenant_id, payload.tenant_id, db)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    try:
        row = register_platform_subdomain(
            db,
            tenant_id=target_tid,
            slug=payload.slug,
            actor_id=actor_id,
            set_primary=payload.set_primary,
        )
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))
    except PermissionError as err:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(err))

    return {
        "message": f"Platform subdomain {row.domain} is active.",
        "domain": _serialize_domain(row),
    }


def _is_apex_domain_for_www(domain: str) -> bool:
    if not domain or domain.startswith("www.") or domain.startswith("admin."):
        return False
    dots = domain.count(".")
    if dots == 1:
        return True
    if dots == 2:
        second_level_tlds = (
            ".com.bd", ".edu.bd", ".org.bd", ".net.bd", ".ac.bd", ".gov.bd",
            ".co.uk", ".org.uk", ".ac.uk", ".com.au", ".edu.au", ".co.in",
        )
        return domain.endswith(second_level_tlds)
    return False


@router.post("/custom", status_code=status.HTTP_201_CREATED)
def add_custom_domain(
    payload: CustomDomainPayload,
    db: Session = Depends(get_db),
    jwt_tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "superadmin"])),
):
    target_tid = _resolve_target_tenant(claims, jwt_tenant_id, payload.tenant_id, db)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    www_row = None
    try:
        row = register_custom_domain(
            db,
            tenant_id=target_tid,
            raw_domain=payload.domain,
            verification_method=payload.verification_method,
            actor_id=actor_id,
        )
        if payload.include_www and _is_apex_domain_for_www(row.domain):
            try:
                www_row = register_custom_domain(
                    db,
                    tenant_id=target_tid,
                    raw_domain=f"www.{row.domain}",
                    verification_method=payload.verification_method,
                    actor_id=actor_id,
                )
            except (ValueError, PermissionError):
                www_row = None
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))
    except PermissionError as err:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(err))

    resp: Dict[str, Any] = {
        "message": "Custom domain registered. Complete DNS TXT verification to activate.",
        "domain": _serialize_domain(row),
    }
    if www_row is not None:
        resp["www_domain"] = _serialize_domain(www_row)
    return resp


@router.post("/{domain_id}/verify", status_code=status.HTTP_200_OK)
def verify_custom_domain_endpoint(
    domain_id: str,
    tenant_id_param: Optional[str] = Query(default=None, alias="tenant_id"),
    db: Session = Depends(get_db),
    jwt_tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "superadmin"])),
):
    target_tid = _resolve_target_tenant(claims, jwt_tenant_id, tenant_id_param, db)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    try:
        res = verify_domain_ownership(db, tenant_id=target_tid, domain_id=domain_id, actor_id=actor_id)
    except (ValueError, LookupError) as err:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(err))

    row = res["domain"]
    return {
        "verified": res["verified"],
        "routing_ready": res["routing_ready"],
        "domain": _serialize_domain(row),
    }


@router.post("/{domain_id}/check-ssl", status_code=status.HTTP_200_OK)
def check_custom_domain_ssl_endpoint(
    domain_id: str,
    tenant_id_param: Optional[str] = Query(default=None, alias="tenant_id"),
    db: Session = Depends(get_db),
    jwt_tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "superadmin"])),
):
    target_tid = _resolve_target_tenant(claims, jwt_tenant_id, tenant_id_param, db)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    try:
        row = check_domain_ssl_status(db, tenant_id=target_tid, domain_id=domain_id, actor_id=actor_id)
    except LookupError as err:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(err))
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))

    return {"ssl_status": row.ssl_status, "domain": _serialize_domain(row)}


@router.post("/{domain_id}/primary", status_code=status.HTTP_200_OK)
def set_primary_domain_endpoint(
    domain_id: str,
    tenant_id_param: Optional[str] = Query(default=None, alias="tenant_id"),
    db: Session = Depends(get_db),
    jwt_tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "superadmin"])),
):
    target_tid = _resolve_target_tenant(claims, jwt_tenant_id, tenant_id_param, db)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    try:
        row = set_primary_domain(db, tenant_id=target_tid, domain_id=domain_id, actor_id=actor_id)
    except LookupError as err:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(err))
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))

    return {"message": f"{row.domain} is now your primary canonical domain.", "domain": _serialize_domain(row)}


@router.delete("/{domain_id}", status_code=status.HTTP_200_OK)
def remove_custom_domain_endpoint(
    domain_id: str,
    tenant_id_param: Optional[str] = Query(default=None, alias="tenant_id"),
    db: Session = Depends(get_db),
    jwt_tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "superadmin"])),
):
    target_tid = _resolve_target_tenant(claims, jwt_tenant_id, tenant_id_param, db)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    try:
        deleted = delete_tenant_domain(db, tenant_id=target_tid, domain_id=domain_id, actor_id=actor_id)
    except LookupError as err:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(err))
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))

    return {"message": f"Domain {deleted} removed.", "deleted_domain": deleted}


@router.post("/{domain_id}/release", status_code=status.HTTP_200_OK)
def release_custom_domain_endpoint(
    domain_id: str,
    tenant_id_param: Optional[str] = Query(default=None, alias="tenant_id"),
    db: Session = Depends(get_db),
    jwt_tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "superadmin"])),
):
    target_tid = _resolve_target_tenant(claims, jwt_tenant_id, tenant_id_param, db)
    actor_id = str(claims.get("user_id") or claims.get("sub") or "admin")
    try:
        row = release_tenant_domain(db, tenant_id=target_tid, domain_id=domain_id, actor_id=actor_id)
    except LookupError as err:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(err))
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(err))

    return {
        "message": f"Domain {row.domain} safely released while preserving website content.",
        "domain": _serialize_domain(row),
    }


@router.get("/{domain_id}/health", status_code=status.HTTP_200_OK)
def inspect_domain_tls_health(
    domain_id: str,
    tenant_id_param: Optional[str] = Query(default=None, alias="tenant_id"),
    db: Session = Depends(get_db),
    jwt_tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "superadmin", "content_manager"])),
):
    target_tid = _resolve_target_tenant(claims, jwt_tenant_id, tenant_id_param, db)
    try:
        did = uuid.UUID(domain_id)
        tid = uuid.UUID(target_tid)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid domain or tenant ID.")

    row = (
        db.query(TenantDomain)
        .filter(TenantDomain.id == did, TenantDomain.tenant_id == tid)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Domain record not found.")

    tls_info = inspect_live_tls_certificate(row.domain) if row.status != "released" else {
        "ssl_status": "released",
        "tls_valid": False,
        "error": "Domain has been released.",
    }
    return {
        "domain": row.domain,
        "lifecycle_state": compute_domain_lifecycle_state(row),
        "tls": tls_info,
    }
