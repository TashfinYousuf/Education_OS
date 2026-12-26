# backend/app/api/endpoints/library.py
"""
Dedicated Multi-Tenant Smart Library API (Physical Stock + Digital PDF + Student Borrow Tokens).

- Zero schema drift: persists immutable catalog events and borrow-token lifecycle in `audit_logs`
  strictly scoped by `tenant_id`.
- Admin & Teacher roles can add/update/delete books (physical count + digital PDF link),
  and issue/return Student Borrow Tokens.
- Student & Guardian roles can browse their own school's catalog, access digital PDFs,
  and view/request borrow tokens strictly within their own tenant.
"""
from __future__ import annotations

import datetime
import secrets
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_tenant_id, get_current_user_claims, get_db, require_roles
from app.models.audit import AuditLog

router = APIRouter()


class LibraryBookCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=180)
    author: str = Field(..., min_length=2, max_length=120)
    category: str = Field(default="General", max_length=80)
    isbn: Optional[str] = Field(default=None, max_length=40)
    total_copies: int = Field(default=1, ge=0, le=5000)
    pdf_url: Optional[str] = Field(default=None, max_length=500)
    description: Optional[str] = Field(default=None, max_length=600)


class LibraryBookUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=180)
    author: Optional[str] = Field(default=None, min_length=2, max_length=120)
    category: Optional[str] = Field(default=None, max_length=80)
    total_copies: Optional[int] = Field(default=None, ge=0, le=5000)
    pdf_url: Optional[str] = Field(default=None, max_length=500)
    description: Optional[str] = Field(default=None, max_length=600)


class LibraryTokenIssue(BaseModel):
    book_id: str = Field(..., min_length=4, max_length=64)
    student_name: str = Field(..., min_length=2, max_length=140)
    student_id: Optional[str] = Field(default=None, max_length=64)
    due_days: int = Field(default=14, ge=1, le=90)


def _load_library_state(db: Session, tenant_id: str) -> Dict[str, Any]:
    rows = (
        db.query(AuditLog)
        .filter(
            AuditLog.tenant_id == str(tenant_id),
            AuditLog.action_type.in_(
                [
                    "library.book.created",
                    "library.book.updated",
                    "library.book.deleted",
                    "library.token.issued",
                    "library.token.returned",
                ]
            ),
        )
        .order_by(AuditLog.timestamp.asc())
        .all()
    )

    books: Dict[str, Dict[str, Any]] = {}
    tokens: Dict[str, Dict[str, Any]] = {}

    for row in rows:
        p = row.event_payload if isinstance(row.event_payload, dict) else {}
        if row.action_type == "library.book.created":
            bid = str(p.get("book_id") or "")
            if bid:
                books[bid] = {**p, "active_tokens": 0}
        elif row.action_type == "library.book.updated":
            bid = str(p.get("book_id") or "")
            if bid in books:
                for k, v in p.items():
                    if k != "book_id" and v is not None:
                        books[bid][k] = v
        elif row.action_type == "library.book.deleted":
            bid = str(p.get("book_id") or "")
            books.pop(bid, None)
        elif row.action_type == "library.token.issued":
            tcode = str(p.get("token_code") or "")
            if tcode:
                tokens[tcode] = {**p, "status": "ACTIVE"}
        elif row.action_type == "library.token.returned":
            tcode = str(p.get("token_code") or "")
            if tcode in tokens:
                tokens[tcode]["status"] = "RETURNED"
                tokens[tcode]["returned_at"] = p.get("returned_at")

    for tok in tokens.values():
        if tok.get("status") == "ACTIVE":
            bid = tok.get("book_id")
            if bid in books:
                books[bid]["active_tokens"] = int(books[bid].get("active_tokens", 0)) + 1

    for b in books.values():
        total = int(b.get("total_copies", 0))
        active = int(b.get("active_tokens", 0))
        b["available_copies"] = max(0, total - active)

    return {
        "books": list(books.values()),
        "tokens": sorted(tokens.values(), key=lambda x: x.get("issued_at") or "", reverse=True),
    }


@router.get("/catalog", status_code=status.HTTP_200_OK)
def list_library_catalog(
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(get_current_user_claims),
):
    """Returns tenant-scoped books, available copies, digital PDFs, and borrow tokens."""
    state = _load_library_state(db, str(tenant_id))
    role = str(claims.get("role") or "student").lower()
    actor_id = str(claims.get("user_id") or claims.get("sub") or "")
    tokens = state["tokens"]
    if role in ("student", "guardian"):
        tokens = [
            t for t in tokens
            if str(t.get("student_id") or "") == actor_id or str(t.get("issued_by") or "") == actor_id
        ]
    return {
        "books": state["books"],
        "tokens": tokens,
        "summary": {
            "total_titles": len(state["books"]),
            "total_copies": sum(int(b.get("total_copies", 0)) for b in state["books"]),
            "available_copies": sum(int(b.get("available_copies", 0)) for b in state["books"]),
            "digital_pdfs": sum(1 for b in state["books"] if b.get("pdf_url")),
            "active_tokens": sum(1 for t in tokens if t.get("status") == "ACTIVE"),
        },
    }


@router.post("/books", status_code=status.HTTP_201_CREATED)
def create_library_book(
    payload: LibraryBookCreate,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "principal", "teacher", "superadmin"])),
):
    book_id = f"BK-{secrets.token_hex(4).upper()}"
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    record = {
        "book_id": book_id,
        "title": payload.title.strip(),
        "author": payload.author.strip(),
        "category": payload.category.strip(),
        "isbn": (payload.isbn or "").strip() or None,
        "total_copies": payload.total_copies,
        "pdf_url": (payload.pdf_url or "").strip() or None,
        "description": (payload.description or "").strip() or None,
        "created_at": now_iso,
    }
    db.add(
        AuditLog(
            tenant_id=str(tenant_id),
            actor_id=str(claims.get("user_id") or claims.get("sub") or "staff"),
            action_type="library.book.created",
            target_entity=book_id,
            event_payload=record,
            risk_level="LOW",
        )
    )
    db.commit()
    return {**record, "available_copies": payload.total_copies, "active_tokens": 0}


@router.patch("/books/{book_id}", status_code=status.HTTP_200_OK)
def update_library_book(
    book_id: str,
    payload: LibraryBookUpdate,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "principal", "teacher", "superadmin"])),
):
    state = _load_library_state(db, str(tenant_id))
    if not any(b["book_id"] == book_id for b in state["books"]):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")
    updates = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    updates["book_id"] = book_id
    db.add(
        AuditLog(
            tenant_id=str(tenant_id),
            actor_id=str(claims.get("user_id") or claims.get("sub") or "staff"),
            action_type="library.book.updated",
            target_entity=book_id,
            event_payload=updates,
            risk_level="LOW",
        )
    )
    db.commit()
    return {"status": "updated", "book_id": book_id}


@router.delete("/books/{book_id}", status_code=status.HTTP_200_OK)
def delete_library_book(
    book_id: str,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "principal", "teacher", "superadmin"])),
):
    state = _load_library_state(db, str(tenant_id))
    if not any(b["book_id"] == book_id for b in state["books"]):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")
    db.add(
        AuditLog(
            tenant_id=str(tenant_id),
            actor_id=str(claims.get("user_id") or claims.get("sub") or "staff"),
            action_type="library.book.deleted",
            target_entity=book_id,
            event_payload={"book_id": book_id},
            risk_level="MEDIUM",
        )
    )
    db.commit()
    return {"status": "deleted", "book_id": book_id}


@router.post("/tokens/issue", status_code=status.HTTP_201_CREATED)
def issue_library_token(
    payload: LibraryTokenIssue,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(get_current_user_claims),
):
    """Issues a unique book borrow token (decrementing available physical stock)."""
    state = _load_library_state(db, str(tenant_id))
    book = next((b for b in state["books"] if b["book_id"] == payload.book_id), None)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")
    if int(book.get("available_copies", 0)) < 1:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="No physical copies available for borrowing.")

    now = datetime.datetime.now(datetime.timezone.utc)
    due = now + datetime.timedelta(days=payload.due_days)
    token_code = f"LIB-{secrets.token_hex(3).upper()}"
    actor_id = str(claims.get("user_id") or claims.get("sub") or "user")
    record = {
        "token_code": token_code,
        "book_id": book["book_id"],
        "book_title": book["title"],
        "student_name": payload.student_name.strip(),
        "student_id": (payload.student_id or actor_id).strip(),
        "issued_by": actor_id,
        "issued_at": now.isoformat(),
        "due_at": due.isoformat(),
        "status": "ACTIVE",
    }
    db.add(
        AuditLog(
            tenant_id=str(tenant_id),
            actor_id=actor_id,
            action_type="library.token.issued",
            target_entity=token_code,
            event_payload=record,
            risk_level="LOW",
        )
    )
    db.commit()
    return record


@router.post("/tokens/{token_code}/return", status_code=status.HTTP_200_OK)
def return_library_token(
    token_code: str,
    db: Session = Depends(get_db),
    tenant_id: str = Depends(get_current_tenant_id),
    claims: dict = Depends(require_roles(["admin", "principal", "teacher", "superadmin"])),
):
    state = _load_library_state(db, str(tenant_id))
    tok = next((t for t in state["tokens"] if t["token_code"] == token_code), None)
    if not tok:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Library token not found.")
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    db.add(
        AuditLog(
            tenant_id=str(tenant_id),
            actor_id=str(claims.get("user_id") or claims.get("sub") or "staff"),
            action_type="library.token.returned",
            target_entity=token_code,
            event_payload={"token_code": token_code, "returned_at": now_iso},
            risk_level="LOW",
        )
    )
    db.commit()
    return {"status": "RETURNED", "token_code": token_code, "returned_at": now_iso}
