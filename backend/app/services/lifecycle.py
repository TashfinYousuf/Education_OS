# backend/app/services/lifecycle.py
"""
Central Enterprise Lifecycle Management Service for EducationOS.
Manages:
1. User Deactivation, Soft-Deletion, Anonymization (GDPR/privacy-preserving), and Permanent Deletion.
2. Tenant Deactivation, Archival, and Permanent Cascading Deletion.
3. Dependency Mapping & Resolution (Zero foreign-key constraint violations).
4. Immutable Financial and Audit Trail Preservation.
"""
import uuid
import datetime
import logging
from typing import Dict, Any, Optional
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.models.tenant import User, Tenant, Role
from app.models.users import Teacher
from app.models.guardian import Guardian, GuardianStudentLink
from app.models.student import Student
from app.models.audit import AuditLog
from app.models.finance import Invoice, FeePayment
from app.models.academic import AcademicSession, ClassModel
from app.models.curriculum import CurriculumDocument, CurriculumChunk
from app.models.admission import AdmissionApplication
from app.models.domain import TenantDomain
from app.models.storage import UploadedAsset
from app.models.subscription import InstitutionSubscription
from app.models.website import (
    AdmissionLead,
    MarksDistribution,
    SchoolEvent,
    WebsiteConfig,
    WebsiteContentRevision,
    WebsiteExamSchedule,
    WebsiteFeeStructure,
    WebsiteGalleryAlbum,
    WebsiteGalleryItem,
    WebsiteLeadershipMember,
    WebsiteSyncEvent,
)
from app.models.workspace import WorkspaceMembership

logger = logging.getLogger("educationos.lifecycle")

TENANT_LIFECYCLE_STATES = (
    "PROVISIONING",
    "ACTIVE",
    "PAST_DUE",
    "SUSPENDED",
    "ARCHIVED",
    "RESTORED",
    "OFFBOARDING",
    "PERMANENTLY_DELETED",
)

SUPPORTED_INSTITUTION_TYPES = (
    "school",
    "college",
    "university",
    "coaching_institute",
    "training_institution",
)


def _ensure_uuid(val: Any) -> Any:
    if isinstance(val, uuid.UUID):
        return val
    try:
        return uuid.UUID(str(val))
    except (ValueError, TypeError):
        return val


class LifecycleService:
    @staticmethod
    def get_user_dependencies(db: Session, tenant_id: str, user_id: uuid.UUID) -> Dict[str, Any]:
        """
        Inspects all records that reference this user across the database.
        Returns a structured dependency inventory.
        """
        uid = _ensure_uuid(user_id)
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)

        user = db.query(User).filter(User.id == uid, User.tenant_id == t_uuid).first()
        if not user:
            return {"error": "User not found", "found": False}

        teacher_count = db.query(func.count(Teacher.id)).filter(Teacher.user_id == uid).scalar() or 0
        guardian_count = db.query(func.count(Guardian.id)).filter(Guardian.user_id == uid).scalar() or 0
        student_count = db.query(func.count(Student.id)).filter(Student.user_id == uid).scalar() or 0
        audit_count = db.query(func.count(AuditLog.id)).filter(AuditLog.actor_id == str(uid)).scalar() or 0
        workspace_count = db.query(func.count(WorkspaceMembership.id)).filter(
            WorkspaceMembership.user_id == str(uid)
        ).scalar() or 0

        return {
            "found": True,
            "user_id": str(user.id),
            "email": user.email,
            "role": user.role,
            "is_active": user.is_active,
            "deleted_at": user.deleted_at.isoformat() if getattr(user, "deleted_at", None) else None,
            "dependencies": {
                "teacher_profiles": teacher_count,
                "guardian_profiles": guardian_count,
                "student_profiles": student_count,
                "audit_logs_authored": audit_count,
                "workspace_memberships": workspace_count,
            },
            "can_safely_soft_delete": True,
            "has_blocking_foreign_keys": teacher_count > 0,
            "recommended_action": "deactivate_or_soft_delete",
        }

    @staticmethod
    def deactivate_user(db: Session, tenant_id: str, user_id: uuid.UUID, actor_id: str) -> Dict[str, Any]:
        """
        Safely deactivates user account (prevents login, keeps all data intact).
        """
        uid = _ensure_uuid(user_id)
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)

        user = db.query(User).filter(User.id == uid, User.tenant_id == t_uuid).first()
        if not user:
            return {"success": False, "error": "User not found"}

        user.is_active = False
        db.add(AuditLog(
            tenant_id=tid_str,
            actor_id=str(actor_id),
            action_type="user.deactivated",
            target_entity=f"User {user.email} ({user.id})",
            event_payload={"user_id": str(user.id), "previous_state": "active", "new_state": "deactivated"},
            risk_level="Medium"
        ))
        db.commit()
        return {"success": True, "user_id": str(user.id), "status": "deactivated", "is_active": False}

    @staticmethod
    def reactivate_user(db: Session, tenant_id: str, user_id: uuid.UUID, actor_id: str) -> Dict[str, Any]:
        """
        Reactivates a deactivated user account.
        """
        uid = _ensure_uuid(user_id)
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)

        user = db.query(User).filter(User.id == uid, User.tenant_id == t_uuid).first()
        if not user:
            return {"success": False, "error": "User not found"}

        user.is_active = True
        user.deleted_at = None
        db.add(AuditLog(
            tenant_id=tid_str,
            actor_id=str(actor_id),
            action_type="user.reactivated",
            target_entity=f"User {user.email} ({user.id})",
            event_payload={"user_id": str(user.id), "status": "active"},
            risk_level="Medium"
        ))
        db.commit()
        return {"success": True, "user_id": str(user.id), "status": "active", "is_active": True}

    @staticmethod
    def soft_delete_user(db: Session, tenant_id: str, user_id: uuid.UUID, actor_id: str) -> Dict[str, Any]:
        """
        Performs soft deletion:
        Sets is_active=False and sets deleted_at timestamp.
        Cascades soft deletion to subordinate profiles while keeping audit trail intact.
        """
        uid = _ensure_uuid(user_id)
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)

        user = db.query(User).filter(User.id == uid, User.tenant_id == t_uuid).first()
        if not user:
            return {"success": False, "error": "User not found"}

        now = datetime.datetime.now(datetime.timezone.utc)
        user.is_active = False
        user.deleted_at = now

        # Soft delete linked Teacher profile
        teacher = db.query(Teacher).filter(Teacher.user_id == uid).first()
        if teacher:
            teacher.deleted_at = now

        # Soft delete linked Guardian profile
        guardian = db.query(Guardian).filter(Guardian.user_id == uid).first()
        if guardian:
            guardian.deleted_at = now

        db.add(AuditLog(
            tenant_id=tid_str,
            actor_id=str(actor_id),
            action_type="user.soft_deleted",
            target_entity=f"User {user.email} ({user.id})",
            event_payload={"user_id": str(user.id), "deleted_at": now.isoformat()},
            risk_level="High"
        ))
        db.commit()
        return {"success": True, "user_id": str(user.id), "status": "soft_deleted", "deleted_at": now.isoformat()}

    @staticmethod
    def anonymize_user(db: Session, tenant_id: str, user_id: uuid.UUID, actor_id: str) -> Dict[str, Any]:
        """
        GDPR/Privacy-compliant User Anonymization:
        Irreversibly scrubs PII (name, email, phone) while preserving the UUID primary key
        so historical audit logs, fee ledgers, and academic grades maintain referential integrity.
        """
        uid = _ensure_uuid(user_id)
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)

        user = db.query(User).filter(User.id == uid, User.tenant_id == t_uuid).first()
        if not user:
            return {"success": False, "error": "User not found"}

        hex_suffix = user.id.hex[:8]
        now = datetime.datetime.now(datetime.timezone.utc)
        user.email = f"anonymized_{hex_suffix}@educationos.internal"
        user.username = f"anon_{hex_suffix}"
        user.first_name = "Anonymized"
        user.last_name = "User"
        user.phone_number = None
        user.password_hash = "ANONYMIZED_REVOKED_ACCOUNT"
        user.is_active = False
        user.deleted_at = now

        # Also anonymize Teacher profile if present
        teacher = db.query(Teacher).filter(Teacher.user_id == uid).first()
        if teacher:
            teacher.first_name = "Anonymized"
            teacher.last_name = "Teacher"
            teacher.name_bn = None
            teacher.phone_number = None
            teacher.address = None
            teacher.emergency_contact = None
            teacher.deleted_at = now

        db.add(AuditLog(
            tenant_id=tid_str,
            actor_id=str(actor_id),
            action_type="user.anonymized",
            target_entity=f"User anonymized_{hex_suffix} ({user.id})",
            event_payload={"user_id": str(user.id), "anonymized_at": now.isoformat()},
            risk_level="High"
        ))
        db.commit()
        return {
            "success": True,
            "user_id": str(user.id),
            "status": "anonymized",
            "anonymized_email": user.email,
        }

    @staticmethod
    def delete_user_permanent(
        db: Session, tenant_id: str, user_id: uuid.UUID, actor_id: str, confirmed: bool = False
    ) -> Dict[str, Any]:
        """
        Permanently deletes a user from the database.
        Resolves all foreign-key dependencies explicitly:
        - Deletes or disassociates Teacher profile first.
        - Sets Guardian.user_id = None (SET NULL).
        - Sets Student.user_id = None (SET NULL).
        - Removes Workspace memberships.
        - Preserves AuditLogs (actor_id remains as historical string).
        """
        if not confirmed:
            return {
                "success": False,
                "error": "Permanent deletion requires explicit confirmation parameter 'confirmed=true'.",
            }

        uid = _ensure_uuid(user_id)
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)

        user = db.query(User).filter(User.id == uid, User.tenant_id == t_uuid).first()
        if not user:
            return {"success": False, "error": "User not found"}

        user_email = user.email

        # 1. Handle Teacher dependency (Delete teacher first to avoid FK constraint on users.id)
        teacher = db.query(Teacher).filter(Teacher.user_id == uid).first()
        if teacher:
            db.delete(teacher)
            db.flush()

        # 2. Handle Guardian dependency (SET NULL)
        guardians = db.query(Guardian).filter(Guardian.user_id == uid).all()
        for g in guardians:
            g.user_id = None

        # 3. Handle Student dependency (SET NULL)
        students = db.query(Student).filter(Student.user_id == uid).all()
        for s in students:
            s.user_id = None

        # 4. Remove workspace memberships
        db.query(WorkspaceMembership).filter(WorkspaceMembership.user_id == str(uid)).delete(synchronize_session=False)

        # 5. Delete User record
        db.delete(user)

        # 6. Record in immutable audit log
        db.add(AuditLog(
            tenant_id=tid_str,
            actor_id=str(actor_id),
            action_type="user.permanently_deleted",
            target_entity=f"User {user_email} ({user_id})",
            event_payload={"deleted_user_id": str(user_id), "user_email": user_email},
            risk_level="Critical"
        ))
        db.commit()
        return {"success": True, "user_id": str(user_id), "status": "permanently_deleted"}

    @staticmethod
    def get_tenant_dependencies(db: Session, tenant_id: str) -> Dict[str, Any]:
        """
        Comprehensive inventory of all records belonging to a tenant.
        """
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)

        tenant = db.query(Tenant).filter(Tenant.id == t_uuid).first()
        if not tenant:
            return {"error": "Tenant not found", "found": False}

        users_count = db.query(func.count(User.id)).filter(User.tenant_id == t_uuid).scalar() or 0
        students_count = db.query(func.count(Student.id)).filter(
            (Student.tenant_id == tid_str) | (Student.tenant_id == t_uuid)
        ).scalar() or 0
        teachers_count = db.query(func.count(Teacher.id)).filter(Teacher.tenant_id == t_uuid).scalar() or 0
        guardians_count = db.query(func.count(Guardian.id)).filter(
            (Guardian.tenant_id == tid_str) | (Guardian.tenant_id == t_uuid)
        ).scalar() or 0
        invoices_count = db.query(func.count(Invoice.id)).filter(Invoice.tenant_id == tid_str).scalar() or 0
        payments_count = db.query(func.count(FeePayment.id)).filter(FeePayment.tenant_id == tid_str).scalar() or 0
        sessions_count = db.query(func.count(AcademicSession.id)).filter(AcademicSession.tenant_id == t_uuid).scalar() or 0
        classes_count = db.query(func.count(ClassModel.id)).filter(ClassModel.tenant_id == t_uuid).scalar() or 0
        docs_count = db.query(func.count(CurriculumDocument.id)).filter(CurriculumDocument.tenant_id == tid_str).scalar() or 0
        audit_count = db.query(func.count(AuditLog.id)).filter(AuditLog.tenant_id == tid_str).scalar() or 0
        domains_rows = db.query(TenantDomain).filter(TenantDomain.tenant_id == t_uuid).all()
        wcfg = db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == tid_str).first()
        rev_count = db.query(func.count(WebsiteContentRevision.id)).filter(WebsiteContentRevision.tenant_id == tid_str).scalar() or 0
        album_count = db.query(func.count(WebsiteGalleryAlbum.id)).filter(WebsiteGalleryAlbum.tenant_id == tid_str).scalar() or 0
        leads_count = db.query(func.count(AdmissionLead.id)).filter(AdmissionLead.tenant_id == tid_str).scalar() or 0
        assets_count = db.query(func.count(UploadedAsset.id)).filter(UploadedAsset.tenant_id == tid_str).scalar() or 0
        storage_bytes = db.query(func.coalesce(func.sum(UploadedAsset.file_size_bytes), 0)).filter(UploadedAsset.tenant_id == tid_str).scalar() or 0

        sub = db.query(InstitutionSubscription).filter(InstitutionSubscription.tenant_id == tid_str).first()
        brand = dict((wcfg.brand_identity or {}) if wcfg else {})
        lifecycle_meta = dict(brand.get("lifecycle_meta") or {})
        lifecycle_status = lifecycle_meta.get("lifecycle_status") or (
            "ARCHIVED"
            if not tenant.is_active and tenant.deleted_at is not None
            else (sub.subscription_status if sub else "ACTIVE")
        )
        institution_type = brand.get("institution_type") or (
            sub.workspace_scope if sub and sub.workspace_scope in SUPPORTED_INSTITUTION_TYPES else "school"
        )

        return {
            "found": True,
            "tenant_id": str(tenant.id),
            "school_name": tenant.school_name,
            "domain": tenant.domain,
            "institution_type": institution_type,
            "lifecycle_status": lifecycle_status,
            "retention_until": lifecycle_meta.get("retention_until"),
            "is_active": getattr(tenant, "is_active", True),
            "deleted_at": tenant.deleted_at.isoformat() if getattr(tenant, "deleted_at", None) else None,
            "inventory": {
                "users": users_count,
                "students": students_count,
                "teachers": teachers_count,
                "guardians": guardians_count,
                "invoices": invoices_count,
                "fee_payments": payments_count,
                "academic_sessions": sessions_count,
                "classes": classes_count,
                "curriculum_documents": docs_count,
                "audit_logs": audit_count,
                "domains": len(domains_rows),
                "active_custom_domains": sum(1 for d in domains_rows if d.domain_type == "custom_domain" and d.status != "released"),
                "website_configured": bool(wcfg),
                "website_revisions": rev_count,
                "gallery_albums": album_count,
                "admission_leads": leads_count,
                "uploaded_assets": assets_count,
                "storage_bytes": int(storage_bytes),
            },
            "retention_policy_note": (
                "Website content, custom domain ownership, media assets, financial ledgers, "
                "and audit logs remain preserved during suspension and archival."
            ),
        }

    @staticmethod
    def transition_tenant_lifecycle(
        db: Session,
        tenant_id: str,
        target_state: str,
        actor_id: str,
        *,
        reason: Optional[str] = None,
        grace_days: int = 90,
        institution_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Transitions a tenant across the canonical non-destructive lifecycle:
        PROVISIONING | ACTIVE | PAST_DUE | SUSPENDED | ARCHIVED | RESTORED | OFFBOARDING
        Never deletes website content, domain ownership, media, or backups.
        """
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)
        clean_state = (target_state or "").strip().upper()
        if clean_state not in TENANT_LIFECYCLE_STATES or clean_state == "PERMANENTLY_DELETED":
            return {"success": False, "error": f"Unsupported lifecycle state '{target_state}' for transition."}

        tenant = db.query(Tenant).filter(Tenant.id == t_uuid).first()
        if not tenant:
            return {"success": False, "error": "Tenant not found"}

        now = datetime.datetime.now(datetime.timezone.utc)
        sub = db.query(InstitutionSubscription).filter(InstitutionSubscription.tenant_id == tid_str).first()
        wcfg = db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == tid_str).first()

        if clean_state in ("PROVISIONING", "ACTIVE", "PAST_DUE", "RESTORED"):
            tenant.is_active = True
            tenant.deleted_at = None
        elif clean_state in ("ARCHIVED", "OFFBOARDING"):
            tenant.is_active = False
            if tenant.deleted_at is None:
                tenant.deleted_at = now
        elif clean_state == "SUSPENDED":
            # Billing/compliance suspension pauses active dashboard usage while preserving data & domain ownership
            tenant.is_active = False

        if sub:
            sub.subscription_status = "ACTIVE" if clean_state == "RESTORED" else clean_state
            if clean_state in ("PAST_DUE", "OFFBOARDING", "ARCHIVED"):
                sub.grace_period_until = now + datetime.timedelta(days=max(1, grace_days))

        if wcfg is not None:
            brand = dict(wcfg.brand_identity or {})
            meta = dict(brand.get("lifecycle_meta") or {})
            meta["lifecycle_status"] = clean_state
            meta["updated_at"] = now.isoformat()
            if reason:
                meta["reason"] = reason
            if clean_state in ("ARCHIVED", "OFFBOARDING"):
                meta["retention_until"] = (now + datetime.timedelta(days=max(1, grace_days))).isoformat()
            elif clean_state in ("ACTIVE", "RESTORED"):
                meta["restored_at"] = now.isoformat()
            brand["lifecycle_meta"] = meta
            if institution_type and institution_type in SUPPORTED_INSTITUTION_TYPES:
                brand["institution_type"] = institution_type
            wcfg.brand_identity = brand
            if wcfg.is_published and isinstance(wcfg.published_snapshot, dict):
                snap = dict(wcfg.published_snapshot)
                snap_brand = dict(snap.get("brand_identity") or {})
                snap_brand["lifecycle_meta"] = meta
                if institution_type and institution_type in SUPPORTED_INSTITUTION_TYPES:
                    snap_brand["institution_type"] = institution_type
                snap["brand_identity"] = snap_brand
                wcfg.published_snapshot = snap

        db.add(
            AuditLog(
                tenant_id=tid_str,
                actor_id=str(actor_id),
                action_type=f"tenant.lifecycle.{clean_state.lower()}",
                target_entity=f"Tenant {tenant.school_name} ({tenant.id})",
                event_payload={
                    "tenant_id": tid_str,
                    "lifecycle_status": clean_state,
                    "reason": reason,
                    "grace_days": grace_days,
                },
                risk_level="High" if clean_state in ("SUSPENDED", "ARCHIVED", "OFFBOARDING") else "Medium",
            )
        )
        db.commit()
        return {
            "success": True,
            "tenant_id": tid_str,
            "lifecycle_status": clean_state,
            "is_active": bool(tenant.is_active),
            "retention_until": (now + datetime.timedelta(days=max(1, grace_days))).isoformat()
            if clean_state in ("ARCHIVED", "OFFBOARDING")
            else None,
        }

    @staticmethod
    def archive_tenant(db: Session, tenant_id: str, actor_id: str, grace_days: int = 90) -> Dict[str, Any]:
        """
        Safely archives a school/tenant:
        - Sets is_active=False on Tenant and records deleted_at + retention window.
        - Deactivates active users under this tenant to block logins.
        - Preserves WebsiteConfig, revisions, TenantDomains, UploadedAssets, and audit trails.
        """
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)

        tenant = db.query(Tenant).filter(Tenant.id == t_uuid).first()
        if not tenant:
            return {"success": False, "error": "Tenant not found"}

        now = datetime.datetime.now(datetime.timezone.utc)
        db.query(User).filter(User.tenant_id == t_uuid, User.is_active.is_(True)).update(
            {"is_active": False, "deleted_at": now}
        )
        res = LifecycleService.transition_tenant_lifecycle(
            db,
            tid_str,
            "ARCHIVED",
            actor_id,
            reason="Archived tenant (website, domains, and media preserved)",
            grace_days=grace_days,
        )
        if not res.get("success"):
            return res
        return {
            "success": True,
            "tenant_id": tid_str,
            "status": "archived",
            "lifecycle_status": "ARCHIVED",
            "archived_at": now.isoformat(),
            "retention_until": res.get("retention_until"),
        }

    @staticmethod
    def restore_tenant(db: Session, tenant_id: str, actor_id: str, reactivate_users: bool = True) -> Dict[str, Any]:
        """
        Restores an archived, suspended, or offboarding tenant back to active operation
        while preserving its domains, website content, media, and user accounts.
        """
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)

        tenant = db.query(Tenant).filter(Tenant.id == t_uuid).first()
        if not tenant:
            return {"success": False, "error": "Tenant not found"}

        if reactivate_users:
            db.query(User).filter(
                User.tenant_id == t_uuid,
                ~User.email.like("anonymized_%@educationos.internal"),
            ).update({"is_active": True, "deleted_at": None}, synchronize_session=False)

        res = LifecycleService.transition_tenant_lifecycle(
            db,
            tid_str,
            "RESTORED",
            actor_id,
            reason="Tenant restored with preserved website and domains",
        )
        if not res.get("success"):
            return res
        return {
            "success": True,
            "tenant_id": tid_str,
            "status": "restored",
            "lifecycle_status": "RESTORED",
            "is_active": True,
        }

    @staticmethod
    def export_tenant_bundle(
        db: Session,
        tenant_id: str,
        actor_id: str,
        *,
        scope: str = "all",
    ) -> Dict[str, Any]:
        """
        Generates a portable, schema-documented JSON data export for an institution.
        scope='website' exports institutional identity, domains, CMS configs, revisions,
        and public-safe site tables. scope='all' adds tenant metadata & admission leads.
        """
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)
        tenant = db.query(Tenant).filter(Tenant.id == t_uuid).first()
        if not tenant:
            return {"found": False, "error": "Tenant not found"}

        wcfg = db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == tid_str).first()
        revs = (
            db.query(WebsiteContentRevision)
            .filter(WebsiteContentRevision.tenant_id == tid_str)
            .order_by(WebsiteContentRevision.revision_number.asc())
            .all()
        )
        domains = db.query(TenantDomain).filter(TenantDomain.tenant_id == t_uuid).all()
        albums = db.query(WebsiteGalleryAlbum).filter(WebsiteGalleryAlbum.tenant_id == tid_str).all()
        items = db.query(WebsiteGalleryItem).filter(WebsiteGalleryItem.tenant_id == tid_str).all()
        fees = db.query(WebsiteFeeStructure).filter(WebsiteFeeStructure.tenant_id == tid_str).all()
        events = db.query(SchoolEvent).filter(SchoolEvent.tenant_id == tid_str).all()
        exams = db.query(WebsiteExamSchedule).filter(WebsiteExamSchedule.tenant_id == tid_str).all()
        marks = db.query(MarksDistribution).filter(MarksDistribution.tenant_id == tid_str).all()
        leadership = db.query(WebsiteLeadershipMember).filter(WebsiteLeadershipMember.tenant_id == tid_str).all()
        assets = db.query(UploadedAsset).filter(UploadedAsset.tenant_id == tid_str).all()

        now = datetime.datetime.now(datetime.timezone.utc)
        bundle: Dict[str, Any] = {
            "export_version": "educationos-tenant-export-v1",
            "exported_at": now.isoformat(),
            "scope": scope,
            "tenant": {
                "id": tid_str,
                "school_name": tenant.school_name,
                "domain": tenant.domain,
                "is_active": bool(tenant.is_active),
                "created_at": tenant.created_at.isoformat() if tenant.created_at else None,
            },
            "domains": [
                {
                    "id": str(d.id),
                    "domain": d.domain,
                    "subdomain_slug": d.subdomain_slug,
                    "domain_type": d.domain_type,
                    "is_primary": bool(d.is_primary),
                    "verification_status": d.verification_status,
                    "ssl_status": d.ssl_status,
                    "status": d.status,
                }
                for d in domains
            ],
            "website_config": {
                "slug": wcfg.slug,
                "workflow_status": wcfg.workflow_status,
                "is_published": bool(wcfg.is_published),
                "revision_number": wcfg.revision_number,
                "theme_config": wcfg.theme_config,
                "brand_identity": wcfg.brand_identity,
                "home_sections": wcfg.home_sections,
                "about_sections": wcfg.about_sections,
                "academics_sections": wcfg.academics_sections,
                "admission_sections": wcfg.admission_sections,
                "seo_settings": wcfg.seo_settings,
            }
            if wcfg
            else None,
            "website_revisions": [
                {
                    "revision_number": r.revision_number,
                    "workflow_status": r.workflow_status,
                    "change_summary": r.change_summary,
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                    "snapshot": r.snapshot,
                }
                for r in revs
            ],
            "gallery_albums": [
                {
                    "id": str(a.id),
                    "title": a.title,
                    "title_bn": a.title_bn,
                    "category": a.category,
                    "is_public": bool(a.is_public),
                }
                for a in albums
            ],
            "gallery_items": [
                {
                    "id": str(i.id),
                    "album_id": str(i.album_id),
                    "media_type": i.media_type,
                    "media_url": i.media_url,
                    "caption": i.caption,
                }
                for i in items
            ],
            "fee_structures": [
                {
                    "academic_year": f.academic_year,
                    "class_name": f.class_name,
                    "admission_fee": float(f.admission_fee or 0),
                    "tuition_fee_monthly": float(f.tuition_fee_monthly or 0),
                }
                for f in fees
            ],
            "events": [
                {"title": e.title, "category": e.category, "event_date": str(e.event_date) if e.event_date else None}
                for e in events
            ],
            "exam_schedules": [
                {"exam_name": ex.exam_name, "class_name": ex.class_name, "subject_name": ex.subject_name}
                for ex in exams
            ],
            "marks_distributions": [
                {"class_name": m.class_name, "subject_name": m.subject_name, "total_marks": m.total_marks}
                for m in marks
            ],
            "leadership_members": [
                {"full_name": l.full_name, "role_title": l.role_title, "category": l.category}
                for l in leadership
            ],
            "uploaded_assets_manifest": [
                {
                    "id": str(a.id),
                    "category": a.category,
                    "file_name": a.file_name,
                    "mime_type": a.mime_type,
                    "file_size_bytes": a.file_size_bytes,
                    "sha256_checksum": a.sha256_checksum,
                    "storage_provider": a.storage_provider,
                    "storage_key": a.storage_key,
                    "is_public": bool(a.is_public),
                    "metadata_payload": a.metadata_payload,
                }
                for a in assets
            ],
        }
        if scope == "all":
            leads = db.query(AdmissionLead).filter(AdmissionLead.tenant_id == tid_str).all()
            bundle["admission_leads"] = [
                {
                    "lead_reference": ld.lead_reference,
                    "student_name": ld.student_name,
                    "intended_class": ld.intended_class,
                    "status": ld.status,
                    "created_at": ld.created_at.isoformat() if ld.created_at else None,
                }
                for ld in leads
            ]

        db.add(
            AuditLog(
                tenant_id=tid_str,
                actor_id=str(actor_id),
                action_type=f"tenant.exported.{scope}",
                target_entity=f"Tenant {tenant.school_name} ({tid_str})",
                event_payload={"scope": scope, "exported_at": now.isoformat()},
                risk_level="Medium",
            )
        )
        db.commit()
        return {"found": True, "bundle": bundle}

    @staticmethod
    def delete_website_permanent(
        db: Session,
        tenant_id: str,
        actor_id: str,
        confirmed: bool = False,
    ) -> Dict[str, Any]:
        """
        Separate Website Deletion: removes ONLY CMS website configs, revisions, gallery items,
        website schedules/fees/leadership, leads, and sync events while keeping Tenant, Users,
        Students, Finance, and TenantDomain ownership intact.
        """
        if not confirmed:
            return {
                "success": False,
                "error": "Permanent website deletion requires explicit confirmation parameter 'confirmed=true'.",
            }
        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)
        tenant = db.query(Tenant).filter(Tenant.id == t_uuid).first()
        if not tenant:
            return {"success": False, "error": "Tenant not found"}

        db.query(WebsiteSyncEvent).filter(WebsiteSyncEvent.tenant_id == tid_str).delete(synchronize_session=False)
        db.query(WebsiteGalleryItem).filter(WebsiteGalleryItem.tenant_id == tid_str).delete(synchronize_session=False)
        db.query(WebsiteGalleryAlbum).filter(WebsiteGalleryAlbum.tenant_id == tid_str).delete(synchronize_session=False)
        db.query(WebsiteFeeStructure).filter(WebsiteFeeStructure.tenant_id == tid_str).delete(synchronize_session=False)
        db.query(SchoolEvent).filter(SchoolEvent.tenant_id == tid_str).delete(synchronize_session=False)
        db.query(MarksDistribution).filter(MarksDistribution.tenant_id == tid_str).delete(synchronize_session=False)
        db.query(WebsiteExamSchedule).filter(WebsiteExamSchedule.tenant_id == tid_str).delete(synchronize_session=False)
        db.query(WebsiteLeadershipMember).filter(WebsiteLeadershipMember.tenant_id == tid_str).delete(synchronize_session=False)
        db.query(AdmissionLead).filter(AdmissionLead.tenant_id == tid_str).delete(synchronize_session=False)
        db.query(WebsiteContentRevision).filter(WebsiteContentRevision.tenant_id == tid_str).delete(synchronize_session=False)
        db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == tid_str).delete(synchronize_session=False)

        db.add(
            AuditLog(
                tenant_id=tid_str,
                actor_id=str(actor_id),
                action_type="website.permanently_deleted",
                target_entity=f"Website for Tenant {tenant.school_name} ({tid_str})",
                event_payload={"tenant_id": tid_str, "tenant_preserved": True},
                risk_level="Critical",
            )
        )
        db.commit()
        return {
            "success": True,
            "tenant_id": tid_str,
            "status": "website_deleted",
            "tenant_preserved": True,
        }

    @staticmethod
    def delete_tenant_permanent(
        db: Session, tenant_id: str, actor_id: str, confirmed: bool = False
    ) -> Dict[str, Any]:
        """
        Permanently cascades and deletes a tenant and its subordinate rows.
        Order of deletion respects foreign-key constraints and separates website/domain cleanup:
        1. Website CMS configs, revisions, leads, gallery, schedules, sync outbox
        2. Curriculum chunks & documents
        3. Fee payments & Invoices
        4. Student-Guardian links, Guardians, Students
        5. Teachers
        6. Classes & Academic sessions
        7. TenantDomains (clean release before Tenant row removal)
        8. UploadedAsset records
        9. Users & Roles
        10. Subscriptions
        11. Tenant entity
        """
        if not confirmed:
            return {
                "success": False,
                "error": "Permanent tenant deletion requires explicit confirmation parameter 'confirmed=true'.",
            }

        t_uuid = _ensure_uuid(tenant_id)
        tid_str = str(tenant_id)

        tenant = db.query(Tenant).filter(Tenant.id == t_uuid).first()
        if not tenant:
            return {"success": False, "error": "Tenant not found"}

        school_name = tenant.school_name

        try:
            # 1. Website & CMS tables
            db.query(WebsiteSyncEvent).filter(WebsiteSyncEvent.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(WebsiteGalleryItem).filter(WebsiteGalleryItem.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(WebsiteGalleryAlbum).filter(WebsiteGalleryAlbum.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(WebsiteFeeStructure).filter(WebsiteFeeStructure.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(SchoolEvent).filter(SchoolEvent.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(MarksDistribution).filter(MarksDistribution.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(WebsiteExamSchedule).filter(WebsiteExamSchedule.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(WebsiteLeadershipMember).filter(WebsiteLeadershipMember.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(AdmissionLead).filter(AdmissionLead.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(WebsiteContentRevision).filter(WebsiteContentRevision.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(WebsiteConfig).filter(WebsiteConfig.tenant_id == tid_str).delete(synchronize_session=False)

            # 2. Curriculum
            doc_ids = [d.id for d in db.query(CurriculumDocument.id).filter(CurriculumDocument.tenant_id == tid_str).all()]
            if doc_ids:
                db.query(CurriculumChunk).filter(CurriculumChunk.document_id.in_(doc_ids)).delete(synchronize_session=False)
            db.query(CurriculumDocument).filter(CurriculumDocument.tenant_id == tid_str).delete(synchronize_session=False)

            # 3. Finance
            db.query(FeePayment).filter(FeePayment.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(Invoice).filter(Invoice.tenant_id == tid_str).delete(synchronize_session=False)

            # 4. Admissions
            db.query(AdmissionApplication).filter(AdmissionApplication.tenant_id == tid_str).delete(synchronize_session=False)

            # 5. Teachers, Guardians, Students
            db.query(Teacher).filter(Teacher.tenant_id == t_uuid).delete(synchronize_session=False)
            db.query(GuardianStudentLink).filter(GuardianStudentLink.tenant_id == tid_str).delete(synchronize_session=False)
            db.query(Guardian).filter((Guardian.tenant_id == tid_str) | (Guardian.tenant_id == t_uuid)).delete(synchronize_session=False)
            db.query(Student).filter((Student.tenant_id == tid_str) | (Student.tenant_id == t_uuid)).delete(synchronize_session=False)

            # 6. Academic structure
            db.query(ClassModel).filter(ClassModel.tenant_id == t_uuid).delete(synchronize_session=False)
            db.query(AcademicSession).filter(AcademicSession.tenant_id == t_uuid).delete(synchronize_session=False)

            # 7. Domains & Assets metadata
            db.query(TenantDomain).filter(TenantDomain.tenant_id == t_uuid).delete(synchronize_session=False)
            db.query(UploadedAsset).filter(UploadedAsset.tenant_id == tid_str).delete(synchronize_session=False)

            # 8. Users & Roles
            db.query(User).filter(User.tenant_id == t_uuid).delete(synchronize_session=False)
            db.query(Role).filter(Role.tenant_id == t_uuid).delete(synchronize_session=False)

            # 9. Subscriptions
            db.query(InstitutionSubscription).filter(InstitutionSubscription.tenant_id == tid_str).delete(synchronize_session=False)

            # 10. Tenant entity
            db.delete(tenant)

            # 11. Record in root control plane audit
            db.add(AuditLog(
                tenant_id="c0000000-0000-0000-0000-000000000001",
                actor_id=str(actor_id),
                action_type="tenant.permanently_deleted",
                target_entity=f"Tenant {school_name} ({tid_str})",
                event_payload={"tenant_id": tid_str, "school_name": school_name},
                risk_level="Critical"
            ))
            db.commit()
            return {"success": True, "tenant_id": tid_str, "status": "permanently_deleted"}

        except Exception as err:
            db.rollback()
            logger.error(f"Failed to permanently delete tenant {tid_str}: {err}", exc_info=True)
            return {"success": False, "error": str(err)}
