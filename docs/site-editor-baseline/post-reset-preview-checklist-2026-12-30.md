# LogifyX Site Editor Preview — single-deployment acceptance checklist

**Target branch:** `feature/admin-site-editor`  
**Target:** Vercel Preview only  
**Production:** `main` and production aliases must remain untouched.  
**Deployment policy:** create one Preview only after source review and local build/tests are complete. Do not retry while Vercel's daily deployment limit is active.

## Before creating the Preview

- [ ] Confirm the Vercel retry window has elapsed; do not change billing or bypass quota limits.
- [ ] Confirm branch HEAD and capture its full commit SHA.
- [ ] Confirm no pending source edits and no merge/rebase into `main`.
- [ ] Run `npx tsc --project tsconfig.server-api.build.json`.
- [ ] Run `npm run typecheck:api`.
- [ ] Run `npm run build`.
- [ ] Run handler tests with mocked Appwrite functions: unauthenticated GET => 401; signed-in non-admin GET => 403; admin GET => 200 with draft or published baseline plus versions.
- [ ] Confirm mock tests do not call live purchase, wallet, payment, order, fulfilment or supplier mutation paths.

## One Preview deployment

- [ ] Deploy the exact captured branch SHA to Preview once; do not target production.
- [ ] Confirm Vercel reports the exact same SHA and Preview environment.
- [ ] Inspect build logs for TypeScript and Vite success; save deployment ID and URL.
- [ ] Inspect runtime logs after endpoint tests for handler exceptions.

## API acceptance matrix

| Request | Expected result | Pass condition |
|---|---:|---|
| `GET /api/admin/site-editor` with no session | 401 | JSON auth error; never 404/NOT_FOUND |
| Same GET with authenticated non-admin customer session | 403 | Admin authorization rejection; no draft/config data |
| Same GET with authorized admin session | 200 | Editor data loads; draft is preferred, otherwise published baseline is used; versions array is present |
| `GET /api/site-config` public read | 200 | Published config only; no draft or version records |

Use isolated test identities or existing authorized sessions. Never ask the user to send passwords, cookies, bearer tokens or session secrets. Do not perform publish/restore during this Preview smoke test.

## Browser and mobile acceptance

- [ ] Open Site Editor in a real mobile browser viewport (390 × 844 CSS px and a narrower 360 px check).
- [ ] Confirm loading resolves to the editor, not the API endpoint error or blank screen.
- [ ] Confirm controls are usable, preview can switch Desktop/Mobile, and no horizontal page overflow is introduced.
- [ ] Open the admin dashboard at the same widths.
- [ ] Confirm Quick Action is fully visible, metric cards do not overlap, and Recent Activity rows do not collide or clip.
- [ ] Capture actual screenshots only after the rendered page is verified; do not label static CSS review as browser testing.

## Final report requirements

Send the Preview URL and full commit SHA, then report each API result (401, 403, admin 200), editor load result, mobile dashboard result, build result, and any remaining limitation separately. If authenticated admin access or mobile browser tooling is unavailable, state that test as unverified. Do not claim completion from a deployment status alone.
