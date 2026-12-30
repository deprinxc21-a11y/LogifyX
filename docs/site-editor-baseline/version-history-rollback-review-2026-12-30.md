# Site Editor version history and rollback review

Reviewed: 2026-12-30  
Branch: `feature/admin-site-editor`  
Scope: source review; no live write, publish, or restore was performed.

## Storage layout

Appwrite TablesDB database `logifyx`, table `logifyx_site_content`, with fields `payload`, `kind`, `status`, `createdAt`, and `updatedAt`.

- `site-editor-draft` / `kind=draft`: mutable private working copy.
- `site-editor-live` / `kind=published`: current published pointer.
- `ver-<24 hex chars>` / `kind=version`: immutable historical snapshot.

These are separate records in one server-only table. Public configuration reads must expose only the published record.

## Version history UI

The admin editor now renders a version selector listing the timestamp, version ID, label and (when applicable) the source version restored from. Restore requires an explicit browser confirmation naming the selected version ID. The handler validates the ID and record kind, creates a new immutable snapshot, then attempts to update the published pointer. The editor reloads version history and the published pointer after a successful restore.

Publishing remains disabled in the UI and is also rejected server-side with HTTP 423 until storefront integration and Preview rollback QA are completed.

## Stale draft handling

Every saved draft records the published `baseVersionId` it was based on. Admin GET compares this with the current published `versionId` and returns a `stale` flag. A successful restore does not rewrite or delete the draft; the next GET marks it outdated. The UI displays a visible warning and preserves the existing draft. No silent draft refresh or overwrite occurs.

Existing legacy drafts without a `baseVersionId` are conservatively marked stale when a published version exists.

## Snapshot-first write and failure handling

Restore creates the immutable version snapshot first. Only after that succeeds does it attempt to update/create the published pointer. It then reads the published record back and reports success only if the new version ID is confirmed.

If the pointer write errors, the handler reads back the published record:
- If the old version is still present, it returns HTTP 503 and explicitly says the snapshot exists but the live site was not changed.
- If the new version is present, the write is treated as confirmed.
- If the live state cannot be verified, it returns HTTP 503 and says not to assume a live change.

This avoids claiming success based solely on a write call returning. The two writes are still not transactional; a failed pointer write can leave an orphan history snapshot. That is safe for the live pointer but needs operational awareness and log review.

## Remaining verification

- TypeScript/API build and mocked tests are not yet run.
- Preview restore/rollback has not yet been exercised.
- Keep publish locked until the Preview rollback test passes and storefront published-config integration is verified.
- No Appwrite records were modified during this source review.
