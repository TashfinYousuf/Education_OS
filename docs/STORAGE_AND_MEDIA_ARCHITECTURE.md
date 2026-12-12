# Persistent Storage & Media Pipeline Architecture

**Service:** `backend/app/services/storage_service.py` (`StorageService`, `R2S3Client`)  
**Model:** `backend/app/models/storage.py` (`UploadedAsset`)  
**CLI Tool:** `backend/scripts/migrate_local_to_r2.py`

---

## 1. Solving Render Ephemeral Filesystem Risk

Previously, Render container restarts wiped locally uploaded files on disk unless persistent object storage was configured. Education OS Sprint 7 implements an S3v4-compatible **Cloudflare R2 Storage Provider** (`R2S3Client` built cleanly over `httpx` + standard HMAC-SHA256 SigV4 signing, avoiding heavy external SDK lock-in):

- **Activation Rule:** Automatically activates `provider="r2"` when `STORAGE_ENDPOINT_URL`, `STORAGE_ACCESS_KEY_ID`, and `STORAGE_SECRET_ACCESS_KEY` are configured in the environment. Otherwise safely uses tenant-scoped local storage (`local_storage/`) without failing development environments.
- **No Frontend Credential Exposure:** R2 keys live solely in backend environment variables; browsers only interact with authenticated `/api/v1/website/admin/media*` routes or short-lived presigned PUT/GET URLs.

---

## 2. Security, Validation & Key Isolation

- **Tenant-Scoped Keys:** Every uploaded file and generated variant resides under:
  `tenant/<tenant_id>/<category>/<asset_id>/<sanitized_filename>`
- **Magic-Byte & Size Caps:** `StorageService.validate_file()` verifies binary magic signatures (`%PDF-`, PNG, JPEG, WEBP, PK/ZIP) and per-category byte caps (`5MB`–`30MB`), plus SHA-256 checksums stored on `UploadedAsset.sha256_checksum`.
- **Public vs. Private Isolation:** Unauthenticated `GET /api/v1/public/site/media/{asset_id}` only serves `is_public=True`, non-deleted assets owned by the resolved website tenant.

---

## 3. Image Processing & Responsive Variants

When Pillow (`pillow>=11.0.0`) decodes an uploaded PNG/JPEG/WEBP image:
1. Applies `ImageOps.exif_transpose()` cleanly and extracts natural pixel dimensions.
2. Generates **`thumb` (max 400px, WebP)** and **`webp` (max 1200px, WebP)** — plus **`avif`** when the runtime Pillow build includes AVIF encoding support.
3. Stores variant keys, byte sizes, and MIME types in `UploadedAsset.metadata_payload["variants"]`.
4. Public delivery (`GET /api/v1/public/site/media/{asset_id}?variant=thumb|webp|avif`) streams the requested variant safely and falls back to the original master binary if absent.

---

## 4. Lifecycle, Soft-Delete, Audit & Safe Backfill

- **Soft Delete & Restore:** `DELETE /api/v1/website/admin/media/{id}` stamps `metadata_payload["deleted_at"]` (blocking public downloads while keeping recoverable backup); `POST /api/v1/website/admin/media/{id}/restore` restores access. Permanent purge requires `?permanent=true`.
- **Integrity & Orphan Audit:** `verify_asset_integrity()` recomputes SHA-256 against local or R2 bytes; `POST /api/v1/website/admin/media/reconcile` detects unreferenced/missing objects (`dry_run=true` default).
- **Zero-Downtime Local -> R2 Migration:** `python backend/scripts/migrate_local_to_r2.py` defaults to `--dry-run`. Executing with `--execute` uploads master files and all variants to R2, verifies remote `HEAD` existence, updates `storage_provider="r2"` keeping the exact `UploadedAsset.id` and `public_url`, and only prunes local copies when `--remove-local` is explicitly passed.
