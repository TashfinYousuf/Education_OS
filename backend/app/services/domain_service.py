# backend/app/services/domain_service.py
"""
Multi-Tenant Domain & Subdomain Resolution Service for EducationOS.

Supports:
- Platform SaaS hostnames: educationosbd.com, www.educationosbd.com, api.educationosbd.com
- Platform tenant subdomains: <slug>.educationosbd.com (e.g. kids-shine.educationosbd.com)
- Verified custom school domains: e.g. kidsshinebd.com, www.kidsshinebd.com

Security invariants:
1. Strict separation between hostname branding resolution and authentication/authorization.
   Hostnames NEVER bypass JWT checks or authorize tenant data access.
2. Duplicate prevention and anti-takeover guards across all tenants.
3. Custom domains NEVER become active without DNS ownership verification and never fake SSL status.
4. Canonical redirects ONLY target active, verified domains owned by the same tenant.
"""
from __future__ import annotations

import datetime
import ipaddress
import json
import logging
import re
import secrets
import shutil
import socket
import ssl
import subprocess
import threading
import time
import urllib.parse
import urllib.request
import uuid
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.models.domain import TenantDomain
from app.models.tenant import Tenant
from app.services.institution import get_institution_profile

logger = logging.getLogger("educationos.domains")

PLATFORM_BASE_DOMAIN = "educationosbd.com"
PLATFORM_CONTROL_HOSTS = frozenset({
    "educationosbd.com",
    "www.educationosbd.com",
    "api.educationosbd.com",
    "admin.educationosbd.com",
    "app.educationosbd.com",
    "localhost",
    "127.0.0.1",
})
RESERVED_SUBDOMAINS = frozenset({
    "www", "api", "app", "admin", "mail", "smtp", "imap", "pop", "mx",
    "security", "billing", "noreply", "offers", "support", "docs", "help",
    "status", "cdn", "assets", "static", "login", "portal", "dashboard",
    "platform", "oauth", "auth", "webhook", "webhooks", "cname", "ns1", "ns2",
    "verify", "activate", "onboard", "educationos",
})
DNS_CNAME_TARGET = "cname.educationosbd.com"
TXT_CHALLENGE_PREFIX = "_educationos-challenge"
VERIFICATION_TTL_HOURS = 168  # 7 days

_HOSTNAME_RE = re.compile(
    r"^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$"
)
_SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$")

DnsResolverFn = Callable[[str, str], List[str]]
TlsCheckerFn = Callable[[str], Tuple[str, Optional[str]]]

_cors_cache_lock = threading.Lock()
_cors_verified_domains: set[str] = set()
_cors_cache_expires_at: float = 0.0
_CORS_CACHE_TTL_SEC = 60.0


@dataclass(frozen=True)
class ResolvedDomainResult:
    found: bool
    is_platform_host: bool
    hostname: str
    tenant_id: Optional[str] = None
    domain_id: Optional[str] = None
    domain_type: Optional[str] = None
    is_primary: bool = False
    should_redirect: bool = False
    canonical_hostname: Optional[str] = None
    canonical_url: Optional[str] = None
    ssl_status: Optional[str] = None
    school_name: Optional[str] = None
    school_code: Optional[str] = None
    tagline: Optional[str] = None
    eiin_or_code: Optional[str] = None
    address: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None
    academic_year: Optional[str] = None
    logo_url: Optional[str] = None


def _utc_now() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


def _as_utc(dt: Optional[datetime.datetime]) -> Optional[datetime.datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=datetime.timezone.utc)
    return dt.astimezone(datetime.timezone.utc)


def invalidate_domain_cors_cache() -> None:
    global _cors_cache_expires_at
    with _cors_cache_lock:
        _cors_cache_expires_at = 0.0


def normalize_hostname(raw: str, allow_platform_local: bool = False) -> str:
    """Normalizes and validates an incoming domain/host value."""
    if not raw or not isinstance(raw, str):
        raise ValueError("Hostname is required.")

    candidate = raw.strip()
    if any(ord(ch) < 32 or ch.isspace() for ch in candidate):
        raise ValueError("Hostname contains invalid control or whitespace characters.")
    if "*" in candidate:
        raise ValueError("Wildcard hostnames are not permitted.")

    if "://" in candidate:
        parsed = urllib.parse.urlparse(candidate)
        candidate = parsed.netloc or parsed.path

    candidate = candidate.split("/", 1)[0].split("?", 1)[0].split("#", 1)[0]
    if "@" in candidate:
        raise ValueError("Userinfo syntax in hostname is rejected.")

    # Strip optional :port (handles [::1]:3000 cleanly too)
    if candidate.startswith("["):
        end_bracket = candidate.find("]")
        if end_bracket == -1:
            raise ValueError("Malformed IPv6 host.")
        candidate = candidate[1:end_bracket]
    elif ":" in candidate:
        candidate = candidate.split(":", 1)[0]

    candidate = candidate.rstrip(".").lower()
    if not candidate:
        raise ValueError("Hostname is required.")

    if allow_platform_local and candidate in ("localhost", "127.0.0.1"):
        return candidate

    try:
        ipaddress.ip_address(candidate)
    except ValueError:
        pass
    else:
        raise ValueError("Raw IP addresses cannot be registered as school domains.")

    try:
        ascii_host = candidate.encode("idna").decode("ascii").lower()
    except UnicodeError as exc:
        raise ValueError("Hostname contains invalid IDNA label characters.") from exc

    if not _HOSTNAME_RE.match(ascii_host):
        raise ValueError("Invalid domain format. Expected e.g. schoolname.com or campus.edu.bd.")

    return ascii_host


def normalize_subdomain_slug(raw_slug: str) -> str:
    """Validates and normalizes a platform subdomain slug for <slug>.educationosbd.com."""
    if not raw_slug or not isinstance(raw_slug, str):
        raise ValueError("Subdomain slug is required.")
    slug = raw_slug.strip().lower()
    if not _SLUG_RE.match(slug):
        raise ValueError(
            "Subdomain slug must be 3-48 characters using lowercase letters, digits, and single hyphens."
        )
    if "--" in slug:
        raise ValueError("Consecutive hyphens are not permitted in subdomain slugs.")
    if slug in RESERVED_SUBDOMAINS:
        raise ValueError(f"Subdomain '{slug}' is reserved by the EducationOS platform.")
    return slug


def is_platform_control_host(hostname: str) -> bool:
    clean = (hostname or "").strip().lower().rstrip(".")
    if clean in PLATFORM_CONTROL_HOSTS:
        return True
    if clean.endswith(".vercel.app") and clean.count(".") >= 2:
        return True
    return False


def extract_platform_subdomain_slug(hostname: str) -> Optional[str]:
    clean = (hostname or "").strip().lower().rstrip(".")
    suffix = f".{PLATFORM_BASE_DOMAIN}"
    if not clean.endswith(suffix):
        return None
    sub = clean[: -len(suffix)]
    if not sub or "." in sub or sub in RESERVED_SUBDOMAINS:
        return None
    return sub


def default_dns_resolver(fqdn: str, record_type: str) -> List[str]:
    """
    Resolves TXT or CNAME DNS records using local DNS (`dig`) or Cloudflare DoH fallback.
    Returns normalized list of string record values; raises RuntimeError on hard lookup failure.
    """
    rtype = record_type.upper()
    if rtype not in ("TXT", "CNAME", "A", "AAAA"):
        return []

    dig_bin = shutil.which("dig")
    if dig_bin:
        try:
            proc = subprocess.run(
                [dig_bin, "+short", "+time=3", "+tries=1", fqdn, rtype],
                capture_output=True,
                text=True,
                timeout=4,
                check=False,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                values: List[str] = []
                for line in proc.stdout.splitlines():
                    cleaned = line.strip().strip('"').rstrip(".")
                    if cleaned:
                        values.append(cleaned)
                return values
        except Exception as exc:
            logger.debug("dig lookup failed for %s (%s): %s", fqdn, rtype, exc)

    # DNS-over-HTTPS fallback (works inside standard HTTPS outbound networks)
    url = f"https://cloudflare-dns.com/dns-query?name={urllib.parse.quote(fqdn)}&type={rtype}"
    req = urllib.request.Request(url, headers={"Accept": "application/dns-json"})
    try:
        with urllib.request.urlopen(req, timeout=4) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
            answers = payload.get("Answer") or []
            results: List[str] = []
            for ans in answers:
                data = str(ans.get("data") or "").strip().strip('"').rstrip(".")
                if data:
                    results.append(data)
            return results
    except Exception as exc:
        logger.debug("DoH lookup failed for %s (%s): %s", fqdn, rtype, exc)

    # Last-resort A/AAAA check using stdlib socket for routing readiness only
    if rtype == "A":
        try:
            _, _, ips = socket.gethostbyname_ex(fqdn)
            return ips
        except OSError:
            return []
    return []


def default_tls_checker(hostname: str) -> Tuple[str, Optional[str]]:
    """
    Performs an actual TLS handshake on port 443 to report truthful SSL readiness.
    NEVER marks SSL active unless a real TLS certificate handshake succeeds.
    """
    info = inspect_live_tls_certificate(hostname)
    return info["ssl_status"], info.get("error")


def inspect_live_tls_certificate(hostname: str) -> Dict[str, Any]:
    """
    Connects to port 443 via TLS and inspects peer certificate validity, issuer,
    expiry date, days remaining, and expiring_soon alert threshold (<= 21 days).
    """
    ctx = ssl.create_default_context()
    try:
        with socket.create_connection((hostname, 443), timeout=3) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                cert = ssock.getpeercert()
                if not cert:
                    return {
                        "ssl_status": "pending",
                        "tls_valid": False,
                        "error": "TLS handshake returned empty peer certificate.",
                    }
                not_after_raw = cert.get("notAfter")
                not_after_dt: Optional[datetime.datetime] = None
                days_remaining: Optional[int] = None
                expiring_soon = False
                if not_after_raw:
                    try:
                        parsed = ssl.cert_time_to_seconds(not_after_raw)
                        not_after_dt = datetime.datetime.fromtimestamp(
                            parsed, tz=datetime.timezone.utc
                        )
                        days_remaining = max(
                            0, int((not_after_dt - _utc_now()).total_seconds() // 86400)
                        )
                        expiring_soon = days_remaining <= 21
                    except Exception:
                        not_after_dt = None

                issuer_parts = []
                for rdn in cert.get("issuer") or ():
                    for k, v in rdn:
                        if k in ("organizationName", "commonName"):
                            issuer_parts.append(str(v))
                subject_cn = ""
                for rdn in cert.get("subject") or ():
                    for k, v in rdn:
                        if k == "commonName":
                            subject_cn = str(v)

                return {
                    "ssl_status": "expiring" if expiring_soon else "active",
                    "tls_valid": True,
                    "subject_cn": subject_cn or hostname,
                    "issuer": ", ".join(issuer_parts) if issuer_parts else None,
                    "not_after": not_after_dt.isoformat() if not_after_dt else None,
                    "days_remaining": days_remaining,
                    "expiring_soon": expiring_soon,
                    "error": None,
                }
    except ssl.SSLCertVerificationError as exc:
        return {
            "ssl_status": "failed",
            "tls_valid": False,
            "error": f"SSL certificate verification failed: {exc}",
        }
    except OSError as exc:
        return {
            "ssl_status": "pending",
            "tls_valid": False,
            "error": f"HTTPS endpoint not yet reachable for SSL check: {exc}",
        }


def compute_domain_lifecycle_state(row: TenantDomain) -> str:
    """
    Maps TenantDomain status columns onto the canonical 12-state Domain & SSL lifecycle:
    not_configured | ownership_pending | dns_pending | dns_verified | hosting_pending |
    ssl_provisioning | ssl_active | active | misconfigured | expiring | suspended | released
    """
    raw_status = str(row.status or "").lower()
    raw_verif = str(row.verification_status or "").lower()
    raw_ssl = str(row.ssl_status or "").lower()

    if raw_status == "released":
        return "released"
    if raw_status == "suspended":
        return "suspended"
    if raw_ssl == "expiring":
        return "expiring"
    if raw_status == "failed" or raw_ssl == "failed" or (raw_verif == "failed" and row.last_error):
        return "misconfigured"
    if raw_verif in ("pending", "expired", "failed"):
        return "dns_pending" if row.last_checked_at else "ownership_pending"
    if raw_verif == "verified" and raw_status == "verified":
        return "dns_verified"
    if raw_status == "active" and raw_ssl == "provisioning":
        return "ssl_provisioning"
    if raw_status == "active" and raw_ssl == "pending":
        return "hosting_pending"
    if raw_status == "active" and raw_ssl == "active":
        return "active"
    return "ownership_pending"


def build_dns_instructions(row: TenantDomain, include_challenge_value: bool = True) -> Dict[str, Any]:
    if row.domain_type == "platform_subdomain":
        return {
            "type": "PLATFORM_MANAGED",
            "hostname": row.domain,
            "summary": "Managed automatically under *.educationosbd.com with platform TLS.",
            "records": [],
        }

    is_verified = row.verification_status == "verified"
    txt_host = f"{TXT_CHALLENGE_PREFIX}.{row.domain}"
    show_txt = bool(include_challenge_value and not is_verified and row.verification_token)
    records = []
    if not is_verified:
        records.append({
            "purpose": "Ownership Verification",
            "record_type": "TXT",
            "name": txt_host,
            "value": row.verification_token if show_txt else "REDACTED",
            "ttl": 300,
        })
    records.append({
        "purpose": "Traffic Routing",
        "record_type": "CNAME",
        "name": row.domain,
        "value": DNS_CNAME_TARGET,
        "ttl": 300,
    })

    return {
        "type": row.verification_method or "DNS_TXT",
        "hostname": row.domain,
        "cname_target": DNS_CNAME_TARGET,
        "txt_host": txt_host,
        "txt_value": row.verification_token if show_txt else None,
        "expires_at": row.verification_expires_at.isoformat() if row.verification_expires_at else None,
        "summary": (
            f"Create a TXT record at {txt_host} with the verification token to prove ownership, "
            f"and point {row.domain} to {DNS_CNAME_TARGET} via CNAME (or ALIAS/A if apex domain)."
        ),
        "records": records,
    }


def _record_domain_audit(
    db: Session,
    tenant_id: str,
    actor_id: str,
    action_type: str,
    domain: str,
    risk_level: str = "Medium",
    payload: Optional[Dict[str, Any]] = None,
) -> None:
    db.add(
        AuditLog(
            tenant_id=str(tenant_id),
            actor_id=str(actor_id or "system"),
            action_type=action_type,
            target_entity=f"Domain {domain}",
            risk_level=risk_level,
            event_payload=payload or {"domain": domain},
        )
    )


def register_platform_subdomain(
    db: Session,
    tenant_id: Any,
    slug: str,
    actor_id: Optional[str] = None,
    set_primary: bool = False,
) -> TenantDomain:
    clean_slug = normalize_subdomain_slug(slug)
    fqdn = f"{clean_slug}.{PLATFORM_BASE_DOMAIN}"
    tid_uuid = uuid.UUID(str(tenant_id))

    existing = (
        db.query(TenantDomain)
        .filter(
            (func.lower(TenantDomain.domain) == fqdn)
            | (func.lower(TenantDomain.subdomain_slug) == clean_slug)
        )
        .first()
    )
    if existing and str(existing.tenant_id) != str(tid_uuid):
        raise PermissionError("This EducationOS subdomain is already claimed by another institution.")

    now = _utc_now()
    current_sub = (
        db.query(TenantDomain)
        .filter(
            TenantDomain.tenant_id == tid_uuid,
            TenantDomain.domain_type == "platform_subdomain",
        )
        .first()
    )
    has_primary = (
        db.query(TenantDomain)
        .filter(TenantDomain.tenant_id == tid_uuid, TenantDomain.is_primary.is_(True))
        .first()
        is not None
    )

    if current_sub:
        old_domain = current_sub.domain
        current_sub.domain = fqdn
        current_sub.subdomain_slug = clean_slug
        current_sub.verification_method = "PLATFORM_MANAGED"
        current_sub.verification_status = "verified"
        current_sub.verified_at = current_sub.verified_at or now
        current_sub.ssl_status = "active"
        current_sub.status = "active"
        current_sub.last_error = None
        if set_primary or not has_primary:
            db.query(TenantDomain).filter(TenantDomain.tenant_id == tid_uuid).update({"is_primary": False})
            current_sub.is_primary = True
        row = current_sub
        _record_domain_audit(
            db, str(tid_uuid), actor_id or "admin", "domain.subdomain_updated", fqdn,
            payload={"old_domain": old_domain, "new_domain": fqdn, "slug": clean_slug},
        )
    else:
        if set_primary:
            db.query(TenantDomain).filter(TenantDomain.tenant_id == tid_uuid).update({"is_primary": False})
        row = TenantDomain(
            tenant_id=tid_uuid,
            domain=fqdn,
            subdomain_slug=clean_slug,
            domain_type="platform_subdomain",
            is_primary=bool(set_primary or not has_primary),
            verification_method="PLATFORM_MANAGED",
            verification_status="verified",
            verified_at=now,
            ssl_status="active",
            status="active",
            created_by_user_id=str(actor_id) if actor_id else None,
        )
        db.add(row)
        _record_domain_audit(
            db, str(tid_uuid), actor_id or "admin", "domain.subdomain_registered", fqdn,
            payload={"domain": fqdn, "slug": clean_slug, "is_primary": row.is_primary},
        )

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise PermissionError("Subdomain conflict detected while saving domain mapping.") from exc

    db.refresh(row)
    invalidate_domain_cors_cache()
    return row


def register_custom_domain(
    db: Session,
    tenant_id: Any,
    raw_domain: str,
    verification_method: str = "DNS_TXT",
    actor_id: Optional[str] = None,
) -> TenantDomain:
    clean_domain = normalize_hostname(raw_domain, allow_platform_local=False)
    if (
        clean_domain == PLATFORM_BASE_DOMAIN
        or clean_domain.endswith(f".{PLATFORM_BASE_DOMAIN}")
        or clean_domain.endswith(".vercel.app")
    ):
        raise ValueError(
            "EducationOS platform domains cannot be registered as external custom domains."
        )

    method = (verification_method or "DNS_TXT").strip().upper()
    if method not in ("DNS_TXT", "CNAME"):
        raise ValueError("Supported verification methods are DNS_TXT and CNAME.")

    tid_uuid = uuid.UUID(str(tenant_id))
    now = _utc_now()
    expires_at = now + datetime.timedelta(hours=VERIFICATION_TTL_HOURS)
    token = f"educationos-verify={secrets.token_urlsafe(24)}"

    existing = (
        db.query(TenantDomain)
        .filter(func.lower(TenantDomain.domain) == clean_domain)
        .first()
    )

    if existing and str(existing.tenant_id) != str(tid_uuid):
        exp = _as_utc(existing.verification_expires_at)
        still_active_or_fresh_claim = (
            existing.verification_status == "verified"
            or existing.status in ("verified", "active")
            or (exp is not None and exp > now)
        )
        if still_active_or_fresh_claim:
            raise PermissionError(
                "This domain is already registered or has an active verification claim under another school."
            )
        # Reclaim expired, never-verified claim cleanly with audit trail
        old_tid = str(existing.tenant_id)
        db.delete(existing)
        db.flush()
        _record_domain_audit(
            db, str(tid_uuid), actor_id or "admin", "domain.expired_claim_reclaimed", clean_domain,
            risk_level="High",
            payload={"domain": clean_domain, "previous_tenant_id": old_tid},
        )
        existing = None

    if existing:
        if existing.verification_status == "verified" and existing.status in ("verified", "active"):
            raise ValueError("This domain is already verified for your institution.")
        existing.verification_method = method
        existing.verification_token = token
        existing.verification_status = "pending"
        existing.verification_expires_at = expires_at
        existing.status = "pending"
        existing.ssl_status = "pending"
        existing.last_error = None
        row = existing
        _record_domain_audit(
            db, str(tid_uuid), actor_id or "admin", "domain.custom_token_regenerated", clean_domain,
            payload={"domain": clean_domain, "method": method},
        )
    else:
        row = TenantDomain(
            tenant_id=tid_uuid,
            domain=clean_domain,
            subdomain_slug=None,
            domain_type="custom_domain",
            is_primary=False,
            verification_token=token,
            verification_method=method,
            verification_status="pending",
            verification_expires_at=expires_at,
            ssl_status="pending",
            status="pending",
            created_by_user_id=str(actor_id) if actor_id else None,
        )
        db.add(row)
        _record_domain_audit(
            db, str(tid_uuid), actor_id or "admin", "domain.custom_registered", clean_domain,
            payload={"domain": clean_domain, "method": method},
        )

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise PermissionError("Domain already exists.") from exc

    db.refresh(row)
    return row


def verify_domain_ownership(
    db: Session,
    tenant_id: Any,
    domain_id: Any,
    actor_id: Optional[str] = None,
    dns_resolver: Optional[DnsResolverFn] = None,
    tls_checker: Optional[TlsCheckerFn] = None,
) -> Dict[str, Any]:
    tid_uuid = uuid.UUID(str(tenant_id))
    did_uuid = uuid.UUID(str(domain_id))
    row = (
        db.query(TenantDomain)
        .filter(TenantDomain.id == did_uuid, TenantDomain.tenant_id == tid_uuid)
        .first()
    )
    if not row:
        raise LookupError("Domain record not found for this institution.")

    now = _utc_now()
    row.last_checked_at = now

    if row.domain_type == "platform_subdomain":
        row.verification_status = "verified"
        row.verified_at = row.verified_at or now
        row.ssl_status = "active"
        row.status = "active"
        row.last_error = None
        db.commit()
        db.refresh(row)
        invalidate_domain_cors_cache()
        return {"verified": True, "routing_ready": True, "domain": row}

    exp = _as_utc(row.verification_expires_at)
    if row.verification_status != "verified" and exp is not None and exp < now:
        row.verification_status = "expired"
        row.status = "failed"
        row.last_error = "Verification token expired. Regenerate DNS verification token."
        _record_domain_audit(
            db, str(tid_uuid), actor_id or "admin", "domain.verification_expired", row.domain,
        )
        db.commit()
        db.refresh(row)
        return {"verified": False, "routing_ready": False, "domain": row}

    resolver = dns_resolver or default_dns_resolver
    expected_token = (row.verification_token or "").strip()

    challenge_txt = resolver(f"{TXT_CHALLENGE_PREFIX}.{row.domain}", "TXT")
    root_txt = resolver(row.domain, "TXT")
    all_txt = [str(v).strip() for v in (challenge_txt + root_txt)]

    cname_vals = [str(v).strip().lower().rstrip(".") for v in resolver(row.domain, "CNAME")]
    a_vals = [str(v).strip() for v in resolver(row.domain, "A")]

    ownership_ok = bool(expected_token and any(expected_token == val or expected_token in val for val in all_txt))
    routing_ok = any(
        c == DNS_CNAME_TARGET or c.endswith(f".{PLATFORM_BASE_DOMAIN}") or c == "www.educationosbd.com"
        for c in cname_vals
    ) or bool(a_vals)

    if not ownership_ok:
        row.verification_status = "failed" if row.verification_status != "verified" else "verified"
        row.status = "pending" if row.verification_status != "verified" else row.status
        row.last_error = (
            f"TXT verification record missing or mismatched at {TXT_CHALLENGE_PREFIX}.{row.domain}."
        )
        _record_domain_audit(
            db, str(tid_uuid), actor_id or "admin", "domain.verification_failed", row.domain,
            payload={"domain": row.domain, "reason": row.last_error},
        )
        db.commit()
        db.refresh(row)
        return {"verified": False, "routing_ready": routing_ok, "domain": row}

    row.verification_status = "verified"
    row.verified_at = row.verified_at or now
    if routing_ok:
        row.status = "active"
        row.last_error = None
        ssl_check = tls_checker or default_tls_checker
        ssl_state, ssl_err = ssl_check(row.domain)
        row.ssl_status = ssl_state
        if ssl_err and ssl_state != "active":
            row.last_error = ssl_err
    else:
        row.status = "verified"
        row.ssl_status = "pending"
        row.last_error = (
            f"DNS ownership verified, waiting for CNAME/A record pointing {row.domain} to {DNS_CNAME_TARGET}."
        )

    _record_domain_audit(
        db, str(tid_uuid), actor_id or "admin", "domain.verified", row.domain,
        payload={
            "domain": row.domain,
            "status": row.status,
            "ssl_status": row.ssl_status,
            "routing_ready": routing_ok,
        },
    )
    db.commit()
    db.refresh(row)
    invalidate_domain_cors_cache()
    return {"verified": True, "routing_ready": routing_ok, "domain": row}


def check_domain_ssl_status(
    db: Session,
    tenant_id: Any,
    domain_id: Any,
    actor_id: Optional[str] = None,
    tls_checker: Optional[TlsCheckerFn] = None,
) -> TenantDomain:
    tid_uuid = uuid.UUID(str(tenant_id))
    did_uuid = uuid.UUID(str(domain_id))
    row = (
        db.query(TenantDomain)
        .filter(TenantDomain.id == did_uuid, TenantDomain.tenant_id == tid_uuid)
        .first()
    )
    if not row:
        raise LookupError("Domain record not found for this institution.")

    if row.verification_status != "verified" or row.status not in ("verified", "active"):
        raise ValueError("Complete DNS ownership verification before checking SSL readiness.")

    checker = tls_checker or default_tls_checker
    ssl_state, ssl_err = checker(row.domain)
    row.last_checked_at = _utc_now()
    row.ssl_status = ssl_state
    row.last_error = ssl_err
    _record_domain_audit(
        db, str(tid_uuid), actor_id or "admin", "domain.ssl_checked", row.domain,
        payload={"domain": row.domain, "ssl_status": ssl_state, "error": ssl_err},
    )
    db.commit()
    db.refresh(row)
    return row


def set_primary_domain(
    db: Session,
    tenant_id: Any,
    domain_id: Any,
    actor_id: Optional[str] = None,
) -> TenantDomain:
    tid_uuid = uuid.UUID(str(tenant_id))
    did_uuid = uuid.UUID(str(domain_id))
    row = (
        db.query(TenantDomain)
        .filter(TenantDomain.id == did_uuid, TenantDomain.tenant_id == tid_uuid)
        .first()
    )
    if not row:
        raise LookupError("Domain record not found for this institution.")

    if row.verification_status != "verified" or row.status != "active":
        raise ValueError(
            "Only verified, active domains can be promoted as the primary canonical school domain."
        )

    db.query(TenantDomain).filter(TenantDomain.tenant_id == tid_uuid).update({"is_primary": False})
    row.is_primary = True
    _record_domain_audit(
        db, str(tid_uuid), actor_id or "admin", "domain.primary_set", row.domain,
        payload={"domain": row.domain, "domain_id": str(row.id)},
    )
    db.commit()
    db.refresh(row)
    invalidate_domain_cors_cache()
    return row


def delete_tenant_domain(
    db: Session,
    tenant_id: Any,
    domain_id: Any,
    actor_id: Optional[str] = None,
) -> str:
    tid_uuid = uuid.UUID(str(tenant_id))
    did_uuid = uuid.UUID(str(domain_id))
    row = (
        db.query(TenantDomain)
        .filter(TenantDomain.id == did_uuid, TenantDomain.tenant_id == tid_uuid)
        .first()
    )
    if not row:
        raise LookupError("Domain record not found for this institution.")

    if row.domain_type == "platform_subdomain":
        raise ValueError("Platform subdomain cannot be deleted; update its slug instead.")

    deleted_domain = row.domain
    was_primary = bool(row.is_primary)
    db.delete(row)

    if was_primary:
        fallback = (
            db.query(TenantDomain)
            .filter(
                TenantDomain.tenant_id == tid_uuid,
                TenantDomain.verification_status == "verified",
                TenantDomain.status == "active",
            )
            .order_by(TenantDomain.domain_type.desc(), TenantDomain.created_at.asc())
            .first()
        )
        if fallback:
            fallback.is_primary = True

    _record_domain_audit(
        db, str(tid_uuid), actor_id or "admin", "domain.deleted", deleted_domain,
        risk_level="High",
        payload={"domain": deleted_domain, "was_primary": was_primary},
    )
    db.commit()
    invalidate_domain_cors_cache()
    return deleted_domain


def release_tenant_domain(
    db: Session,
    tenant_id: Any,
    domain_id: Any,
    actor_id: Optional[str] = None,
) -> TenantDomain:
    """
    Non-destructive safe domain release (portability guarantee):
    Deactivates public routing for the custom domain and removes primary status while
    preserving the TenantDomain audit record, WebsiteConfig, published content, and media.
    """
    tid_uuid = uuid.UUID(str(tenant_id))
    did_uuid = uuid.UUID(str(domain_id))
    row = (
        db.query(TenantDomain)
        .filter(TenantDomain.id == did_uuid, TenantDomain.tenant_id == tid_uuid)
        .first()
    )
    if not row:
        raise LookupError("Domain record not found for this institution.")
    if row.domain_type == "platform_subdomain":
        raise ValueError("Platform subdomain cannot be released directly; archive tenant or update slug instead.")

    was_primary = bool(row.is_primary)
    now = _utc_now()
    row.status = "released"
    row.ssl_status = "released"
    row.is_primary = False
    row.last_checked_at = now
    row.last_error = f"Domain safely released by operator at {now.isoformat()}"

    if was_primary:
        fallback = (
            db.query(TenantDomain)
            .filter(
                TenantDomain.tenant_id == tid_uuid,
                TenantDomain.id != row.id,
                TenantDomain.verification_status == "verified",
                TenantDomain.status == "active",
            )
            .order_by(TenantDomain.domain_type.desc(), TenantDomain.created_at.asc())
            .first()
        )
        if fallback:
            fallback.is_primary = True

    _record_domain_audit(
        db,
        str(tid_uuid),
        actor_id or "admin",
        "domain.released",
        row.domain,
        risk_level="High",
        payload={"domain": row.domain, "was_primary": was_primary, "released_at": now.isoformat()},
    )
    db.commit()
    db.refresh(row)
    invalidate_domain_cors_cache()
    return row


def resolve_public_hostname(db: Session, raw_hostname: str) -> Optional[ResolvedDomainResult]:
    """
    Resolves a public incoming Hostname to either:
    - Platform control host (www.educationosbd.com, educationosbd.com, *.vercel.app, localhost)
    - Verified & active school domain (<slug>.educationosbd.com or custom domain)
    - None for unknown or unverified domains (caller returns safe 404).
    """
    try:
        hostname = normalize_hostname(raw_hostname, allow_platform_local=True)
    except ValueError:
        return None

    if is_platform_control_host(hostname):
        canonical = "www.educationosbd.com" if hostname == PLATFORM_BASE_DOMAIN else hostname
        should_redirect = hostname == PLATFORM_BASE_DOMAIN
        return ResolvedDomainResult(
            found=True,
            is_platform_host=True,
            hostname=hostname,
            should_redirect=should_redirect,
            canonical_hostname=canonical,
            canonical_url=f"https://{canonical}" if should_redirect else None,
        )

    matched = (
        db.query(TenantDomain)
        .join(Tenant, Tenant.id == TenantDomain.tenant_id)
        .filter(
            func.lower(TenantDomain.domain) == hostname,
            TenantDomain.verification_status == "verified",
            TenantDomain.status.in_(["verified", "active"]),
            Tenant.is_active.is_(True),
            Tenant.deleted_at.is_(None),
        )
        .first()
    )
    if not matched:
        return None

    primary = (
        db.query(TenantDomain)
        .filter(
            TenantDomain.tenant_id == matched.tenant_id,
            TenantDomain.is_primary.is_(True),
            TenantDomain.verification_status == "verified",
            TenantDomain.status == "active",
        )
        .first()
    )
    canonical_host = primary.domain if primary else matched.domain
    should_redirect = (
        primary is not None
        and canonical_host != matched.domain
        and canonical_host != hostname
        and not matched.domain.lower().startswith("admin.")
    )

    profile = get_institution_profile(db, str(matched.tenant_id))
    return ResolvedDomainResult(
        found=True,
        is_platform_host=False,
        hostname=hostname,
        tenant_id=str(matched.tenant_id),
        domain_id=str(matched.id),
        domain_type=matched.domain_type,
        is_primary=bool(matched.is_primary),
        should_redirect=should_redirect,
        canonical_hostname=canonical_host,
        canonical_url=f"https://{canonical_host}" if should_redirect else None,
        ssl_status=matched.ssl_status,
        school_name=profile.name,
        school_code=profile.school_code,
        tagline=profile.tagline,
        eiin_or_code=profile.eiin_or_code,
        address=profile.address,
        contact_phone=profile.phone,
        contact_email=profile.email,
        academic_year=profile.academic_year,
        logo_url=profile.logo_url,
    )


def get_active_verified_custom_domains() -> set[str]:
    """
    Cached lookup of active verified school domains for dynamic CORS origin checks.
    Fails closed (returns empty set) if DB or tenant_domains table is unavailable.
    """
    global _cors_verified_domains, _cors_cache_expires_at
    now = time.monotonic()
    with _cors_cache_lock:
        if now < _cors_cache_expires_at:
            return set(_cors_verified_domains)

    from app.core.database import SessionLocal

    loaded: set[str] = set()
    db = SessionLocal()
    try:
        rows = (
            db.query(TenantDomain.domain)
            .filter(
                TenantDomain.verification_status == "verified",
                TenantDomain.status == "active",
            )
            .all()
        )
        loaded = {str(r[0]).strip().lower() for r in rows if r and r[0]}
    except Exception as exc:
        logger.debug("Skipping dynamic CORS domain lookup (table unavailable or DB busy): %s", exc)
    finally:
        db.close()

    with _cors_cache_lock:
        _cors_verified_domains = loaded
        _cors_cache_expires_at = time.monotonic() + _CORS_CACHE_TTL_SEC
        return set(loaded)


def is_allowed_dynamic_origin(origin: str) -> bool:
    """
    Validates Origin headers for active verified custom school domains (HTTPS only).
    """
    if not origin or not isinstance(origin, str):
        return False
    parsed = urllib.parse.urlparse(origin.strip())
    if parsed.scheme != "https" or not parsed.hostname:
        return False
    host = parsed.hostname.strip().lower().rstrip(".")
    return host in get_active_verified_custom_domains()

