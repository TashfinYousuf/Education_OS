# backend/app/services/admission_fee_engine.py
"""
Authoritative Decimal-Based Admission & Fee Quote Engine.

Supports:
- Configurable class, medium (Bangla | English), session, fee components, and discount rules.
- Mutually exclusive discounts: online application discount (e.g. 40%) REPLACES the standard
  discount (e.g. 30%); they are NEVER stacked.
- Explicit separation of Academic & Admission Program charges from regular school admission charges.
- Immutable fee quote snapshots persisted in admission_applications.documents_metadata and
  admission_receipts.receipt_payload.
- Never invents missing fee amounts: unconfigured components remain explicitly None / 0.00.
"""
from __future__ import annotations

import datetime
import secrets
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional

TWO_PLACES = Decimal("0.01")


def _d(val: Any) -> Decimal:
    if val is None or val == "":
        return Decimal("0.00")
    return Decimal(str(val)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


# Canonical alias normalization for Bangladesh primary/pre-primary classes
_CLASS_ALIASES: Dict[str, str] = {
    "play": "Play Group",
    "play group": "Play Group",
    "playgroup": "Play Group",
    "nursery": "Nursery",
    "kg": "KG",
    "kindergarten": "KG",
    "class 1": "Standard I",
    "standard 1": "Standard I",
    "standard i": "Standard I",
    "class 2": "Standard II",
    "standard 2": "Standard II",
    "standard ii": "Standard II",
    "class 3": "Standard III",
    "standard 3": "Standard III",
    "standard iii": "Standard III",
    "class 4": "Standard IV",
    "standard 4": "Standard IV",
    "standard iv": "Standard IV",
    "class 5": "Standard V",
    "standard 5": "Standard V",
    "standard v": "Standard V",
}

_EARLY_YEARS = {"Play Group", "Nursery", "KG"}
_PRIMARY_STANDARD = {"Standard I", "Standard II", "Standard III", "Standard IV", "Standard V"}

# Authoritative Kids Shine International School 2026-27 prospectus fee configuration.
# Used ONLY when explicitly seeded/configured on the KSIS tenant — NEVER hardcoded for other tenants.
KSIS_PROSPECTUS_FEE_CONFIG_2026_27: Dict[str, Any] = {
    "academic_year": "2026-27",
    "currency": "BDT",
    "mediums": ["Bangla", "English"],
    "classes": [
        "Play Group",
        "Nursery",
        "KG",
        "Standard I",
        "Standard II",
        "Standard III",
        "Standard IV",
        "Standard V",
    ],
    "components": {
        "admission_readmission": {"label": "Admission / Readmission Fee", "Bangla": "2500.00", "English": "4500.00"},
        "registration": {"label": "Registration Fee", "Bangla": "1500.00", "English": "2500.00"},
        "development": {"label": "Development Fee", "Bangla": "2500.00", "English": "2500.00"},
        "session_play_to_kg": {"label": "Session Fee (Play Group - KG)", "Bangla": "700.00", "English": "1200.00"},
        "session_std_1_to_5": {"label": "Session Fee (Standard I - V)", "Bangla": "800.00", "English": "1500.00"},
    },
    "discounts": {
        "standard_discount_enabled": True,
        "standard_discount_pct": "30.00",
        "online_discount_enabled": True,
        "online_discount_pct": "40.00",
        # Online discount replaces standard discount; never stacked
        "mutually_exclusive": True,
        "eligible_components": [
            "admission_readmission",
            "registration",
            "development",
            "session_play_to_kg",
            "session_std_1_to_5",
        ],
    },
    # Strictly separated from regular admission charges (left empty unless tenant configures exact amounts)
    "academic_program_charges": [],
}


def normalize_class_label(class_name: str) -> str:
    clean = " ".join((class_name or "").strip().split())
    return _CLASS_ALIASES.get(clean.lower(), clean)


def normalize_medium(medium: Optional[str]) -> str:
    m = (medium or "Bangla").strip().lower()
    if m.startswith("eng"):
        return "English"
    return "Bangla"


def extract_fee_matrix_from_session(
    session_class_fees: Optional[Dict[str, Any]],
    website_admission_sections: Optional[Dict[str, Any]] = None,
) -> Optional[Dict[str, Any]]:
    """
    Locates the structured fee matrix from tenant-configured AdmissionSession.class_fees
    or WebsiteConfig.admission_sections. Never invents defaults if unconfigured.
    """
    if isinstance(session_class_fees, dict) and isinstance(session_class_fees.get("fee_matrix"), dict):
        return session_class_fees["fee_matrix"]
    if isinstance(website_admission_sections, dict) and isinstance(website_admission_sections.get("fee_matrix"), dict):
        return website_admission_sections["fee_matrix"]
    return None


def calculate_admission_fee_quote(
    *,
    fee_matrix: Dict[str, Any],
    academic_year: str,
    class_name: str,
    medium: str = "Bangla",
    channel: str = "OFFICE",
    include_academic_programs: bool = False,
) -> Dict[str, Any]:
    """
    Computes an immutable, Decimal-exact admission fee quote snapshot.

    Discount rule (non-negotiable):
    - ONLINE channel with online_discount_enabled=True applies online_discount_pct (e.g. 40%).
    - Otherwise, if standard_discount_enabled=True applies standard_discount_pct (e.g. 30%).
    - The two discounts are MUTUALLY EXCLUSIVE and NEVER stacked.
    - Academic & Admission Program charges are returned in a separate list/subtotal
      and excluded from regular admission discount unless explicitly configured.
    """
    norm_class = normalize_class_label(class_name)
    norm_medium = normalize_medium(medium)
    norm_channel = (channel or "OFFICE").strip().upper()
    if norm_channel not in {"ONLINE", "OFFICE"}:
        norm_channel = "OFFICE"

    components = fee_matrix.get("components") if isinstance(fee_matrix.get("components"), dict) else {}
    discounts = fee_matrix.get("discounts") if isinstance(fee_matrix.get("discounts"), dict) else {}

    line_items: List[Dict[str, Any]] = []
    missing_components: List[str] = []

    def _add_component(key: str):
        spec = components.get(key)
        if not isinstance(spec, dict) or norm_medium not in spec or spec.get(norm_medium) in (None, ""):
            missing_components.append(key)
            return
        amt = _d(spec.get(norm_medium))
        line_items.append({
            "key": key,
            "label": str(spec.get("label") or key),
            "medium": norm_medium,
            "amount": str(amt),
            "discount_eligible": key in set(discounts.get("eligible_components") or list(components.keys())),
        })

    _add_component("admission_readmission")
    _add_component("registration")
    _add_component("development")
    if norm_class in _EARLY_YEARS:
        _add_component("session_play_to_kg")
    elif norm_class in _PRIMARY_STANDARD:
        _add_component("session_std_1_to_5")
    else:
        # Unknown band: check if a class-specific component exists
        custom_key = f"session_{norm_class.lower().replace(' ', '_')}"
        if custom_key in components:
            _add_component(custom_key)

    gross_total = sum((_d(item["amount"]) for item in line_items), Decimal("0.00")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    eligible_subtotal = sum(
        (_d(item["amount"]) for item in line_items if item["discount_eligible"]),
        Decimal("0.00"),
    ).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    standard_enabled = bool(discounts.get("standard_discount_enabled", False))
    online_enabled = bool(discounts.get("online_discount_enabled", False))
    standard_pct = _d(discounts.get("standard_discount_pct", "0.00"))
    online_pct = _d(discounts.get("online_discount_pct", "0.00"))

    # Mutually exclusive discount selection — NEVER stack!
    if norm_channel == "ONLINE" and online_enabled and online_pct > Decimal("0.00"):
        discount_type = "ONLINE_APPLICATION_DISCOUNT"
        discount_pct = online_pct
    elif standard_enabled and standard_pct > Decimal("0.00"):
        discount_type = "STANDARD_DISCOUNT"
        discount_pct = standard_pct
    else:
        discount_type = "NONE"
        discount_pct = Decimal("0.00")

    discount_amount = (
        (eligible_subtotal * discount_pct) / Decimal("100.00")
    ).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    net_total = max(Decimal("0.00"), gross_total - discount_amount).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    # Separate Academic & Admission Program charges (never mixed with regular admission fee)
    raw_programs = fee_matrix.get("academic_program_charges") if isinstance(fee_matrix.get("academic_program_charges"), list) else []
    academic_program_charges: List[Dict[str, Any]] = []
    program_total = Decimal("0.00")
    if include_academic_programs:
        for p in raw_programs:
            if not isinstance(p, dict) or p.get("amount") in (None, ""):
                continue
            p_amt = _d(p.get("amount"))
            program_total += p_amt
            academic_program_charges.append({
                "key": str(p.get("key") or "program"),
                "label": str(p.get("label") or "Academic Program"),
                "amount": str(p_amt),
                "separate_from_admission": True,
            })

    now = datetime.datetime.now(datetime.timezone.utc)
    return {
        "quote_id": f"QT-{academic_year}-{secrets.token_hex(4).upper()}",
        "quoted_at": now.isoformat(),
        "academic_year": academic_year,
        "class_name": norm_class,
        "medium": norm_medium,
        "channel": norm_channel,
        "currency": str(fee_matrix.get("currency") or "BDT"),
        "line_items": line_items,
        "missing_components": missing_components,
        "gross_total": str(gross_total),
        "eligible_subtotal": str(eligible_subtotal),
        "discount_type": discount_type,
        "discount_pct": str(discount_pct),
        "discount_amount": str(discount_amount),
        "discounts_stacked": False,
        "net_total": str(net_total),
        "academic_program_charges": academic_program_charges,
        "academic_program_total": str(program_total.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)),
        "source": "tenant_session_config",
        "immutable_snapshot": True,
    }
