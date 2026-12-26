# backend/app/services/promotion_engine.py
"""
Server-Side SaaS Promotion, Campaign Coupon & Platform-Owner Voucher Engine.

Financial & security invariants:
- All money calculations use Decimal with ROUND_HALF_UP (2 decimal places).
- Frontend-supplied discounted prices are NEVER trusted; all discounts are computed server-side.
- Separate from tenant admission discounts; never mutates existing paid invoices.
- Non-stackable by default; enforces start/end timestamps, eligible packages, minimum purchase,
  tenant restriction, total usage limit, and per-tenant usage limit.
- Idempotent redemption via `idempotency_key` + per-code lock + fresh DB count verification
  to prevent race-condition overspending.
- Zero schema drift: persists immutable rule definitions, revocations, and redemptions in
  `audit_logs` + financial audit snapshots in `billing_audit_logs`.
"""
from __future__ import annotations

import datetime
import re
import threading
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.models.billing import BillingAuditLog
from app.services.email_service import PLATFORM_OWNER_DEFAULT_TENANT_ID

TWO_PLACES = Decimal("0.01")
VALID_CAMPAIGN_TYPES = {"EID", "RAMADAN", "BLACK_FRIDAY", "CHRISTMAS", "OWNER_VOUCHER", "CUSTOM"}
VALID_DISCOUNT_TYPES = {"PERCENT", "FIXED_BDT", "CUSTOM_PRICE_BDT"}

_CODE_RE = re.compile(r"^[A-Z0-9_-]{3,40}$")
_REDEEM_LOCKS: Dict[str, threading.Lock] = {}
_REDEEM_LOCKS_GUARD = threading.Lock()


def _lock_for_code(code: str) -> threading.Lock:
    with _REDEEM_LOCKS_GUARD:
        lock = _REDEEM_LOCKS.get(code)
        if lock is None:
            lock = threading.Lock()
            _REDEEM_LOCKS[code] = lock
        return lock


def _d(value: Any) -> Decimal:
    return Decimal(str(value)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def normalize_promo_code(code: str) -> str:
    clean = (code or "").strip().upper()
    if not _CODE_RE.match(clean):
        raise ValueError("Promotion code must be 3-40 characters (A-Z, 0-9, _, -).")
    return clean


def _parse_iso(val: Optional[str]) -> Optional[datetime.datetime]:
    if not val:
        return None
    dt = datetime.datetime.fromisoformat(val.replace("Z", "+00:00"))
    return dt if dt.tzinfo else dt.replace(tzinfo=datetime.timezone.utc)


def _load_promotion_state(db: Session, code: Optional[str] = None) -> Dict[str, Dict[str, Any]]:
    """Reconstructs current state of all promotions (or a single code) from append-only audit_logs."""
    rows = (
        db.query(AuditLog)
        .filter(
            AuditLog.action_type.in_(
                ["billing.promotion.created", "billing.promotion.revoked", "billing.promotion.redeemed"]
            )
        )
        .order_by(AuditLog.timestamp.asc())
        .all()
    )

    promos: Dict[str, Dict[str, Any]] = {}
    for row in rows:
        payload = row.event_payload if isinstance(row.event_payload, dict) else {}
        pcode = str(payload.get("code") or "").upper()
        if not pcode:
            continue
        if code and pcode != code:
            continue

        if row.action_type == "billing.promotion.created":
            promos[pcode] = {
                **payload,
                "code": pcode,
                "is_revoked": False,
                "revoked_at": None,
                "revoked_by": None,
                "redemptions": [],
            }
        elif row.action_type == "billing.promotion.revoked" and pcode in promos:
            promos[pcode]["is_revoked"] = True
            promos[pcode]["revoked_at"] = payload.get("revoked_at")
            promos[pcode]["revoked_by"] = payload.get("revoked_by")
        elif row.action_type == "billing.promotion.redeemed" and pcode in promos:
            promos[pcode]["redemptions"].append(payload)

    return promos


def create_promotion(
    db: Session,
    *,
    actor_id: str,
    code: str,
    title: str,
    campaign_type: str = "CUSTOM",
    discount_type: str = "PERCENT",
    discount_value: Decimal,
    eligible_packages: Optional[List[str]] = None,
    restricted_tenant_id: Optional[str] = None,
    min_purchase_bdt: Decimal = Decimal("0.00"),
    max_redemptions: Optional[int] = None,
    max_per_tenant: int = 1,
    stackable: bool = False,
    starts_at: Optional[datetime.datetime] = None,
    ends_at: Optional[datetime.datetime] = None,
) -> Dict[str, Any]:
    clean_code = normalize_promo_code(code)
    camp = (campaign_type or "CUSTOM").strip().upper()
    if camp not in VALID_CAMPAIGN_TYPES:
        raise ValueError(f"Unsupported campaign_type '{camp}'.")

    dtype = (discount_type or "PERCENT").strip().upper()
    if dtype not in VALID_DISCOUNT_TYPES:
        raise ValueError(f"Unsupported discount_type '{dtype}'.")

    dval = _d(discount_value)
    if dval < Decimal("0.00"):
        raise ValueError("discount_value cannot be negative.")
    if dtype == "PERCENT" and dval > Decimal("100.00"):
        raise ValueError("Percentage discount cannot exceed 100%.")

    min_amt = _d(min_purchase_bdt)
    if min_amt < Decimal("0.00"):
        raise ValueError("min_purchase_bdt cannot be negative.")

    if max_redemptions is not None and max_redemptions < 1:
        raise ValueError("max_redemptions must be >= 1.")
    if max_per_tenant < 1:
        raise ValueError("max_per_tenant must be >= 1.")

    existing = _load_promotion_state(db, clean_code)
    if clean_code in existing and not existing[clean_code].get("is_revoked"):
        raise ValueError(f"Active promotion code '{clean_code}' already exists.")

    now = datetime.datetime.now(datetime.timezone.utc)
    payload = {
        "code": clean_code,
        "title": title.strip()[:160],
        "campaign_type": camp,
        "discount_type": dtype,
        "discount_value": str(dval),
        "eligible_packages": [p.strip() for p in (eligible_packages or []) if p and p.strip()],
        "restricted_tenant_id": str(restricted_tenant_id).strip() if restricted_tenant_id else None,
        "min_purchase_bdt": str(min_amt),
        "max_redemptions": max_redemptions,
        "max_per_tenant": max_per_tenant,
        "stackable": bool(stackable),
        "starts_at": (starts_at.isoformat() if starts_at else now.isoformat()),
        "ends_at": (ends_at.isoformat() if ends_at else None),
        "created_by": str(actor_id),
        "created_at": now.isoformat(),
    }

    db.add(
        AuditLog(
            tenant_id=PLATFORM_OWNER_DEFAULT_TENANT_ID,
            actor_id=str(actor_id),
            action_type="billing.promotion.created",
            target_entity=clean_code,
            event_payload=payload,
            risk_level="LOW",
        )
    )
    db.commit()
    return {**payload, "is_revoked": False, "redemption_count": 0}


def revoke_promotion(db: Session, *, actor_id: str, code: str, reason: str = "") -> Dict[str, Any]:
    clean_code = normalize_promo_code(code)
    existing = _load_promotion_state(db, clean_code)
    if clean_code not in existing:
        raise LookupError(f"Promotion '{clean_code}' not found.")
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    db.add(
        AuditLog(
            tenant_id=PLATFORM_OWNER_DEFAULT_TENANT_ID,
            actor_id=str(actor_id),
            action_type="billing.promotion.revoked",
            target_entity=clean_code,
            event_payload={
                "code": clean_code,
                "revoked_by": str(actor_id),
                "revoked_at": now,
                "reason": (reason or "").strip()[:300],
            },
            risk_level="MEDIUM",
        )
    )
    db.commit()
    return {"code": clean_code, "is_revoked": True, "revoked_at": now}


def list_promotions(db: Session) -> List[Dict[str, Any]]:
    state = _load_promotion_state(db)
    out = []
    for p in state.values():
        redemptions = p.get("redemptions", [])
        out.append({
            **{k: v for k, v in p.items() if k != "redemptions"},
            "redemption_count": len(redemptions),
            "redemptions": redemptions[-20:],
        })
    return sorted(out, key=lambda x: x.get("created_at") or "", reverse=True)


def evaluate_promotion(
    db: Session,
    *,
    code: str,
    package_key: str,
    original_price_bdt: Decimal,
    tenant_id: Optional[str] = None,
    now: Optional[datetime.datetime] = None,
) -> Dict[str, Any]:
    """
    Validates a promotion/voucher and computes exact server-side Decimal pricing.
    Raises ValueError on any rule violation (expired, revoked, tenant mismatch, cap reached, etc.).
    """
    clean_code = normalize_promo_code(code)
    orig = _d(original_price_bdt)
    if orig < Decimal("0.00"):
        raise ValueError("original_price_bdt must be non-negative.")

    state = _load_promotion_state(db, clean_code)
    promo = state.get(clean_code)
    if not promo:
        raise LookupError("Promotion code not found.")

    if promo.get("is_revoked"):
        raise ValueError("Promotion code has been revoked.")

    now_dt = now or datetime.datetime.now(datetime.timezone.utc)
    starts = _parse_iso(promo.get("starts_at"))
    ends = _parse_iso(promo.get("ends_at"))
    if starts and now_dt < starts:
        raise ValueError("Promotion is not yet active.")
    if ends and now_dt > ends:
        raise ValueError("Promotion has expired.")

    restricted = promo.get("restricted_tenant_id")
    if restricted and str(tenant_id or "") != str(restricted):
        raise PermissionError("This voucher is restricted to a different institution.")

    eligible = promo.get("eligible_packages") or []
    if eligible and package_key not in eligible:
        raise ValueError(f"Promotion is not eligible for package '{package_key}'.")

    min_purchase = _d(promo.get("min_purchase_bdt") or "0.00")
    if orig < min_purchase:
        raise ValueError(f"Minimum purchase of {min_purchase} BDT is required.")

    redemptions = promo.get("redemptions", [])
    max_redemptions = promo.get("max_redemptions")
    if max_redemptions is not None and len(redemptions) >= int(max_redemptions):
        raise ValueError("Promotion usage limit has been reached.")

    if tenant_id:
        tenant_uses = sum(1 for r in redemptions if str(r.get("tenant_id")) == str(tenant_id))
        if tenant_uses >= int(promo.get("max_per_tenant") or 1):
            raise ValueError("This institution has already reached the redemption limit for this code.")

    dtype = promo["discount_type"]
    dval = _d(promo["discount_value"])
    if dtype == "PERCENT":
        discount_bdt = ((orig * dval) / Decimal("100.00")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        final_bdt = max(Decimal("0.00"), orig - discount_bdt).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    elif dtype == "FIXED_BDT":
        discount_bdt = min(orig, dval).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        final_bdt = max(Decimal("0.00"), orig - discount_bdt).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    else:  # CUSTOM_PRICE_BDT
        final_bdt = min(orig, dval).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        discount_bdt = max(Decimal("0.00"), orig - final_bdt).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    return {
        "valid": True,
        "code": clean_code,
        "title": promo["title"],
        "campaign_type": promo["campaign_type"],
        "package_key": package_key,
        "currency": "BDT",
        "original_price_bdt": str(orig),
        "discount_type": dtype,
        "discount_value": str(dval),
        "discount_amount_bdt": str(discount_bdt),
        "final_payable_bdt": str(final_bdt),
        "stackable": bool(promo.get("stackable", False)),
        "rule_snapshot": {
            "code": clean_code,
            "campaign_type": promo["campaign_type"],
            "discount_type": dtype,
            "discount_value": str(dval),
            "restricted_tenant_id": restricted,
            "starts_at": promo.get("starts_at"),
            "ends_at": promo.get("ends_at"),
        },
    }


def redeem_promotion(
    db: Session,
    *,
    actor_id: str,
    tenant_id: str,
    code: str,
    package_key: str,
    original_price_bdt: Decimal,
    idempotency_key: str,
    now: Optional[datetime.datetime] = None,
) -> Dict[str, Any]:
    """
    Atomically and idempotently redeems a promotion/voucher under a per-code lock.
    Replaying the same `idempotency_key` returns the original redemption snapshot.
    """
    clean_code = normalize_promo_code(code)
    idem = (idempotency_key or "").strip()
    if len(idem) < 6:
        raise ValueError("idempotency_key must be at least 6 characters.")

    with _lock_for_code(clean_code):
        # 1. Check idempotency first
        state = _load_promotion_state(db, clean_code)
        promo = state.get(clean_code)
        if promo:
            for existing_redemption in promo.get("redemptions", []):
                if existing_redemption.get("idempotency_key") == idem:
                    return {**existing_redemption, "idempotent_replay": True}

        # 2. Evaluate all rules against fresh state
        quote = evaluate_promotion(
            db,
            code=clean_code,
            package_key=package_key,
            original_price_bdt=original_price_bdt,
            tenant_id=str(tenant_id),
            now=now,
        )

        now_iso = (now or datetime.datetime.now(datetime.timezone.utc)).isoformat()
        redemption_record = {
            "code": clean_code,
            "tenant_id": str(tenant_id),
            "actor_id": str(actor_id),
            "idempotency_key": idem,
            "package_key": package_key,
            "original_price_bdt": quote["original_price_bdt"],
            "discount_amount_bdt": quote["discount_amount_bdt"],
            "final_payable_bdt": quote["final_payable_bdt"],
            "rule_snapshot": quote["rule_snapshot"],
            "redeemed_at": now_iso,
        }

        db.add(
            AuditLog(
                tenant_id=str(tenant_id),
                actor_id=str(actor_id),
                action_type="billing.promotion.redeemed",
                target_entity=clean_code,
                event_payload=redemption_record,
                risk_level="LOW",
            )
        )
        db.add(
            BillingAuditLog(
                tenant_id=str(tenant_id),
                actor_id=str(actor_id),
                action="PROMOTION_REDEEMED",
                old_state={"original_price_bdt": quote["original_price_bdt"]},
                new_state={
                    "code": clean_code,
                    "discount_amount_bdt": quote["discount_amount_bdt"],
                    "final_payable_bdt": quote["final_payable_bdt"],
                },
                reason=f"Redeemed promotion {clean_code} for package {package_key}",
            )
        )
        db.commit()
        return {**redemption_record, "idempotent_replay": False}
