import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Dict, List
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_tenant_id, get_db, require_roles
from app.core.database import get_db as get_global_db
from app.core.db_utils import optional_count, optional_query
from app.models.admission import AdmissionApplication
from app.models.attendance import AttendanceEvent
from app.models.billing import BillingInvoice
from app.models.finance import Invoice
from app.models.notification import NotificationOutbox
from app.models.student import Student
from app.models.subscription import InstitutionSubscription
from app.models.subscription_payment import SubscriptionPayment
from app.models.tenant import Tenant
from app.models.users import Teacher

router = APIRouter()

DHAKA_TZ = ZoneInfo("Asia/Dhaka")
ATTENDANCE_WINDOW_DAYS = 30


def _dhaka_date_window(days: int = ATTENDANCE_WINDOW_DAYS):
    """Returns (start_date_dhaka, end_date_dhaka, start_utc, end_utc) for Asia/Dhaka."""
    now_dhaka = datetime.now(DHAKA_TZ)
    end_date = now_dhaka.date()
    start_date = end_date - timedelta(days=days - 1)
    start_dhaka_dt = datetime(start_date.year, start_date.month, start_date.day, 0, 0, 0, tzinfo=DHAKA_TZ)
    end_dhaka_dt = datetime(end_date.year, end_date.month, end_date.day, 23, 59, 59, 999999, tzinfo=DHAKA_TZ)
    return start_date, end_date, start_dhaka_dt.astimezone(timezone.utc), end_dhaka_dt.astimezone(timezone.utc)


class AttendanceBreakdown(BaseModel):
    total_events: int = 0
    present_count: int = 0
    late_count: int = 0
    absent_count: int = 0
    excused_count: int = 0
    rate_percent: float = 0.0
    empty_state: bool = True


class AdmissionsSummary(BaseModel):
    total_applications: int = 0
    pending_review: int = 0
    payment_under_review: int = 0
    approved: int = 0
    enrolled: int = 0


class FinanceSummary(BaseModel):
    total_billed: float = 0.0
    total_collected: float = 0.0
    outstanding_balance: float = 0.0
    currency: str = "BDT"
    invoice_count: int = 0
    empty_state: bool = True


class AnalyticsMetadata(BaseModel):
    tenant_id: str
    timezone: str = "Asia/Dhaka"
    time_range: Dict[str, Any] = Field(default_factory=dict)
    source_tables: List[str] = Field(default_factory=list)
    aggregation_logic: Dict[str, str] = Field(default_factory=dict)
    authorization_policy: str = ""
    degraded: List[str] = Field(default_factory=list)


class AnalyticsOverview(BaseModel):
    total_students: int
    total_teachers: int
    attendance_rate: float
    predictive_insight: str
    action_required: str
    # Additive source-backed fields
    predictive_enabled: bool = False
    empty_state: bool = False
    attendance_breakdown: AttendanceBreakdown = Field(default_factory=AttendanceBreakdown)
    admissions_summary: AdmissionsSummary = Field(default_factory=AdmissionsSummary)
    finance_summary: FinanceSummary = Field(default_factory=FinanceSummary)
    metadata: AnalyticsMetadata


class PlatformAnalyticsOverview(BaseModel):
    total_tenants: int
    active_tenants: int
    inactive_tenants: int
    active_subscriptions: int
    trialing_subscriptions: int
    suspended_subscriptions: int
    total_active_students: int
    total_teachers: int
    admission_funnel: AdmissionsSummary
    verified_billing_revenue_bdt: float
    verified_invoice_count: int
    pending_subscription_payments: int
    email_outbox_health: Dict[str, int]
    empty_state: bool = False
    metadata: Dict[str, Any] = Field(default_factory=dict)


@router.get("/overview", response_model=AnalyticsOverview)
def get_dashboard_analytics(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(
        require_roles(["admin", "superadmin", "principal", "teacher", "accountant", "finance_officer"])
    ),
):
    """
    Source-backed tenant analytics hub.
    Every metric is strictly filtered by verified tenant_id and reports exact source tables,
    Asia/Dhaka time range, aggregation logic, empty-state status, and degraded sections.
    Simulated predictive modeling is explicitly disabled.
    """
    tid = str(tenant_id)
    degraded: List[str] = []
    start_date, end_date, start_utc, end_utc = _dhaka_date_window(ATTENDANCE_WINDOW_DAYS)

    try:
        tid_uuid = uuid.UUID(tid)
    except (ValueError, TypeError):
        tid_uuid = None

    total_students = optional_count(
        db,
        Student,
        Student.tenant_id == tid,
        Student.status == "Active",
        label="students_active_count",
        failures=degraded,
        tenant_id=tid,
    )
    total_teachers = (
        optional_count(
            db,
            Teacher,
            Teacher.tenant_id == tid_uuid,
            label="teachers_count",
            failures=degraded,
            tenant_id=tid,
        )
        if tid_uuid is not None
        else 0
    )

    def _attendance_counts() -> Dict[str, int]:
        rows = (
            db.query(AttendanceEvent.status, func.count(AttendanceEvent.id))
            .filter(
                AttendanceEvent.tenant_id == tid,
                AttendanceEvent.check_in_time >= start_utc,
                AttendanceEvent.check_in_time <= end_utc,
            )
            .group_by(AttendanceEvent.status)
            .all()
        )
        counts: Dict[str, int] = {}
        for status_val, cnt in rows:
            key = str(status_val or "").strip().lower()
            counts[key] = counts.get(key, 0) + int(cnt or 0)
        return counts

    att_counts = optional_query(
        db,
        _attendance_counts,
        default={},
        label="attendance_events_30d",
        failures=degraded,
        tenant_id=tid,
    )
    present_count = att_counts.get("present", 0)
    late_count = att_counts.get("late", 0)
    absent_count = att_counts.get("absent", 0)
    excused_count = att_counts.get("excused", 0)
    total_events = sum(att_counts.values())
    if total_events > 0:
        attendance_rate = round(((present_count + late_count) / total_events) * 100.0, 2)
        att_empty = False
    else:
        attendance_rate = 0.0
        att_empty = True

    total_apps = optional_count(
        db,
        AdmissionApplication,
        AdmissionApplication.tenant_id == tid,
        label="admissions_total",
        failures=degraded,
        tenant_id=tid,
    )
    pending_review = optional_count(
        db,
        AdmissionApplication,
        AdmissionApplication.tenant_id == tid,
        AdmissionApplication.status.in_(["SUBMITTED", "UNDER_REVIEW"]),
        label="admissions_pending_review",
        failures=degraded,
        tenant_id=tid,
    )
    payment_under_review = optional_count(
        db,
        AdmissionApplication,
        AdmissionApplication.tenant_id == tid,
        (
            (AdmissionApplication.payment_status == "UNDER_REVIEW")
            | (AdmissionApplication.final_fee_payment_status == "UNDER_REVIEW")
        ),
        label="admissions_payment_under_review",
        failures=degraded,
        tenant_id=tid,
    )
    approved_apps = optional_count(
        db,
        AdmissionApplication,
        AdmissionApplication.tenant_id == tid,
        AdmissionApplication.status == "APPROVED",
        label="admissions_approved",
        failures=degraded,
        tenant_id=tid,
    )
    enrolled_apps = optional_count(
        db,
        AdmissionApplication,
        AdmissionApplication.tenant_id == tid,
        AdmissionApplication.status == "ENROLLED",
        label="admissions_enrolled",
        failures=degraded,
        tenant_id=tid,
    )

    def _finance_totals() -> Dict[str, Any]:
        row = (
            db.query(
                func.count(Invoice.id),
                func.coalesce(func.sum(Invoice.total_amount), 0),
                func.coalesce(func.sum(Invoice.paid_amount), 0),
            )
            .filter(
                Invoice.tenant_id == tid,
                Invoice.status != "CANCELLED",
            )
            .first()
        )
        if not row:
            return {"count": 0, "billed": Decimal("0.00"), "collected": Decimal("0.00")}
        return {
            "count": int(row[0] or 0),
            "billed": Decimal(str(row[1] or 0)),
            "collected": Decimal(str(row[2] or 0)),
        }

    fin = optional_query(
        db,
        _finance_totals,
        default={"count": 0, "billed": Decimal("0.00"), "collected": Decimal("0.00")},
        label="finance_invoices_summary",
        failures=degraded,
        tenant_id=tid,
    )
    billed_val = float(fin["billed"])
    collected_val = float(fin["collected"])
    outstanding_val = round(max(0.0, billed_val - collected_val), 2)

    actions: List[str] = []
    if payment_under_review > 0:
        actions.append(f"Review {payment_under_review} admission payment submission(s) awaiting verification.")
    if pending_review > 0:
        actions.append(f"Review {pending_review} admission application(s) in submitted/under-review state.")
    if total_students > 0 and att_empty:
        actions.append("Record daily attendance events to generate verified 30-day attendance metrics.")
    action_required = " ".join(actions) if actions else "No immediate automated actions required."

    is_empty = (
        total_students == 0
        and total_teachers == 0
        and total_events == 0
        and total_apps == 0
        and fin["count"] == 0
    )

    return AnalyticsOverview(
        total_students=total_students,
        total_teachers=total_teachers,
        attendance_rate=attendance_rate,
        predictive_enabled=False,
        predictive_insight=(
            "Predictive attendance modeling is disabled until validated on historical "
            "institution attendance records. Displaying verified database metrics only."
        ),
        action_required=action_required,
        empty_state=is_empty,
        attendance_breakdown=AttendanceBreakdown(
            total_events=total_events,
            present_count=present_count,
            late_count=late_count,
            absent_count=absent_count,
            excused_count=excused_count,
            rate_percent=attendance_rate,
            empty_state=att_empty,
        ),
        admissions_summary=AdmissionsSummary(
            total_applications=total_apps,
            pending_review=pending_review,
            payment_under_review=payment_under_review,
            approved=approved_apps,
            enrolled=enrolled_apps,
        ),
        finance_summary=FinanceSummary(
            total_billed=round(billed_val, 2),
            total_collected=round(collected_val, 2),
            outstanding_balance=outstanding_val,
            currency="BDT",
            invoice_count=fin["count"],
            empty_state=(fin["count"] == 0),
        ),
        metadata=AnalyticsMetadata(
            tenant_id=tid,
            timezone="Asia/Dhaka",
            time_range={
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "start_utc": start_utc.isoformat(),
                "end_utc": end_utc.isoformat(),
                "days": ATTENDANCE_WINDOW_DAYS,
            },
            source_tables=[
                "students",
                "teachers",
                "attendance_events",
                "admission_applications",
                "invoices",
            ],
            aggregation_logic={
                "total_students": "COUNT(*) FROM students WHERE tenant_id = :tid AND status = 'Active'",
                "total_teachers": "COUNT(*) FROM teachers WHERE tenant_id = :tid",
                "attendance_rate": "(Present + Late) / total attendance_events * 100 over last 30 Asia/Dhaka days",
                "admissions_summary": "COUNT(*) grouped by status/payment_status on admission_applications WHERE tenant_id = :tid",
                "finance_summary": "SUM(total_amount), SUM(paid_amount) on non-cancelled invoices WHERE tenant_id = :tid",
            },
            authorization_policy="authenticated_staff_tenant_scoped",
            degraded=degraded,
        ),
    )


@router.get("/platform/overview", response_model=PlatformAnalyticsOverview)
def get_platform_analytics_overview(
    db: Session = Depends(get_global_db),
    claims: dict = Depends(require_roles(["superadmin"])),
):
    """
    Platform-owner-only aggregated analytics.
    Reads strictly from authoritative database tables without exposing any student/guardian PII.
    """
    degraded: List[str] = []
    start_date, end_date, start_utc, end_utc = _dhaka_date_window(ATTENDANCE_WINDOW_DAYS)

    total_tenants = optional_count(db, Tenant, label="tenants_total", failures=degraded)
    active_tenants = optional_count(
        db, Tenant, Tenant.is_active == True, label="tenants_active", failures=degraded
    )
    inactive_tenants = max(0, total_tenants - active_tenants)

    active_subs = optional_count(
        db,
        InstitutionSubscription,
        InstitutionSubscription.subscription_status == "ACTIVE",
        label="subscriptions_active",
        failures=degraded,
    )
    trialing_subs = optional_count(
        db,
        InstitutionSubscription,
        InstitutionSubscription.subscription_status == "TRIALING",
        label="subscriptions_trialing",
        failures=degraded,
    )
    suspended_subs = optional_count(
        db,
        InstitutionSubscription,
        InstitutionSubscription.subscription_status.in_(["SUSPENDED", "CANCELLED", "EXPIRED"]),
        label="subscriptions_suspended",
        failures=degraded,
    )

    total_active_students = optional_count(
        db, Student, Student.status == "Active", label="platform_students_active", failures=degraded
    )
    total_teachers = optional_count(db, Teacher, label="platform_teachers", failures=degraded)

    adm_total = optional_count(db, AdmissionApplication, label="platform_admissions_total", failures=degraded)
    adm_pending = optional_count(
        db,
        AdmissionApplication,
        AdmissionApplication.status.in_(["SUBMITTED", "UNDER_REVIEW"]),
        label="platform_admissions_pending",
        failures=degraded,
    )
    adm_pay_review = optional_count(
        db,
        AdmissionApplication,
        (
            (AdmissionApplication.payment_status == "UNDER_REVIEW")
            | (AdmissionApplication.final_fee_payment_status == "UNDER_REVIEW")
        ),
        label="platform_admissions_payment_review",
        failures=degraded,
    )
    adm_approved = optional_count(
        db,
        AdmissionApplication,
        AdmissionApplication.status == "APPROVED",
        label="platform_admissions_approved",
        failures=degraded,
    )
    adm_enrolled = optional_count(
        db,
        AdmissionApplication,
        AdmissionApplication.status == "ENROLLED",
        label="platform_admissions_enrolled",
        failures=degraded,
    )

    def _verified_billing_revenue() -> Dict[str, Any]:
        inv_row = (
            db.query(func.count(BillingInvoice.id), func.coalesce(func.sum(BillingInvoice.amount), 0))
            .filter(BillingInvoice.status == "PAID")
            .first()
        )
        inv_count = int(inv_row[0] or 0) if inv_row else 0
        inv_sum = Decimal(str(inv_row[1] or 0)) if inv_row else Decimal("0.00")
        if inv_count > 0:
            return {"count": inv_count, "revenue": float(inv_sum)}

        pmt_row = (
            db.query(func.count(SubscriptionPayment.id), func.coalesce(func.sum(SubscriptionPayment.amount), 0))
            .filter(SubscriptionPayment.status.in_(["PAID", "VERIFIED"]))
            .first()
        )
        return {
            "count": int(pmt_row[0] or 0) if pmt_row else 0,
            "revenue": float(Decimal(str(pmt_row[1] or 0))) if pmt_row else 0.0,
        }

    billing_rev = optional_query(
        db,
        _verified_billing_revenue,
        default={"count": 0, "revenue": 0.0},
        label="platform_verified_revenue",
        failures=degraded,
    )
    pending_sub_pmts = optional_count(
        db,
        SubscriptionPayment,
        SubscriptionPayment.status.in_(["PENDING", "SUBMITTED"]),
        label="platform_pending_subscription_payments",
        failures=degraded,
    )

    def _outbox_health() -> Dict[str, int]:
        rows = (
            db.query(NotificationOutbox.status, func.count(NotificationOutbox.id))
            .filter(NotificationOutbox.channel == "EMAIL")
            .group_by(NotificationOutbox.status)
            .all()
        )
        counts = {"SENT": 0, "PENDING": 0, "FAILED": 0, "DEAD_LETTER": 0}
        for st, cnt in rows:
            key = str(st or "").upper()
            counts[key] = counts.get(key, 0) + int(cnt or 0)
        return counts

    email_health = optional_query(
        db,
        _outbox_health,
        default={"SENT": 0, "PENDING": 0, "FAILED": 0, "DEAD_LETTER": 0},
        label="platform_email_outbox_health",
        failures=degraded,
    )

    return PlatformAnalyticsOverview(
        total_tenants=total_tenants,
        active_tenants=active_tenants,
        inactive_tenants=inactive_tenants,
        active_subscriptions=active_subs,
        trialing_subscriptions=trialing_subs,
        suspended_subscriptions=suspended_subs,
        total_active_students=total_active_students,
        total_teachers=total_teachers,
        admission_funnel=AdmissionsSummary(
            total_applications=adm_total,
            pending_review=adm_pending,
            payment_under_review=adm_pay_review,
            approved=adm_approved,
            enrolled=adm_enrolled,
        ),
        verified_billing_revenue_bdt=round(billing_rev["revenue"], 2),
        verified_invoice_count=billing_rev["count"],
        pending_subscription_payments=pending_sub_pmts,
        email_outbox_health=email_health,
        empty_state=(total_tenants == 0),
        metadata={
            "timezone": "Asia/Dhaka",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "reference_window": {
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "start_utc": start_utc.isoformat(),
                "end_utc": end_utc.isoformat(),
            },
            "source_tables": [
                "tenants",
                "institution_subscriptions",
                "students",
                "teachers",
                "admission_applications",
                "billing_invoices",
                "subscription_payments",
                "notification_outbox",
            ],
            "aggregation_logic": {
                "verified_billing_revenue_bdt": "SUM(amount) FROM billing_invoices WHERE status='PAID' (fallback: subscription_payments WHERE status IN ('PAID','VERIFIED'))",
                "admission_funnel": "Cross-tenant aggregate counts only; zero PII exposed.",
            },
            "authorization_policy": "superadmin_only",
            "degraded": degraded,
        },
    )
