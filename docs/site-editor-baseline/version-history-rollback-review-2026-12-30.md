# Site Editor version history and rollback review

Reviewed: 2026-12-30  
Branch: `feature/admin-site-editor`  
Scope: source review only; no live write, publish, or restore was performed.

## Storage layout

The Appwrite TablesDB table `logifyx_site_content` exists in database `logifyx`. Its schema is `payload` (longtext), `kind`, `status`, `createdAt`, and `updatedAt`. The table currently has **zero rows**. Its description says it is server-only and has no public or user table permissions.

The current handler uses one table with three distinct record roles:

- `site-editor-draft` / `kind=draft`: mutable private working copy.
- `site-editor-live` / `kind=published`: mutable pointer to the current published configuration.
- `ver-<24 hex chars>` / `kind=version`: append-only snapshot created at publish/restore time.

Draft and published configurations are separate records even though they share one table. The public endpoint is separate and is intended to return only the published configuration; the admin handler reads draft, published and version history after `requireAdmin`.

## Publish and rollback behavior in code

- Saving a draft updates only the draft row (or creates it); it does not update the published row.
- Publishing creates a new immutable version row, then updates the published pointer row.
- Restoring validates the version ID, reads that immutable snapshot, creates a new version labelled as restored from the selected version, then updates the published pointer. It does not rewrite the historical version being restored.
- The draft is not deleted or automatically synchronized after publish/restore; a pre-existing draft can therefore remain stale and should be clearly distinguished from the live version.
- Publish is disabled in the current UI pending storefront integration and rollback QA. The UI currently displays only the number of versions, not a usable version selector/restore control.

## Risks / required follow-up

1. Publish and restore are two-step writes without a transaction: if version creation succeeds but the published-row update fails, an orphan snapshot can remain. The live pointer should remain unchanged, but this should be made explicit in logs and the UI.
2. The handler currently lists only `kind=version`; page-specific CMS history needs its own version kind/query strategy before page rollback is implemented.
3. The current UI's initial loader used the draft only and ignored an existing published config. The branch fix now falls back to `published.config` when no draft exists; this is source-level only until build and runtime tests pass.
4. Keep public reads restricted to the published record; never expose draft or version rows through storefront endpoints.
5. Keep publish disabled until the storefront consumes the published configuration and restore is verified end-to-end.

No records were created or changed in Appwrite during this review.
