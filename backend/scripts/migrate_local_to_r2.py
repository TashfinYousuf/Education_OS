#!/usr/bin/env python3
"""
Safe local-to-Cloudflare R2 asset migration CLI (dry-run by default).
Preserves exact UploadedAsset UUIDs and storage_keys while verifying SHA-256 + HEAD.
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.database import SessionLocal
from app.services.storage_service import StorageService


def main() -> int:
    parser = argparse.ArgumentParser(description="Migrate local UploadedAssets to Cloudflare R2.")
    parser.add_argument("--tenant-id", default=None, help="Limit migration to a single tenant UUID")
    parser.add_argument("--execute", action="store_true", help="Perform uploads (default is dry-run)")
    parser.add_argument(
        "--remove-local",
        action="store_true",
        help="Remove verified local files after R2 HEAD confirmation",
    )
    args = parser.parse_args()

    db = SessionLocal()
    try:
        result = StorageService.migrate_local_assets_to_r2(
            db,
            tenant_id=args.tenant_id,
            dry_run=not args.execute,
            remove_local_after_verify=bool(args.execute and args.remove_local),
        )
        print(json.dumps(result, indent=2))
        return 0 if result.get("ok") else 1
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
