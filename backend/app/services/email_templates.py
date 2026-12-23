# backend/app/services/email_templates.py
"""
Sanitized Email Template Registry & Category Classifier for EducationOS.

All templates enforce:
- HTML entity escaping (html.escape) on all dynamic fields to prevent HTML/XSS injection.
- Header injection checks on subjects.
- Strict category-to-sender identity mapping (SECURITY -> security@educationosbd.com, etc.).
- Plain-text fallback generation for accessibility and deliverability.
"""
from __future__ import annotations

import html
import os
from dataclasses import dataclass, field, replace
from typing import Any, Callable, Dict, Optional

from app.services.email_providers import (
    EmailCategory,
    prevent_header_injection,
    resolve_reply_to_for_category,
    resolve_sender_for_category,
)


@dataclass(frozen=True)
class RenderedEmailTemplate:
    template_key: str
    category: EmailCategory
    from_email: str
    subject: str
    html_body: str
    text_body: str
    reply_to: Optional[str] = None
    resend_alias: Optional[str] = None
    template_variables: Dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class TemplateSpec:
    key: str
    category: EmailCategory
    renderer: Callable[[Dict[str, Any]], RenderedEmailTemplate]


def _esc(val: Any, default: str = "") -> str:
    if val is None:
        return html.escape(default, quote=True)
    return html.escape(str(val), quote=True)


def _safe_url(url_or_path: Any) -> str:
    raw = str(url_or_path or "").strip()
    base = (os.getenv("APP_PUBLIC_URL") or "https://educationos.vercel.app").rstrip("/")
    if not raw:
        return base
    if raw.startswith("/"):
        return f"{base}{raw}"
    lower = raw.lower()
    if lower.startswith("https://") or lower.startswith("http://"):
        return raw
    return base


def _wrap_html(
    title: str,
    badge_text: str,
    badge_color: str,
    body_html: str,
    footer_extra: str = "",
) -> str:
    safe_title = _esc(title)
    safe_badge = _esc(badge_text)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>{safe_title}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:14px;border:1px solid #e5e7eb;overflow:hidden;">
          <tr>
            <td style="padding:22px 28px;background:#0f172a;color:#ffffff;">
              <span style="font-size:18px;font-weight:700;letter-spacing:-0.01em;">EducationOS</span>
              <span style="float:right;font-size:11px;font-weight:700;text-transform:uppercase;padding:4px 10px;border-radius:999px;background:{badge_color};color:#ffffff;">{safe_badge}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:15px;line-height:1.6;color:#1f2937;">
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#f9fafb;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;line-height:1.5;">
              <div>Sent securely by EducationOS &bull; educationosbd.com &bull; Asia/Dhaka</div>
              {footer_extra}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _render_account_invitation(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "EducationOS Institution"
    role = (ctx.get("role") or "Member").title()
    recipient_name = ctx.get("recipient_name") or "User"
    activation_url = _safe_url(ctx.get("activation_url") or "/activate")
    expires_hours = int(ctx.get("expires_hours") or 72)

    subject = prevent_header_injection(f"Activate your {role} account at {school}", "subject")
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Hello {_esc(recipient_name)},</h2>"
        f"<p>You have been invited to join <strong>{_esc(school)}</strong> as a <strong>{_esc(role)}</strong> on EducationOS.</p>"
        f"<p style='margin:22px 0;'><a href='{_esc(activation_url)}' style='display:inline-block;padding:12px 22px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;border-radius:8px;'>Activate Account</a></p>"
        f"<p style='font-size:13px;color:#4b5563;'>This single-use activation link expires in {expires_hours} hours. If you were not expecting this invitation, you can safely ignore this message.</p>"
    )
    text = (
        f"Hello {recipient_name},\n\n"
        f"You have been invited to join {school} as a {role} on EducationOS.\n"
        f"Activate your account within {expires_hours} hours: {activation_url}\n"
    )
    return RenderedEmailTemplate(
        template_key="account_invitation",
        category=EmailCategory.TRANSACTIONAL,
        from_email=resolve_sender_for_category(EmailCategory.TRANSACTIONAL),
        subject=subject,
        html_body=_wrap_html(subject, "Invitation", "#2563eb", body),
        text_body=text,
    )


def _render_school_registration(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "Your Institution"
    admin_name = ctx.get("admin_name") or "Administrator"
    school_code = ctx.get("school_code") or "N/A"
    dashboard_url = _safe_url(ctx.get("dashboard_url") or "/dashboard")

    subject = prevent_header_injection(f"Welcome to EducationOS — {school} Registered", "subject")
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Welcome aboard, {_esc(admin_name)}!</h2>"
        f"<p><strong>{_esc(school)}</strong> has been provisioned on EducationOS with a 30-day free trial.</p>"
        f"<table style='width:100%;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;' cellpadding='6'>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Institution</td><td style='font-weight:600;'>{_esc(school)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#64748b;'>School Code</td><td style='font-family:monospace;font-weight:700;'>{_esc(school_code)}</td></tr>"
        f"</table>"
        f"<p style='margin:22px 0;'><a href='{_esc(dashboard_url)}' style='display:inline-block;padding:12px 22px;background:#059669;color:#ffffff;text-decoration:none;font-weight:600;border-radius:8px;'>Open School Dashboard</a></p>"
    )
    text = (
        f"Welcome aboard, {admin_name}!\n\n"
        f"{school} has been registered on EducationOS.\n"
        f"School Code: {school_code}\n"
        f"Dashboard: {dashboard_url}\n"
    )
    return RenderedEmailTemplate(
        template_key="school_registration_confirmation",
        category=EmailCategory.TRANSACTIONAL,
        from_email=resolve_sender_for_category(EmailCategory.TRANSACTIONAL),
        subject=subject,
        html_body=_wrap_html(subject, "Welcome", "#059669", body),
        text_body=text,
    )


def _render_teacher_invitation(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    ctx_copy = dict(ctx)
    ctx_copy["role"] = "Teacher"
    rendered = _render_account_invitation(ctx_copy)
    return RenderedEmailTemplate(
        template_key="teacher_invitation",
        category=rendered.category,
        from_email=rendered.from_email,
        subject=rendered.subject,
        html_body=rendered.html_body,
        text_body=rendered.text_body,
    )


def _render_student_invitation(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "EducationOS Institution"
    student_name = ctx.get("student_name") or ctx.get("recipient_name") or "Student"
    role = (ctx.get("role") or "Student").title()
    admission_no = ctx.get("admission_number") or ctx.get("username") or ""
    activation_url = _safe_url(ctx.get("activation_url") or "/activate")

    subject = prevent_header_injection(f"{school} — Activate Student Portal Access", "subject")
    adm_row = (
        f"<p style='font-size:13px;color:#374151;'>Portal Username / Admission ID: <strong style='font-family:monospace;'>{_esc(admission_no)}</strong></p>"
        if admission_no else ""
    )
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Student Portal Invitation</h2>"
        f"<p>A <strong>{_esc(role)}</strong> portal account has been prepared for <strong>{_esc(student_name)}</strong> at <strong>{_esc(school)}</strong>.</p>"
        f"{adm_row}"
        f"<p style='margin:22px 0;'><a href='{_esc(activation_url)}' style='display:inline-block;padding:12px 22px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;border-radius:8px;'>Set Password &amp; Activate</a></p>"
        f"<p style='font-size:13px;color:#4b5563;'>For account safety, this activation link is single-use and expires automatically.</p>"
    )
    text = (
        f"Student Portal Invitation — {school}\n\n"
        f"Portal Username: {admission_no}\n"
        f"Activate access: {activation_url}\n"
    )
    return RenderedEmailTemplate(
        template_key="student_invitation",
        category=EmailCategory.TRANSACTIONAL,
        from_email=resolve_sender_for_category(EmailCategory.TRANSACTIONAL),
        subject=subject,
        html_body=_wrap_html(subject, "Portal Access", "#2563eb", body),
        text_body=text,
    )


def _render_password_recovery(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    reset_url = _safe_url(ctx.get("reset_url") or "/reset-password")
    expires_min = int(ctx.get("expires_minutes") or 15)
    subject = prevent_header_injection("EducationOS Password Reset Instructions", "subject")
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Password Reset Request</h2>"
        f"<p>We received a request to reset your EducationOS password. Use the button below within {expires_min} minutes:</p>"
        f"<p style='margin:22px 0;'><a href='{_esc(reset_url)}' style='display:inline-block;padding:12px 22px;background:#dc2626;color:#ffffff;text-decoration:none;font-weight:600;border-radius:8px;'>Reset Password</a></p>"
        f"<p style='font-size:13px;color:#4b5563;'>If you did not request a password reset, no changes have been made to your account.</p>"
    )
    text = (
        f"A password reset was requested for your EducationOS account.\n"
        f"Use this link within {expires_min} minutes: {reset_url}\n"
    )
    return RenderedEmailTemplate(
        template_key="password_recovery",
        category=EmailCategory.SECURITY,
        from_email=resolve_sender_for_category(EmailCategory.SECURITY),
        subject=subject,
        html_body=_wrap_html(subject, "Security", "#dc2626", body),
        text_body=text,
    )


def _render_email_verification(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    otp_code = str(ctx.get("otp_code") or "")
    verify_url = _safe_url(ctx.get("verify_url") or "/verify-email")
    expires_min = int(ctx.get("expires_minutes") or 15)
    subject = prevent_header_injection("EducationOS Email Verification Code", "subject")
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Verify Your Email Address</h2>"
        f"<p>Enter the following 6-digit verification code within {expires_min} minutes:</p>"
        f"<div style='margin:18px 0;padding:14px 20px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;font-size:26px;font-weight:800;letter-spacing:0.25em;text-align:center;color:#0f172a;'>{_esc(otp_code)}</div>"
        f"<p style='font-size:13px;color:#4b5563;'>Or verify online at <a href='{_esc(verify_url)}'>{_esc(verify_url)}</a>.</p>"
    )
    text = (
        f"Your EducationOS verification code is {otp_code}. It expires in {expires_min} minutes.\n"
        f"Verify at: {verify_url}\n"
    )
    return RenderedEmailTemplate(
        template_key="email_verification",
        category=EmailCategory.SECURITY,
        from_email=resolve_sender_for_category(EmailCategory.SECURITY),
        subject=subject,
        html_body=_wrap_html(subject, "Verification", "#0284c7", body),
        text_body=text,
    )


def _render_security_alert(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    event_title = ctx.get("event_title") or "Account Security Update"
    event_detail = ctx.get("event_detail") or "A security-sensitive change occurred on your EducationOS account."
    occurred_at = ctx.get("occurred_at") or "Just now (Asia/Dhaka)"
    school = ctx.get("school_name") or "EducationOS"

    subject = prevent_header_injection(f"Security Alert: {event_title}", "subject")
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#991b1b;'>{_esc(event_title)}</h2>"
        f"<p>{_esc(event_detail)}</p>"
        f"<table style='width:100%;margin:16px 0;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px;' cellpadding='6'>"
        f"<tr><td style='font-size:13px;color:#7f1d1d;'>Organization</td><td style='font-weight:600;'>{_esc(school)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#7f1d1d;'>Timestamp</td><td>{_esc(occurred_at)}</td></tr>"
        f"</table>"
        f"<p style='font-size:13px;color:#4b5563;'>If you did not authorize this activity, contact your school administrator or security@educationosbd.com immediately.</p>"
    )
    text = (
        f"Security Alert: {event_title}\n"
        f"{event_detail}\n"
        f"Organization: {school}\n"
        f"Time: {occurred_at}\n"
    )
    return RenderedEmailTemplate(
        template_key="security_alert",
        category=EmailCategory.SECURITY,
        from_email=resolve_sender_for_category(EmailCategory.SECURITY),
        subject=subject,
        html_body=_wrap_html(subject, "Security Alert", "#dc2626", body),
        text_body=text,
    )


def _render_payment_receipt(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "EducationOS"
    invoice_no = ctx.get("invoice_number") or "N/A"
    trx_ref = ctx.get("transaction_reference") or "N/A"
    amount = ctx.get("amount") or "0.00"
    currency = ctx.get("currency") or "BDT"
    method = ctx.get("payment_method") or "VERIFIED"
    paid_at = ctx.get("paid_at") or "Confirmed"

    subject = prevent_header_injection(f"Payment Receipt — {invoice_no} ({school})", "subject")
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Payment Confirmed</h2>"
        f"<p>Thank you. Your payment for <strong>{_esc(school)}</strong> has been verified and recorded.</p>"
        f"<table style='width:100%;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;' cellpadding='6'>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Invoice / Receipt No</td><td style='font-family:monospace;font-weight:700;'>{_esc(invoice_no)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Transaction Reference</td><td style='font-family:monospace;'>{_esc(trx_ref)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Amount Paid</td><td style='font-weight:700;color:#059669;'>{_esc(currency)} {_esc(amount)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Payment Method</td><td>{_esc(method)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Confirmed At</td><td>{_esc(paid_at)}</td></tr>"
        f"</table>"
        f"<p style='font-size:13px;color:#4b5563;'>Your official PDF receipt/invoice is attached to this email.</p>"
    )
    text = (
        f"Payment Confirmed — {school}\n"
        f"Invoice/Receipt: {invoice_no}\n"
        f"Transaction Ref: {trx_ref}\n"
        f"Amount: {currency} {amount} ({method})\n"
        f"Confirmed At: {paid_at}\n"
    )
    return RenderedEmailTemplate(
        template_key="payment_receipt",
        category=EmailCategory.BILLING,
        from_email=resolve_sender_for_category(EmailCategory.BILLING),
        subject=subject,
        html_body=_wrap_html(subject, "Billing Receipt", "#059669", body),
        text_body=text,
    )


def _render_subscription_confirmation(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "Your Institution"
    plan_name = ctx.get("plan_name") or "EducationOS Plan"
    cycle = ctx.get("billing_cycle") or "monthly"
    valid_until = ctx.get("valid_until") or ""
    invoice_no = ctx.get("invoice_number") or "N/A"
    trx_ref = ctx.get("transaction_reference") or "N/A"
    amount = ctx.get("amount") or "0.00"
    currency = ctx.get("currency") or "BDT"

    subject = prevent_header_injection(f"Subscription Activated — {plan_name} ({invoice_no})", "subject")
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Subscription Active</h2>"
        f"<p><strong>{_esc(school)}</strong> is now active on <strong>{_esc(plan_name)}</strong> ({_esc(cycle)}).</p>"
        f"<table style='width:100%;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;' cellpadding='6'>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Invoice Number</td><td style='font-family:monospace;font-weight:700;'>{_esc(invoice_no)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Transaction Reference</td><td style='font-family:monospace;'>{_esc(trx_ref)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Total Paid</td><td style='font-weight:700;color:#059669;'>{_esc(currency)} {_esc(amount)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Active Until</td><td>{_esc(valid_until)}</td></tr>"
        f"</table>"
        f"<p style='font-size:13px;color:#4b5563;'>Your official tax/subscription invoice PDF is attached.</p>"
    )
    text = (
        f"Subscription Activated — {school}\n"
        f"Plan: {plan_name} ({cycle})\n"
        f"Invoice: {invoice_no} | Trx: {trx_ref}\n"
        f"Paid: {currency} {amount}\n"
        f"Valid Until: {valid_until}\n"
    )
    return RenderedEmailTemplate(
        template_key="subscription_confirmation",
        category=EmailCategory.BILLING,
        from_email=resolve_sender_for_category(EmailCategory.BILLING),
        subject=subject,
        html_body=_wrap_html(subject, "Subscription", "#059669", body),
        text_body=text,
    )


def _render_invoice_notification(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "EducationOS"
    invoice_no = ctx.get("invoice_number") or "N/A"
    amount = ctx.get("amount") or "0.00"
    currency = ctx.get("currency") or "BDT"
    due_date = ctx.get("due_date") or "Upon receipt"
    billing_url = _safe_url(ctx.get("billing_url") or "/dashboard/finance")

    subject = prevent_header_injection(f"Invoice Issued — {invoice_no} ({school})", "subject")
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Official Invoice {_esc(invoice_no)}</h2>"
        f"<p>An invoice has been issued for <strong>{_esc(school)}</strong>.</p>"
        f"<table style='width:100%;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;' cellpadding='6'>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Invoice Number</td><td style='font-family:monospace;font-weight:700;'>{_esc(invoice_no)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Amount</td><td style='font-weight:700;'>{_esc(currency)} {_esc(amount)}</td></tr>"
        f"<tr><td style='font-size:13px;color:#64748b;'>Due Date</td><td>{_esc(due_date)}</td></tr>"
        f"</table>"
        f"<p style='margin:22px 0;'><a href='{_esc(billing_url)}' style='display:inline-block;padding:12px 22px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;border-radius:8px;'>View Billing Ledger</a></p>"
    )
    text = (
        f"Official Invoice {invoice_no} — {school}\n"
        f"Amount: {currency} {amount}\n"
        f"Due Date: {due_date}\n"
        f"Ledger: {billing_url}\n"
    )
    return RenderedEmailTemplate(
        template_key="invoice_notification",
        category=EmailCategory.BILLING,
        from_email=resolve_sender_for_category(EmailCategory.BILLING),
        subject=subject,
        html_body=_wrap_html(subject, "Invoice", "#2563eb", body),
        text_body=text,
    )


def _render_payment_reminder(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "EducationOS Institution"
    invoice_no = ctx.get("invoice_number") or "Subscription Renewal"
    amount = ctx.get("amount") or ""
    currency = ctx.get("currency") or "BDT"
    due_info = ctx.get("due_info") or "Action required to maintain uninterrupted access."
    pay_url = _safe_url(ctx.get("billing_url") or "/dashboard/settings")

    subject = prevent_header_injection(f"Payment Reminder — {school} ({invoice_no})", "subject")
    amt_line = f"<p>Outstanding Balance: <strong>{_esc(currency)} {_esc(amount)}</strong></p>" if amount else ""
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#b45309;'>Payment Reminder</h2>"
        f"<p>This is a reminder for <strong>{_esc(school)}</strong> regarding <strong>{_esc(invoice_no)}</strong>.</p>"
        f"{amt_line}"
        f"<p>{_esc(due_info)}</p>"
        f"<p style='margin:22px 0;'><a href='{_esc(pay_url)}' style='display:inline-block;padding:12px 22px;background:#d97706;color:#ffffff;text-decoration:none;font-weight:600;border-radius:8px;'>Complete Payment</a></p>"
    )
    text = (
        f"Payment Reminder — {school}\n"
        f"Reference: {invoice_no}\n"
        f"{due_info}\n"
        f"Complete payment: {pay_url}\n"
    )
    return RenderedEmailTemplate(
        template_key="payment_reminder",
        category=EmailCategory.BILLING,
        from_email=resolve_sender_for_category(EmailCategory.BILLING),
        subject=subject,
        html_body=_wrap_html(subject, "Payment Due", "#d97706", body),
        text_body=text,
    )


def _render_promotional_offer(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    headline = ctx.get("headline") or "EducationOS Updates & Institutional Offers"
    message_text = ctx.get("message") or ""
    cta_label = ctx.get("cta_label") or "Explore EducationOS"
    cta_url = _safe_url(ctx.get("cta_url") or "/pricing")
    unsubscribe_url = _safe_url(ctx.get("unsubscribe_url") or "/api/v1/email/unsubscribe")
    topic_name = ctx.get("topic_name") or "EducationOS Offers & Updates"

    subject = prevent_header_injection(str(ctx.get("subject") or headline), "subject")
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>{_esc(headline)}</h2>"
        f"<p>{_esc(message_text)}</p>"
        f"<p style='margin:22px 0;'><a href='{_esc(cta_url)}' style='display:inline-block;padding:12px 22px;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;border-radius:8px;'>{_esc(cta_label)}</a></p>"
    )
    footer_extra = (
        f"<div style='margin-top:6px;'>Subscribed topic: <strong>{_esc(topic_name)}</strong> &bull; "
        f"<a href='{_esc(unsubscribe_url)}' style='color:#4f46e5;text-decoration:underline;'>Unsubscribe in one click</a></div>"
    )
    text = (
        f"{headline}\n\n"
        f"{message_text}\n\n"
        f"{cta_label}: {cta_url}\n\n"
        f"Unsubscribe from {topic_name}: {unsubscribe_url}\n"
    )
    return RenderedEmailTemplate(
        template_key="promotional_offer",
        category=EmailCategory.PROMOTIONAL,
        from_email=resolve_sender_for_category(EmailCategory.PROMOTIONAL),
        subject=subject,
        html_body=_wrap_html(subject, "Offers & Updates", "#4f46e5", body, footer_extra=footer_extra),
        text_body=text,
    )


def _render_admission_inquiry_admin_alert(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "EducationOS Institution"
    lead_ref = ctx.get("lead_reference") or "LEAD"
    student_name = ctx.get("student_name") or "Applicant"
    guardian_name = ctx.get("guardian_name") or "Guardian"
    intended_class = ctx.get("intended_class") or "N/A"
    contact_number = ctx.get("contact_number") or "N/A"
    whatsapp_number = ctx.get("whatsapp_number") or "N/A"
    inquiry_message = ctx.get("inquiry_message") or "No additional note provided."
    dashboard_url = _safe_url(ctx.get("dashboard_url") or "/dashboard/website")

    subject = prevent_header_injection(
        f"New Admission Inquiry ({lead_ref}) — {intended_class} | {school}",
        "subject",
    )
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>New Admission Inquiry Received</h2>"
        f"<p>A parent/guardian submitted an inquiry on the public website for <strong>{_esc(school)}</strong>.</p>"
        f"<table role='presentation' cellspacing='0' cellpadding='6' style='width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:14px;'>"
        f"<tr><td><strong>Reference</strong></td><td>{_esc(lead_ref)}</td></tr>"
        f"<tr><td><strong>Student Name</strong></td><td>{_esc(student_name)}</td></tr>"
        f"<tr><td><strong>Intended Class</strong></td><td>{_esc(intended_class)}</td></tr>"
        f"<tr><td><strong>Guardian Name</strong></td><td>{_esc(guardian_name)}</td></tr>"
        f"<tr><td><strong>Mobile Number</strong></td><td>{_esc(contact_number)}</td></tr>"
        f"<tr><td><strong>WhatsApp Number</strong></td><td>{_esc(whatsapp_number)}</td></tr>"
        f"<tr><td><strong>Note</strong></td><td>{_esc(inquiry_message)}</td></tr>"
        f"</table>"
        f"<p style='margin:14px 0 0;font-size:13px;color:#475569;'>Pipeline stage: <strong>NEW</strong> (this is an inquiry, not a confirmed admission).</p>"
        f"<p style='margin:20px 0 0;'><a href='{_esc(dashboard_url)}' style='display:inline-block;padding:12px 22px;background:#0f6a4b;color:#ffffff;text-decoration:none;font-weight:600;border-radius:8px;'>Open Admission Leads CRM</a></p>"
    )
    text = (
        f"New Admission Inquiry — {school}\n"
        f"Reference: {lead_ref}\n"
        f"Student: {student_name}\n"
        f"Intended Class: {intended_class}\n"
        f"Guardian: {guardian_name}\n"
        f"Mobile: {contact_number}\n"
        f"WhatsApp: {whatsapp_number}\n"
        f"Note: {inquiry_message}\n"
        f"Open CRM: {dashboard_url}\n"
    )
    return RenderedEmailTemplate(
        template_key="admission_inquiry_admin_alert",
        category=EmailCategory.TRANSACTIONAL,
        from_email=resolve_sender_for_category(EmailCategory.TRANSACTIONAL),
        subject=subject,
        html_body=_wrap_html(subject, "Admission Lead", "#0f6a4b", body),
        text_body=text,
    )


def _render_admission_provisional_receipt(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "EducationOS Institution"
    app_no = ctx.get("application_number") or "N/A"
    receipt_no = ctx.get("provisional_receipt_number") or "PROVISIONAL"
    student_name = ctx.get("student_name") or "Student"
    class_name = ctx.get("class_name") or "N/A"
    academic_year = ctx.get("academic_year") or ""
    guardian_name = ctx.get("guardian_name") or "Guardian"

    subject = prevent_header_injection(
        f"Provisional Admission Receipt ({receipt_no}) — {school}",
        "subject",
    )
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Application Received — Provisional Receipt</h2>"
        f"<p>Dear {_esc(guardian_name)}, we received the admission application for <strong>{_esc(student_name)}</strong> at <strong>{_esc(school)}</strong>.</p>"
        f"<table role='presentation' cellspacing='0' cellpadding='6' style='width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:14px;'>"
        f"<tr><td><strong>Provisional Receipt</strong></td><td style='font-family:monospace;font-weight:700;'>{_esc(receipt_no)}</td></tr>"
        f"<tr><td><strong>Application Reference</strong></td><td style='font-family:monospace;font-weight:700;'>{_esc(app_no)}</td></tr>"
        f"<tr><td><strong>Student Name</strong></td><td>{_esc(student_name)}</td></tr>"
        f"<tr><td><strong>Applying Class</strong></td><td>{_esc(class_name)} ({_esc(academic_year)})</td></tr>"
        f"<tr><td><strong>Status</strong></td><td>Pending Payment &amp; Office Verification</td></tr>"
        f"</table>"
        f"<p style='margin:14px 0 0;font-size:13px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:10px;'>"
        f"<strong>Important:</strong> This is a provisional receipt confirming application submission only. Admission is NOT finalized until payment and documents are verified and approved by the school office.</p>"
    )
    text = (
        f"Provisional Admission Receipt — {school}\n"
        f"Provisional Receipt: {receipt_no}\n"
        f"Application Reference: {app_no}\n"
        f"Student: {student_name}\n"
        f"Class: {class_name} ({academic_year})\n"
        f"Status: Pending Payment & Office Verification\n\n"
        f"Important: This is a provisional receipt only. Admission is NOT finalized until verified and approved by the school.\n"
    )
    return RenderedEmailTemplate(
        template_key="admission_provisional_receipt",
        category=EmailCategory.TRANSACTIONAL,
        from_email=resolve_sender_for_category(EmailCategory.TRANSACTIONAL),
        subject=subject,
        html_body=_wrap_html(subject, "Provisional Receipt", "#d97706", body),
        text_body=text,
    )


def _render_admission_payment_verified(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "EducationOS Institution"
    app_no = ctx.get("application_number") or "N/A"
    receipt_no = ctx.get("receipt_number") or "N/A"
    amount = ctx.get("amount") or "0.00"
    currency = ctx.get("currency") or "BDT"
    payment_method = ctx.get("payment_method") or "Office Counter"
    guardian_name = ctx.get("guardian_name") or "Guardian"

    subject = prevent_header_injection(
        f"Admission Payment Verified ({receipt_no}) — {school}",
        "subject",
    )
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Admission Payment Verified</h2>"
        f"<p>Dear {_esc(guardian_name)}, your admission payment for <strong>{_esc(school)}</strong> has been verified by the institution.</p>"
        f"<table role='presentation' cellspacing='0' cellpadding='6' style='width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:14px;'>"
        f"<tr><td><strong>Receipt Number</strong></td><td style='font-family:monospace;font-weight:700;'>{_esc(receipt_no)}</td></tr>"
        f"<tr><td><strong>Application Reference</strong></td><td style='font-family:monospace;'>{_esc(app_no)}</td></tr>"
        f"<tr><td><strong>Verified Amount</strong></td><td>{_esc(currency)} {_esc(amount)}</td></tr>"
        f"<tr><td><strong>Payment Method</strong></td><td>{_esc(payment_method)}</td></tr>"
        f"</table>"
    )
    text = (
        f"Admission Payment Verified — {school}\n"
        f"Receipt Number: {receipt_no}\n"
        f"Application Reference: {app_no}\n"
        f"Amount: {currency} {amount}\n"
        f"Payment Method: {payment_method}\n"
    )
    return RenderedEmailTemplate(
        template_key="admission_payment_verified",
        category=EmailCategory.BILLING,
        from_email=resolve_sender_for_category(EmailCategory.BILLING),
        subject=subject,
        html_body=_wrap_html(subject, "Payment Verified", "#059669", body),
        text_body=text,
    )


def _render_admission_enrollment_confirmed(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    school = ctx.get("school_name") or "EducationOS Institution"
    student_name = ctx.get("student_name") or "Student"
    admission_no = ctx.get("admission_number") or "N/A"
    class_name = ctx.get("class_name") or "N/A"
    section = ctx.get("section") or "A"
    final_receipt_no = ctx.get("final_receipt_number") or "N/A"
    guardian_name = ctx.get("guardian_name") or "Guardian"

    subject = prevent_header_injection(
        f"Enrollment Confirmed ({admission_no}) — {school}",
        "subject",
    )
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>Official Enrollment Confirmed</h2>"
        f"<p>Dear {_esc(guardian_name)}, <strong>{_esc(student_name)}</strong> has been officially enrolled at <strong>{_esc(school)}</strong>.</p>"
        f"<table role='presentation' cellspacing='0' cellpadding='6' style='width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:14px;'>"
        f"<tr><td><strong>Admission Number</strong></td><td style='font-family:monospace;font-weight:700;'>{_esc(admission_no)}</td></tr>"
        f"<tr><td><strong>Class / Section</strong></td><td>{_esc(class_name)} — {_esc(section)}</td></tr>"
        f"<tr><td><strong>Final Receipt</strong></td><td style='font-family:monospace;'>{_esc(final_receipt_no)}</td></tr>"
        f"</table>"
    )
    text = (
        f"Official Enrollment Confirmed — {school}\n"
        f"Student: {student_name}\n"
        f"Admission Number: {admission_no}\n"
        f"Class / Section: {class_name} - {section}\n"
        f"Final Receipt: {final_receipt_no}\n"
    )
    return RenderedEmailTemplate(
        template_key="admission_enrollment_confirmed",
        category=EmailCategory.TRANSACTIONAL,
        from_email=resolve_sender_for_category(EmailCategory.TRANSACTIONAL),
        subject=subject,
        html_body=_wrap_html(subject, "Enrolled", "#059669", body),
        text_body=text,
    )


def _render_platform_owner_critical_alert(ctx: Dict[str, Any]) -> RenderedEmailTemplate:
    severity = str(ctx.get("severity") or "IMPORTANT").upper()
    event_type = ctx.get("event_type") or "platform.alert"
    title = ctx.get("title") or "Important Platform Alert"
    detail = ctx.get("detail") or ""
    tenant_id = ctx.get("tenant_id") or "platform"
    timestamp_dhaka = ctx.get("timestamp_dhaka") or ""
    badge_color = "#dc2626" if severity == "CRITICAL" else "#d97706"

    subject = prevent_header_injection(
        f"[{severity}] EducationOS Alert: {title}",
        "subject",
    )
    body = (
        f"<h2 style='margin:0 0 12px;font-size:20px;color:#0f172a;'>{_esc(title)}</h2>"
        f"<table role='presentation' cellspacing='0' cellpadding='6' style='width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:14px;'>"
        f"<tr><td><strong>Severity</strong></td><td>{_esc(severity)}</td></tr>"
        f"<tr><td><strong>Event Type</strong></td><td style='font-family:monospace;'>{_esc(event_type)}</td></tr>"
        f"<tr><td><strong>Scope / Tenant</strong></td><td style='font-family:monospace;'>{_esc(tenant_id)}</td></tr>"
        f"<tr><td><strong>Time (Asia/Dhaka)</strong></td><td>{_esc(timestamp_dhaka)}</td></tr>"
        f"</table>"
        f"<p style='margin:16px 0 0;white-space:pre-wrap;color:#1f2937;'>{_esc(detail)}</p>"
        f"<p style='margin:16px 0 0;font-size:12px;color:#64748b;'>Primary owner support identity: admin@educationosbd.com &bull; +8801705587837</p>"
    )
    text = (
        f"[{severity}] EducationOS Alert: {title}\n"
        f"Event: {event_type}\n"
        f"Tenant: {tenant_id}\n"
        f"Time (Asia/Dhaka): {timestamp_dhaka}\n\n"
        f"{detail}\n"
    )
    return RenderedEmailTemplate(
        template_key="platform_owner_critical_alert",
        category=EmailCategory.SECURITY,
        from_email=resolve_sender_for_category(EmailCategory.SECURITY),
        subject=subject,
        html_body=_wrap_html(subject, severity, badge_color, body),
        text_body=text,
    )


TEMPLATE_REGISTRY: Dict[str, TemplateSpec] = {
    "account_invitation": TemplateSpec("account_invitation", EmailCategory.TRANSACTIONAL, _render_account_invitation),
    "school_registration_confirmation": TemplateSpec("school_registration_confirmation", EmailCategory.TRANSACTIONAL, _render_school_registration),
    "teacher_invitation": TemplateSpec("teacher_invitation", EmailCategory.TRANSACTIONAL, _render_teacher_invitation),
    "student_invitation": TemplateSpec("student_invitation", EmailCategory.TRANSACTIONAL, _render_student_invitation),
    "admission_inquiry_admin_alert": TemplateSpec("admission_inquiry_admin_alert", EmailCategory.TRANSACTIONAL, _render_admission_inquiry_admin_alert),
    "admission_provisional_receipt": TemplateSpec("admission_provisional_receipt", EmailCategory.TRANSACTIONAL, _render_admission_provisional_receipt),
    "admission_payment_verified": TemplateSpec("admission_payment_verified", EmailCategory.BILLING, _render_admission_payment_verified),
    "admission_enrollment_confirmed": TemplateSpec("admission_enrollment_confirmed", EmailCategory.TRANSACTIONAL, _render_admission_enrollment_confirmed),
    "platform_owner_critical_alert": TemplateSpec("platform_owner_critical_alert", EmailCategory.SECURITY, _render_platform_owner_critical_alert),
    "password_recovery": TemplateSpec("password_recovery", EmailCategory.SECURITY, _render_password_recovery),
    "email_verification": TemplateSpec("email_verification", EmailCategory.SECURITY, _render_email_verification),
    "security_alert": TemplateSpec("security_alert", EmailCategory.SECURITY, _render_security_alert),
    "payment_receipt": TemplateSpec("payment_receipt", EmailCategory.BILLING, _render_payment_receipt),
    "subscription_confirmation": TemplateSpec("subscription_confirmation", EmailCategory.BILLING, _render_subscription_confirmation),
    "invoice_notification": TemplateSpec("invoice_notification", EmailCategory.BILLING, _render_invoice_notification),
    "payment_reminder": TemplateSpec("payment_reminder", EmailCategory.BILLING, _render_payment_reminder),
    "promotional_offer": TemplateSpec("promotional_offer", EmailCategory.PROMOTIONAL, _render_promotional_offer),
}


RESEND_ALIAS_MAP: Dict[str, Optional[str]] = {
    "school_registration_confirmation": "school-registration-confirmation",
    "account_invitation": "account-invitation",
    "teacher_invitation": "account-invitation",
    "student_invitation": "account-invitation",
    "admission_inquiry_admin_alert": None,
    "admission_provisional_receipt": None,
    "admission_payment_verified": None,
    "admission_enrollment_confirmed": None,
    "platform_owner_critical_alert": None,
    "payment_receipt": "payment-receipt",
    "subscription_confirmation": "subscription-invoice",
    "invoice_notification": "subscription-invoice",
    "payment_reminder": "payment-reminder",
    "security_alert": "security-alert",
    "promotional_offer": "product-update-offers",
    "password_recovery": None,
    "email_verification": None,
}

_RESERVED_RESEND_VAR_KEYS = frozenset({
    "FIRST_NAME", "LAST_NAME", "EMAIL", "RESEND_UNSUBSCRIBE_URL", "contact", "this",
})


def _build_resend_variables(template_key: str, ctx: Dict[str, Any]) -> Dict[str, Any]:
    app_url = (os.getenv("APP_PUBLIC_URL") or "https://www.educationosbd.com").rstrip("/")
    variables: Dict[str, Any] = {
        "app_url": app_url,
        "support_email": "admin@educationosbd.com",
        "admin_email": "admin@educationosbd.com",
    }
    url_keys = {"activation_url", "dashboard_url", "billing_url", "cta_url", "unsubscribe_url"}
    for k, v in ctx.items():
        if v is None or k in _RESERVED_RESEND_VAR_KEYS:
            continue
        clean_key = str(k).strip()
        if clean_key in url_keys:
            variables[clean_key] = _safe_url(v)
        elif isinstance(v, (int, float)):
            variables[clean_key] = v
        else:
            variables[clean_key] = str(v)

    if template_key in ("account_invitation", "teacher_invitation", "student_invitation"):
        variables.setdefault("activation_url", _safe_url(ctx.get("activation_url") or "/activate"))
        variables.setdefault("school_name", str(ctx.get("school_name") or "EducationOS Institution"))
        variables.setdefault("role", str(ctx.get("role") or "Member").title())
        variables.setdefault("expires_hours", int(ctx.get("expires_hours") or 72))
    elif template_key == "school_registration_confirmation":
        variables.setdefault("dashboard_url", _safe_url(ctx.get("dashboard_url") or "/dashboard"))
        variables.setdefault("school_name", str(ctx.get("school_name") or "Your Institution"))
        variables.setdefault("school_code", str(ctx.get("school_code") or "N/A"))
    elif template_key == "promotional_offer":
        variables.setdefault("topic_name", str(ctx.get("topic_name") or "EducationOS Offers & Updates"))
        variables.setdefault("unsubscribe_url", _safe_url(ctx.get("unsubscribe_url") or "/api/v1/email/unsubscribe"))
    return variables


def render_email_template(template_key: str, context: Optional[Dict[str, Any]] = None) -> RenderedEmailTemplate:
    spec = TEMPLATE_REGISTRY.get(template_key)
    if not spec:
        raise ValueError(f"Unknown email template '{template_key}'.")
    ctx = context or {}
    rendered = spec.renderer(ctx)
    explicit_reply_to = ctx.get("reply_to")
    reply_to = (
        prevent_header_injection(str(explicit_reply_to), "reply_to")
        if explicit_reply_to
        else resolve_reply_to_for_category(rendered.category)
    )
    return replace(
        rendered,
        reply_to=reply_to,
        resend_alias=RESEND_ALIAS_MAP.get(template_key),
        template_variables=_build_resend_variables(template_key, ctx),
    )


def list_registered_templates() -> Dict[str, Dict[str, Any]]:
    return {
        key: {
            "category": spec.category.value,
            "resend_alias": RESEND_ALIAS_MAP.get(key),
            "from_email": resolve_sender_for_category(spec.category),
            "reply_to": resolve_reply_to_for_category(spec.category),
        }
        for key, spec in TEMPLATE_REGISTRY.items()
    }

