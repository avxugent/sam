# Changelog

All notable changes to SAM are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [4.3.0] - 2026-12-07

Adds photos and an optional SKU to models, and a stock item detail page. Includes one migration (a nullable column and a new table; no configuration changes, no backfill). Published as `:4.3.0` and `:latest`.

### Added

- **Model photos and SKU:** models get an optional SKU and any number of photos (upload, delete, reorder in the admin model editor). Photos are stored through the upload storage driver and shown on the asset and stock detail pages; the SKU is shown in the model picker and matched by search. Merging models moves the photos and a taken-over SKU, and records both in the merge audit entry; deleting a model removes its photo files.
- **Stock item detail page** (`/stock/[id]`) with model photos, SKU and history. The whole stock row opens it.
- **Search and export:** search matches model SKU and lists stock items; the asset and stock CSV exports have a model SKU column.

### Fixed

- Attachments and model photos whose file names are outside Latin-1 are served correctly.
- A user that other records still point at can no longer be deleted.
- No orphaned photo file when an upload races a model delete.
- Search handles unassigned stock items.

### Database

- New migration `20261204120000_add_model_sku_and_images`: nullable model SKU column and the `ModelImage` table. Applied by `prisma migrate deploy`.

### Dependencies

- Major updates: `vitest` and `@vitest/*` 5, `eslint` 10, `@hookform/resolvers` 7, `@types/node` 26.
- Security: `effect`, `cross-spawn` and `minimatch` overrides for npm advisories; Alpine packages patched at image build time.
- `@aws-sdk/client-s3` 3.1184, `node-html-parser` 9.0.7, `actions/dependency-review-action`.

---

## [4.2.0] - 2026-11-19

Adds an optional firmware version to assets, for tracking devices that cannot be monitored via Prometheus, and usable in reports. Includes one migration (a nullable column; no configuration changes, no backfill). Published as `:4.2.0` and `:latest`.

### Added

- **Firmware version on assets:** an optional free-text `firmwareVersion` field (max 100 characters) in the asset form, shown on the asset detail page, recorded in the asset history, and returned by `/api/assets/by-hostname` and MCP `get_asset`. For devices that are not connected to the internet and cannot be monitored via Prometheus. Asset reports can filter on it (equals, does not equal, contains, is empty; "does not equal" also lists assets without a firmware version) and show it as a column, e.g. all assets of model X that are not on firmware Y. The value is kept when an asset is returned to stock and deployed again.

### Database

- New migration `20261119090000_add_asset_firmware_version`: nullable `assets.firmwareVersion` column. Applied by `prisma migrate deploy`.

### Dependencies

- Minor and patch updates: `next` 16.4.6, `next-intl` 4.15.1, `lucide-react` 1.72, `react-hook-form` 7.92, `eslint-config-next` 16.4.6; test tooling `@testing-library/user-event` 14.6.10 and `msw` 3.0.5.

---

## [4.1.2] - 2026-11-13

A small MCP fix, MCP client setup documentation, dependency updates, and a CI fix for docs-only pull requests. No migrations and no configuration changes. Published as `:4.1.2` and `:latest`.

### Changed

- **MCP `list_assets_by_model`:** the per-location breakdown (`byLocation`) is now limited to the 50 locations with the most units and ordered by units, highest first (it used to list every location, ordered by name, whatever `limit` was, which could be hundreds of entries for a common model). `totalUnits` still covers every location, and the new `locationCount` gives the full number of locations.

### Documentation

- **MCP client setup** for Claude Code, Claude Desktop (via `mcp-remote`) and other agents, with the generic endpoint settings (`doc/sam/technical/integrations.md`).
- Noted that MCP `get_asset` returns custom fields unfiltered, so secrets do not belong in custom fields.

### Dependencies

- Minor and patch updates, among them `next` 16.4.5, `react` and `react-dom` 19.3.1, the Radix UI packages, `lucide-react`, `react-hook-form` and `@simplewebauthn/server`; test tooling `msw` 3.0.4.

### CI

- Docs-only pull requests no longer hang on the required `Lint · Type-check · Test` check: the workflow always starts and skips the heavy jobs when only docs changed.

---

## [4.1.1] - 2026-11-13

Fixes the multi-arch Docker build, which failed for 4.1.0 on `linux/arm64`. No application changes, no migrations, no configuration changes. Published as `:4.1.1` and `:latest`.

### Fixed

- **Docker build on `linux/arm64`.** `prisma generate` ran under QEMU emulation, where Node 26's schema-validation WASM reported bogus P1012 errors on a valid schema. The Prisma client is now generated in a stage on the build host's own platform (`prisma-gen`) and copied into the builder; the output is platform-independent TypeScript.

---

## [4.1.0] - 2026-11-12

Adds a read-only MCP server so AI assistants can query the inventory, with per-user API keys; moves the project to Node 26; adds repository security scanning. Published as `:4.1.0` and `:latest`.

Upgrading from 4.0.0:

- Run the new migration `20261112120000_add_api_keys` (`npm run db:migrate:deploy`; the Nomad job does this before every deploy). It only creates the `api_keys` table.
- The Docker base image is now `node:26.13.1-alpine`. No configuration changes are needed.
- The MCP endpoint is off until a user creates an API key (Settings → Profile → API keys).

### Added

- **Read-only MCP server** at `POST /api/mcp` (Model Context Protocol, stateless Streamable HTTP) so AI assistants can query the inventory: location tree, assets per location, assets per model, asset lookup by hostname / serial / MAC, stock per location, and catalog lookups. Authenticated with **per-user API keys** (Settings → Profile → API keys; stored as SHA-256 hashes, shown once, optional expiry, revocable, audited). New table `api_keys` (migration `20261112120000_add_api_keys`), new dependency `@modelcontextprotocol/sdk`. Vault paths, notes and invoice data are never returned.
- **CI and repository security**: CodeQL, dependency review on PRs, Docker image scanning (Hadolint + Trivy), Gitleaks secret scanning, actionlint and a conventional-commit PR title check; Dependabot for npm (root and `scripts/`, with shared packages bumped together), GitHub Actions, the Docker base image and the compose images. README badges for each. `.trivyignore` exempts 6 findings in the npm CLI bundled with the Node image until 2026-12-15; the image scan fails again after that unless a newer base image has fixed them.

### Fixed

- `docker-build.yml`: the build step had no `id`, so the "Print image digest" step always printed an empty digest.

### Changed

- **Node.js 24 → 26**: `.nvmrc` (`26.13.1`), the Docker base image (`node:26.13.1-alpine`) and both CI jobs. `engines` is unchanged (`>=22.12.0`).

---

## [4.0.0] - 2026-11-09

First stable release of the 4.0.0 line. It is `4.0.0-alpha.2` promoted unchanged: the alphas were tested on the dev server with no issues found, and nothing shipped changed since (only repository tooling files). Published as `:4.0.0` and `:latest`.

Upgrading from 3.1.3: everything in the `4.0.0-alpha.1` and `4.0.0-alpha.2` sections below applies, in particular the **Breaking** items of `4.0.0-alpha.1` (data migration `20261101120000_backfill_report_definition_source`, sign-in and 2FA token changes, API changes, maintenance scripts requiring `DB_*`).

---

## [4.0.0-alpha.2] - 2026-11-06

Second pre-release of the 4.0.0 line; the only change since `4.0.0-alpha.1` is the Docker base image. Published as a prerelease image tag, never `:latest`.

### Security

- **Docker base image `node:24.22.1-alpine` → `node:24.22.2-alpine`** (Alpine 3.24.3 → 3.24.4, `apk-tools` 3.0.8 → 3.0.9); `.nvmrc` follows. `musl 1.2.6-r3`, the Alpine fix for CVE-2026-107891, was already in the previous base and stays. CVE-2026-4738 concerns OSGeo GDAL before 3.11.0, which the image does not contain, so no base-image change addresses it.

---

## [4.0.0-alpha.1] - 2026-11-06

Pre-release for testing the `desloppify/code-health` branch (PR #1). It bundles ~190 commits of fixes, security hardening, refactoring and tests on top of 3.1.3. Published as a prerelease image tag; it never becomes `:latest`.

### Breaking

- **Database:** one data migration, `20261101120000_backfill_report_definition_source`, marks saved reports that predate the location report type as `"source": "asset"`. It runs with `prisma migrate deploy`. The report definition schema now requires `source`.
- **Sign-in:** `auth()` no longer returns a session that still owes a login step (forced password change, 2FA setup or code); only the routes and pages that complete those steps see it. The 2FA upgrade-provider bypass is closed.
- **2FA tokens** are signed with `NEXTAUTH_SECRET` alone and fail closed when it is missing.
- **Maintenance scripts** fail on missing `DB_*` variables instead of falling back to defaults, and read `.env` with Node's own parser.
- **API:** the CSV import preview moved to `POST /api/import/preview`; the unused session `GET`s were removed; the snapshot export requires an admin session like the CSV exports; an unknown id inside a request body is `400` with `code: "unknownReference"` everywhere (it was a 500 or 404 on some stock and write routes); deleting a location with sub-locations requires an admin.
- **Dependencies:** `next-auth` is pinned to `5.0.0-beta.32`.

### Added

- Optional `GRAFANA_URL`: report pages link to the Grafana Explore view when set.
- Warnings on CSV import for hostnames the asset form would reject; readable reasons for rejected rows.
- Decommissioned and stock exports accept `EXPORT_TOKEN`.
- Real-MySQL integration tests (merges, lifecycle transitions, subtree deletes) that run in CI; many component, route and lib tests, held to the 80 % coverage gate.

### Changed

- Shared building blocks replace copies across the code: `TotpEnrollmentForm`, `BulkActionDialog`, `useServerList`, `useApiErrorToast`, `assetLabel`, one audit change-label table, shared Prisma includes, setting groups that own their keys.
- `lib/`, `components/admin/` and the route tests are regrouped by concern; `AGENTS.md` and `doc/sam/` match.
- More UI text comes from `messages/en.json` and `nl.json`; hardcoded colours became theme tokens.
- The maintenance scripts import `lib/` instead of mirroring it, have their own dependency manifest, and use `node-html-parser` instead of `jsdom`.
- The unit suite runs in `forks` (one process per file) so test files cannot share state; it was hanging on 2-CPU runners.

### Fixed

- Lifecycle writes (decommission, repair, return to stock, deploy) apply only while the status or quantity just checked still holds.
- Uploads share one policy; branding uploads get the content check; storage failures answer a logged 502 and leave no orphaned file; multi-file attachment uploads keep every file.
- CSV export: honest scope, every report row, quote-aware headers, legacy custom fields, one escaper.
- Vault: AppRole token caching with short leases, missing secret told apart from an outage, read failures log only the message.
- Audit: bulk-relocate keeps lineage and names; work-log performer changes and report downloads are audited; failures are logged instead of swallowed.
- Search aborts superseded requests; failed loads show an error instead of empty data; the sidebar tree opens to the current location.

### Security

- Closed the 2FA provider-upgrade bypass and gated partly signed-in sessions (see Breaking).
- `zod` 4.6.7 and `undici` 7.30.2 (high advisories), `@typescript-eslint` 8.72.1, and a patched `minimatch` for `typescript-estree`; `npm audit --audit-level=moderate` is clean.

---

## [3.1.3] - 2026-10-23

### Security

- **Next.js 16.4.0 → 16.4.2** — fixes an unauthenticated remote code execution in the Image Optimization API with SVG files (GHSA-2464-fhr4-w9xw), a Denial of Service in the App Router via Server Actions (GHSA-p3m5-59mp-jv5r — reachable through SAM's locale server action), and a remote code execution in `use cache` functions returning typed arrays (GHSA-673q-mjm6-r5xr; SAM does not use `use cache`).
- **Prisma 7.8.0 / adapter 7.10.0 → 7.10.1** — the MariaDB adapter no longer ships the vulnerable `mariadb@3.4.5` runtime driver, which could leak the database password to a man-in-the-middle even with TLS enabled and had several SQL-injection advisories. The Prisma CLI used by `prisma migrate deploy` now pulls `mysql2@3.24.4`, fixing an auth-plugin downgrade that leaked the plaintext password and a decompression-bomb DoS. `prisma`, `@prisma/client`, and `@prisma/adapter-mariadb` are now on the same version.
- **Vitest 4.1.11 → 4.1.12** — dev-only moderate advisories.

`npm audit --omit=dev` now reports 0 vulnerabilities.

---

## [3.1.2] - 2026-10-23

### Security

- **Node.js runtime pinned to 24.22.1 (CVE-2026-111497, "Node2Shell")** — Node.js ≤ 24.22.0 bundles a Brotli decoder with an out-of-bounds write that can lead to remote code execution when decompressing attacker-controlled Brotli data. SAM does not decode Brotli request bodies, but server-side `fetch()` calls (geocoding, Vault, Jira) transparently decompress `br` responses. The Docker base image is now pinned to `node:24.22.1-alpine` instead of the floating `node:24-alpine` tag, and `.nvmrc` to `24.22.1`. Rebuild and redeploy the image to pick up the fix.

---

## [3.1.1] - 2026-10-19

### Fixed

- **Decommissioned assets leaked into active-inventory overviews** — counts and queries meant to reflect current inventory included decommissioned assets inconsistently with where the app already excluded them (the asset-types page, search). Worst case: the location tree (sidebar, locations overview, location detail) summed every asset's quantity per location with no status filter at all, so a classroom's badge mixed installed, in-repair, and decommissioned gear into one number. Now scoped to active (INSTALLED) assets by default across the location tree, the Models/Manufacturers/Suppliers admin badges and drilldowns, model duplicate-cluster ranking, the Prometheus `/api/prometheus/metrics` gauges, Grafana `/api/grafana/query` and `/tag-values`, `/api/assets/by-hostname`, and the Report Builder — a report that explicitly filters on `status` (including decommissioned) is unaffected. Delete/merge-conflict guard counts still count every status on purpose, since they exist to prevent FK constraint violations, not to summarize inventory.

---

## [3.1.0] - 2026-10-14

### Added

- **MAINTAINER role** — a new role ranked between EDITOR and ADMIN. It inherits every EDITOR permission and can additionally create/edit/delete/merge Manufacturers, Suppliers, and Models, so catalog upkeep no longer requires giving someone full admin rights (user management, audit log, compliance, settings, asset types, import, export stay ADMIN-only).

### Changed

- **CSV import tightened to ADMIN-only** — `/api/import` and `/admin/import` previously allowed EDITOR (only VIEWER was excluded); it's now ADMIN-only, consistent with import having always been intended as an admin-reserved tool alongside export and settings.

---

## [3.0.4] - 2026-10-14

### Fixed

- **Model merge wrongly blocked a legitimate one-step fix** — `3.0.3` rejected any merge between models of different asset types to stop the "possible duplicates" panel from suggesting nonsensical cross-type pairs (already type-scoped by that same fix). But it also blocked the only other way to hit a cross-type merge: an admin deliberately retyping a model in the edit form and confirming the resulting collision with an existing target — a correction, not a false positive. That forced a two-step workaround (rename to a temp name, change type, rename back) to do what should be a single edit. The merge now allows crossing types again, and cascades the target's `typeId` onto every moved asset/stock item in the same transaction, preserving the invariant `3.0.3` was protecting instead of just refusing the operation.

---

## [3.0.3] - 2026-10-12

### Fixed

- **Model merge could silently corrupt asset/stock Model references** — `POST /api/models/[id]/merge` reassigned `Asset.modelId`/`StockItem.modelId` from source to target with no check that the two models shared the same `typeId`, and the admin "possible duplicates" panel (`lib/model-clusters.ts`) clustered purely by name similarity, so it could suggest merging two same-named models that belonged to different asset types. After such a merge, affected assets kept their own `typeId` but pointed at a model from a *different* type — invisible to the type-scoped `/api/models` and `/api/manufacturers` lookups the asset edit form uses, so the Model and Manufacturer fields rendered blank there even though the underlying data (and the read-only asset detail page) were intact. The merge route now rejects a cross-type merge with `400`, and clusters are computed per `typeId` so a cross-type pair is never offered as a merge candidate. Assets merged incorrectly before this fix are not auto-repaired — find them via `SELECT ... FROM assets a JOIN models m ON m.id = a.modelId WHERE a.typeId <> m.typeId` and reassign manually.

---

## [3.0.2] - 2026-10-08

### Fixed

- **Docker build failed its type-check step** — `3.0.1`'s `StockItem.modelId` tighten (`String?` → `String`) broke `buildReturnToStockStockItemData()` in `lib/asset-lifecycle.ts`, which assigned `Asset.modelId` (still nullable by design) straight through. Every caller already guarantees it's non-null via `assertReturnableToStock()` first — same situation as `typeId` on the line above, same fix. **3.0.1 never actually built** — don't deploy it; go straight to this version.

---

## [3.0.1] - 2026-10-08

### Changed

- **Model lookup migration, contract phase** — `StockItem.modelId` is now required (`NOT NULL`), and the legacy free-text `assets.model`/`stock_items.model` columns (kept since 3.0.0 as a rollback safety net) are dropped. Gated on the production backfill verification from 3.0.0's Upgrading notes, which came back clean (0 rows on both checks). No application behavior change — every route/form has used `modelId` exclusively since `3.0.0-beta.1`.

---

## [3.0.0] - 2026-10-08

First stable 3.0 release, consolidating `3.0.0-beta.1` through `3.0.0-beta.6` below — the fixed Model lookup table, manufacturer-by-type scoping, dependency/security maintenance, and the Model documentation-link field.

### Upgrading

1. This release includes the Model lookup migration's **expand** phase (`20261007092710_add_models_table_and_backfill`) — applied automatically via `prisma migrate deploy`. The legacy free-text `assets.model`/`stock_items.model` columns are deliberately left in place as a safety net.
2. After deploying, verify the backfill against production data before the follow-up **contract** release (which tightens `StockItem.modelId` to `NOT NULL` and drops the legacy columns):
   ```sql
   SELECT COUNT(*) FROM stock_items WHERE modelId IS NULL;
   SELECT COUNT(*) FROM assets WHERE modelId IS NULL AND typeId IS NOT NULL AND model IS NOT NULL AND TRIM(model) <> '';
   ```
   Both should be ~0. Any remainder is a backfill miss (typically a punctuation/spacing variant) — resolve via the admin Models merge tool before cutting the contract release.

---

## [3.0.0-beta.6] - 2026-10-07

### Added

- **Model documentation link** — each Model can now have a documentation URL, required for compliance but not enforced at creation/edit time (an admin can still add a model to unblock inventory entry before its documentation page exists). Models and assets without one are flagged with a warning indicator in the admin Models list and on the asset detail page; when present, the link also shows in the asset's Attachments section.

---

## [3.0.0-beta.5] - 2026-10-07

### Fixed

- `mariadb` (direct dependency) `3.5.2` → `3.5.4`, closing GHSA-cqhc-2h57-wpxf/GHSA-42r5-vhpq-m858/GHSA-g5xc-5w98-jfvm (cleartext password leak to a MitM despite `ssl: true`, plus a SQL injection edge case under certain client charsets) on our own direct copy. Note: the live MySQL connection in `lib/prisma.ts` goes through `@prisma/adapter-mariadb`, which bundles its own nested `mariadb@3.4.5` (also affected) and is unrelated to this direct dependency — Prisma has not yet shipped a fix for that nested copy (confirmed still present in `@prisma/adapter-mariadb@7.10.0`, their latest stable 7.x release), so this is a partial fix tracked for a follow-up once upstream patches it.

### Changed

- Routine patch bumps: `@prisma/adapter-mariadb` 7.8.0 → 7.10.0, `msw` 2.13.4 → 2.15.0 (dev-only test tooling).

---

## [3.0.0-beta.4] - 2026-10-07

### Changed

- **Passkey/WebAuthn**: `@simplewebauthn/server` and `@simplewebauthn/browser` v9 → v14. The deprecated `@simplewebauthn/types` package is dropped — its types now come from `@simplewebauthn/server` directly. No user-facing behavior change; this is an internal library upgrade covering several major-version breaking changes (credential IDs as base64url strings instead of raw bytes, `verifyRegistrationResponse()`'s result shape, `startRegistration`/`startAuthentication`'s call signature). Clears the last remaining `@simplewebauthn/server` v9 security advisory.

---

## [3.0.0-beta.3] - 2026-10-07

### Fixed

- **Critical: Next.js proxy/middleware bypass** — `next` 16.2.6 → 16.4.0 (GHSA-6gpp-xcg3-4w24), directly affecting `proxy.ts`, plus 4 other advisories fixed by the same bump (DoS, SSRF, cache confusion). Already within the existing dependency range.

### Changed

- Routine dependency maintenance: React 19.3, Radix UI, zod, react-hook-form, tailwindcss, jsdom, lucide-react, next-intl, testing-library, `@aws-sdk/client-s3`, eslint, vitest — all within their current major version. `@types/node` retargeted from the 20.x line to 24.x to match the pinned Node runtime. Remaining auto-fixable security advisories cleared via `npm audit fix`.
- Test files are excluded from the TypeScript project checked during `next build` — a Next 16.4 behavior change started enforcing the full project on every build, which would otherwise fail on pre-existing, unrelated type gaps in test fixtures.

---

## [3.0.0-beta.2] - 2026-10-07

### Changed

- **Manufacturer narrowed by asset type** — on the asset and stock forms, once a type is picked the Manufacturer dropdown only lists manufacturers that have at least one model under that type. `GET /api/manufacturers` accepts an optional `typeId` filter for this. Changing the type after a manufacturer/model was already picked clears them if they're no longer valid for the new type.

---

## [3.0.0-beta.1] - 2026-10-07

### Added

- **Fixed, admin-managed Model list** — Asset and StockItem models are now picked from a fixed list, scoped by asset type + manufacturer, instead of free text. New **Administration → Models** page: filter by type/manufacturer, create/edit/delete, and merge duplicate spellings (reassigning both assets and stock items — the equivalent manufacturer merge only ever reassigned assets). A "possible duplicates" panel surfaces similar-looking spellings for review.

### Changed

- **Model is now admin-only to create** — the asset and stock item forms are strict pickers over the existing Model list; unlisted hardware blocks the form until an admin adds it first. There is no more inline "Create ..." option, and no "did you mean an existing model?" prompt (both unnecessary once entry is picker-only).
- **API**: `POST`/`PUT` on `/api/locations/[id]/assets`, `/api/assets/[id]`, `/api/stock`, and `/api/stock/[id]` take `modelId` in place of `model`.
- **CSV import**: the `MODEL` column is matched against the existing list for the row's type/manufacturer instead of being stored verbatim; an unmatched spelling is flagged in the import results and left unset, rather than silently creating a new free-text value.
- Existing `Asset`/`StockItem` rows are migrated automatically (expand/contract migration). `StockItem.modelId` stays nullable for now — a follow-up migration tightens it to `NOT NULL` and drops the legacy `model` columns once the backfill is verified clean in production.

### Removed

- The free-text "Model Cleanup" admin page and its `/api/models/merge` and `/api/models/similar` endpoints, superseded by the new Models admin page.
- `scripts/normalize-models.mjs` maintenance script, superseded by the Model entity and its merge tool.

---

## [2.4.0] - 2026-10-05

### Added

- **Multiple MAC addresses on stock items** — the stock item form now has the same add/remove MAC list as the asset form, replacing the single MAC field. Every address is carried over to the asset when a single unit is deployed.
- **Stock models in the model autocomplete** — the model suggestions on both the asset and stock forms now include models from stock items, not just assets.

### Changed

- **Stock API MAC field renamed** — `POST /api/stock` and `PUT /api/stock/[id]` take `macAddresses` (an array, max 20) in place of `macAddress`. Requests still sending `macAddress` no longer store a MAC.

---

## [2.3.0] - 2026-10-05

### Added

- **MAC address validation in the stock item form** — the add/edit stock form now checks the MAC address with the same rule as the asset form. Any recognised format (colon, hyphen, dot-grouped, or no separators) is accepted, the field auto-inserts colons as you type, and an incomplete address is rejected on submit.

### Changed

- **Stock MAC addresses are stored normalized** — the stock create/update API now stores MAC addresses as `AA:BB:CC:DD:EE:FF`, matching asset handling. Values previously sent in another recognised format are saved in the normalized form.

---

## [2.2.0] - 2026-09-30

### Added

- **Location-scoped work log item report filter** — asset reports can now filter by whether the asset's *location* has a fixed work log item filled in / not filled in (in addition to the existing asset-level filter), e.g. "Recorders in a room where this task hasn't been logged".

### Fixed

- **Schema deploys now use Prisma Migrate instead of `db push`** — `db push` recomputed a live schema diff on every deploy and aborted the whole deploy the instant that diff included an unsafe step, with no partial apply. This broke production when `Asset.lineageId`/`StockItem.lineageId` couldn't be added as a required column to an already-populated table. Schema changes now ship as committed, reviewed migrations applied via `prisma migrate deploy`, with a baseline migration matching the schema already live in production and the pending lineage/repair-status change rewritten as a safe add-nullable → backfill → tighten migration.

---

## [2.1.0] - 2026-09-30

### Added

- **Send assets for repair** — mark an installed asset as In Repair (with an optional note) from the asset detail page. In-repair assets are tracked on a new "In Repair" sidebar page and can be returned to stock, decommissioned, or deleted once resolved.
- **Full asset history** — an asset's detail page now shows a timeline reconstructing its complete lifecycle, including its hops through stock (deployed, returned, redeployed), decommission, and repair.

### Fixed

- **Warranty period wasn't shown on the asset detail page** — the field was tracked and carried through decommission and return-to-stock/deploy, but never rendered anywhere.

---

## [2.0.17] - 2026-09-23

### Fixed

- **Return-to-stock location picker listed every location instead of just stocked ones** — the picker introduced in 2.0.16 defaulted to the full location tree. It now defaults to locations that already hold stock, matching the picker used when adding a stock item directly, with a "show all locations" option to reach the rest.

---

## [2.0.16] - 2026-09-22

### Changed

- **Return-to-stock now requires picking a storage location** — both the single-asset and bulk return-to-stock flows force a storage location choice before confirming. Previously the returned item's location was left unset in stock, so it couldn't be found in a location-based search.

---

## [2.0.15] - 2026-09-21

### Fixed

- **Passkey login could crash instead of failing gracefully** — an authenticator that skipped user verification (as the 2FA-appropriate `userVerification: "discouraged"`/`"preferred"` options invite it to) caused the verify step to throw uncaught, 500ing the route. Now handled the same as any other failed passkey attempt.

---

## [2.0.14] - 2026-09-18

### Added

- **Passkeys as a second factor** — alongside authenticator-app TOTP, users can now register and sign in with a passkey (Touch ID, Windows Hello, security keys). Registerable during mandatory 2FA enrollment or self-service in Settings → Two-Factor Authentication, and usable at login as an alternative to entering a 6-digit code.

### Fixed

- The login audit log always recorded second-factor logins as `"credentials+totp"` regardless of which method was used; it now reflects the actual method (TOTP or passkey).

---

## [2.0.13] - 2026-09-18

### Added

- **Stock — bulk relocate** — select multiple stock items in the stock list and relocate them all to one storage location (or unassign) in a single action.
- **Assets — bulk decommission / bulk return-to-stock** — select multiple assets in a location's Assets tab and decommission or return them to stock as a batch. Assets that fail their own validation (already decommissioned, missing model, deleted mid-flight) are skipped and listed; the rest complete normally.

---

## [2.0.12] - 2026-09-17

### Changed

- **Stock — storage location pickers scoped to locations in use** — the stock list's location filter and the add/edit form's location picker now only list locations that already hold stock, cutting clutter in a large tree. The form picker adds a "Show all locations" toggle to reveal the full tree when assigning the first item to a new location.

---

## [2.0.11] - 2026-09-17

### Added

- **Stock — storage locations** — stock items can now be assigned a physical storage location, picked from the same Location tree used for assets/rooms. The stock list gets a "Storage location" column and a filter, the add/edit form gets a location picker, and the stock CSV export gets a matching column. A location that still holds stock cannot be deleted.

---

## [2.0.10] - 2026-09-04

### Added

- **Prometheus — `sam_worklog_items_by_location`** — new gauge exposing the number of work-log entries recorded per room, labeled with `sam_fi_number`, `sam_location_path`, and `sam_location_name` to match the existing asset gauges for easy joining in Grafana.

---

## [2.0.9] - 2026-09-03

### Added

- **Prometheus scrape templates** — asset types can now override their scrape target template per model, not just per manufacturer. A new `AssetTypeModelTemplate` tier (asset type + manufacturer + model) resolves ahead of the existing manufacturer-level override, so a single brand under one asset type can point different models at different exporters/endpoints. Managed from the asset type settings UI alongside manufacturer overrides.

---

## [2.0.8] - 2026-09-02

### Fixed

- **Prometheus — `sam_asset_info`** — added the missing `sam_location_path` label (e.g. `Campus A / Building 10 / Room 013`). The metric's labels are documented to match the `/api/prometheus/sd` group labels exactly, but this one was missing, so a direct query like `sam_asset_info{sam_criticality=~"HIGH|CRITICAL"}` had no way to show where a device actually is beyond the leaf room name and numeric campus/building codes.

---

## [2.0.7] - 2026-08-20

### Fixed

- **Grafana — "SAM — Firmware" dashboard** — the firmware-version join could fail with `many-to-many matching not allowed` whenever a device's `sam_model` label value changed (e.g. right after a Model Cleanup case-spelling merge). Prometheus treats a changed label as a new time series, so the old one briefly coexists with the new one; the join's right-hand side is now deduplicated with `max by (sam_hostname, version)` so this no longer crashes the panel.

---

## [2.0.6] - 2026-08-20

### Fixed

- **Model Cleanup** — models whose spelling differs only by case (e.g. "PowerEdge R740" vs "poweredge r740") are now flagged as duplicates. The assets table's case-insensitive collation was silently merging these at the database level before the duplicate-detection logic ever saw them.
- `POST /api/models/merge` — merging now matches the exact selected spelling only, so an unselected case-variant row is no longer swept in alongside the checked ones.
- `scripts/normalize-models.mjs` — now actually normalizes case-only spelling variants, as documented; it previously missed them for the same underlying reason.

---

## [2.0.5] - 2026-08-19

### Fixed

- **Asset & stock item forms** — the model combobox no longer fails to open on focus. Its own outside-click dismissal was racing the focus event that opens it, closing the dropdown immediately even though suggestions had already loaded.

---

## [2.0.4] - 2026-08-19

### Fixed

- **Asset & stock item forms** — the model combobox now shows existing spellings immediately on focus, instead of waiting for 2 characters to be typed first.

---

## [2.0.3] - 2026-08-19

### Added

- **Asset & stock item forms** — the "Model" field is now a real combobox: typing shows existing spellings already in use (scoped to the selected type/manufacturer), picking one reuses its exact stored spelling, and adding a new spelling is an explicit "Create ..." action instead of a typo.

### Fixed

- `GET /api/models` — suggestion deduplication is now case/punctuation-insensitive, so the same model stored under two different casings no longer shows up twice in the dropdown.
- Stock item form — the model suggestion dropdown was silently always empty due to a response-shape mismatch with `/api/models`; now fixed.

---

## [2.0.2] - 2026-08-19

### Added

- **Asset form** — the MAC address field now auto-inserts `:` separators every 2 hex digits as you type, instead of requiring them to be typed manually. Existing paste/format validation is unchanged.

---

## [2.0.1] - 2026-08-17

### Added

- **Location reports** — optional location-scope filter (campus, building, or any sub-tree) via a searchable multi-select picker in the report builder, instead of always scanning every leaf location.
- **Per-manufacturer Prometheus scrape template overrides** — different brands under the same asset type can now use a different exporter/endpoint. Configure per-manufacturer overrides alongside an asset type's default scrape template; assets fall back to the type's default when no override matches their manufacturer. Merging two manufacturers now reconciles any conflicting overrides (the target's override wins) instead of failing.

### Fixed

- **`sam-firmware` Grafana dashboard** — firmware panels now read the correct per-vendor metric names (`extron_firmware_info` / `pearl_system_info`) and join against the baseline per-hostname via `group_left`, instead of a Grafana-side join keyed on `sam_model` that collapsed every device sharing a model into one row. Also fixes a PromQL operator-precedence bug in `outdatedWithLatest` that silently dropped `latest_version` from the joined result.

### Performance

- **Location reports** — removed duplicate full-table location scans: ancestor name/id resolution is now a single pass, and the report builder derives location paths in memory instead of re-querying.

---

## [2.0.0] - 2026-08-10

First stable 2.0 release.

### Added

- **`sam-firmware` Grafana dashboard** — every firmware version currently deployed, broken down by asset type and model, plus a "needs update" table of devices whose installed version doesn't match the latest known-good version for their model. That baseline is `ops/jsonnet/lib/firmware-baseline.libsonnet`, a small hand-maintained map — not a live signal, and deliberately separate from SAM's own (removed) FirmwareBaseline feature. It lives in `ops/` only; SAM itself still tracks no baseline.

### Security

- Patched `next-auth` / `@auth/core` (critical): malformed `Authorization: Bearer` headers no longer throw uncaught exceptions in `getToken()`, the email normalizer now runs Unicode normalization before validation (closing a homoglyph `@` bypass), and OAuth state/nonce/PKCE cookies are now bound to the provider that created them. `next` itself is not upgraded this release — its own advisories (Turbopack middleware bypass under single-locale i18n routing, Server Actions DoS/SSRF) don't apply here: SAM sets no `i18n.locales` in `next.config.ts`, and its only Server Action is a trivial locale-cookie setter. Deferred as a follow-up since fixing it requires a `next` upgrade that surfaces unrelated TypeScript regressions in test files.

### Upgrading

1. Redeploy `ops/` (`ops/jsonnet/build.sh`, then the Ansible roles) to pick up the new `sam-firmware` dashboard.
2. No database schema change in this release.

---

## [2.0.0-alpha.7] - 2026-08-07

### Fixed

- CSV import no longer fails with a `locations_fiNumber_key` unique-constraint error when a row's `FI NUMMER` is already assigned to another location — the row is matched to that existing location and applied safely instead of attempting a colliding update.

### Changed

- CSV import now treats `FI NUMMER` as the authoritative match key for locations: if a location already exists with the row's FI number, that location is reused for the asset directly, and its `CAMPUS`/`GEBOUW`/`LOKAAL` text is ignored (so renamed rooms or spelling drift in the export no longer create duplicate locations). Falls back to the previous name-based hierarchy matching when the FI number is absent or unknown.

---

## [2.0.0-alpha.6] - 2026-08-06

### Changed

- **Deleting an asset now asks what you actually want first.** The Delete button (asset table row and asset detail page) opens a dialog offering three choices — return to stock, decommission, or delete — instead of jumping straight to a delete confirmation. Delete is still there for genuine mistakes, but it's listed last and flagged, nudging toward the two options that keep a traceable record. The asset detail page's separate Return-to-stock and Decommission buttons are gone; this one dialog replaces all three.

---

## [2.0.0-alpha.5] - 2026-08-06

### Added

- **`Asset.quantity`** — a real quantity field for bulk items with no individual identity (speakers, batteries, cables). Locked to 1 whenever a serial number, hostname, or MAC address is set, enforced in both the asset form and the API — including a DB-aware check on update, so a partial request can't bypass it by simply omitting the existing serial/hostname/MAC. "Total assets" figures for a location (sidebar tree, locations list, location detail, search) now sum `quantity` instead of counting rows.
- **`assets:migrate-quantity` script** (`npm run assets:migrate-quantity`, dry-run: `npm run assets:migrate-quantity:dry-run`) — one-off migration moving the legacy free-text `"Quantity"` custom field (written by the old CSV import) onto the real field, then deleting it. Flags rather than applies anything unsafe: a value on an asset that also has a serial/hostname/MAC, or a non-numeric value.

### Changed

- CSV import's `QUANTITY` column now sets `Asset.quantity` directly instead of a free-text custom field; ignored (and flagged in the results) on rows that also have a serial number, hostname, or MAC.
- CSV export (active + decommissioned) gained a `QUANTITY` column sourced from `Asset.quantity`, keeping the import/export round-trip lossless.

### Removed

- Dangling `assets:sync-firmware` / `assets:sync-firmware:dry-run` npm scripts left over from the 2.0.0-alpha.4 firmware-currency revert — the script file no longer exists.

### Upgrading

1. `npx prisma db push` — adds `Asset.quantity` (`Int`, default `1`).
2. Optional: `npm run assets:migrate-quantity:dry-run` then `npm run assets:migrate-quantity` to move any existing `"Quantity"` custom field values onto the new column.

---

## [2.0.0-alpha.4] - 2026-08-05

Reverts the monitoring summary and firmware currency features shipped in
2.0.0-alpha.1. The plain "open in Grafana" links introduced alongside them are
unaffected — they always came from the generic location/hostname URL
templates, not from this code.

### Removed — Monitoring

- The monitoring summary on location and asset pages (device counts and
  availability read directly from `room:*`), and the per-user
  expanded/collapsed/hidden preference under Settings → Profile.
- `lib/prometheus-query.ts`, `components/monitoring/*`, `PROMETHEUS_URL` and
  `PROMETHEUS_TOKEN`.

### Removed — Firmware currency (NIS2)

- Firmware baselines admin screen, `assets:sync-firmware`, manual attestation
  on the asset page, and the firmware section of the NIS2 compliance
  dashboard (outdated / evidence expired / unmeasured).
- `FirmwareBaseline`, `FirmwareSource`, and `Asset.firmwareVersion` /
  `firmwareCheckedAt` / `firmwareSource` / `firmwareAttestedById`.
- `sam_asset_firmware_status`, `sam_asset_firmware_info`,
  `sam_firmware_baseline_info` and `sam_assets_firmware` from
  `/api/prometheus/metrics`. `sam_asset_info`, `sam_asset_maintenance` and
  `sam_asset_end_of_support_timestamp` are unaffected.

### Changed

- `sam-fleet` and `sam-device` Grafana dashboards: the baseline-comparison
  firmware panels are replaced with a browsable table/stat of raw
  `device_firmware_info`, read straight from exporters — there is no
  approved-baseline concept left anywhere in the system. The
  `room:firmware_outdated:count` / `room:firmware_unmeasured:count` recording
  rules are removed accordingly.

### Upgrading

1. `npx prisma db push` — drops `firmware_baselines`, four
   `assets.firmware*` columns, and `users.monitoringPanel`. **Destructive**:
   back up first if you want that data kept.
2. Redeploy `ops/` (`ops/jsonnet/build.sh`, then the Ansible roles) to update
   the fleet/device dashboards and drop the firmware recording rules.
3. `PROMETHEUS_URL` / `PROMETHEUS_TOKEN` are no longer read; safe to remove
   from your environment.

---

## [2.0.0-alpha.3] - 2026-08-03

### Fixed

- The asset table on a location page had no default sort — assets rendered in whatever order the API returned them (effectively insertion order). Now defaults to type, ascending; column sorting still works as before.

---

## [2.0.0-alpha.2] - 2026-08-03

### Fixed

- **Editing an asset could silently clear its type, owner, supplier or criticality.** The edit dialog applied the fetched asset's values before the async-loaded dropdown lists (asset types, users, suppliers) finished populating their `<Select>` options; once the matching option mounted, Radix fired a spurious `onValueChange("")` that wiped the field. Most visible when changing an unrelated field like manufacturer.

---

## [2.0.0-alpha.1] - 2026-07-30

First alpha of the 2.0 line: monitoring and firmware currency. **Pre-release —
the schema changes and the operational steps below have been exercised in
development only.**

### Added — Monitoring

- **Per-asset series in `/api/prometheus/metrics`.** `sam_asset_info` publishes the *expected* set of monitored assets from SAM's inventory, alongside `sam_asset_maintenance` and `sam_asset_end_of_support_timestamp`. Until now the endpoint emitted only aggregates, so nothing could answer "which devices are offline" — `up == 0` covers only targets service discovery already advertises, and assets in rooms flagged in maintenance are dropped from SD entirely. Every "expected but not reporting" query joins against this set.
- **Monitoring configuration as code** in the new `ops/` directory: Prometheus recording and alert rules, three Grafana dashboards (fleet, room, device) built from jsonnet, and two Ansible roles that deploy them through Grafana's file provisioning. Dashboards are read-only in the UI; `ops/jsonnet/build.sh` plus a clean `git diff` is what makes "recreate at any time" verifiable. promtool unit tests cover the down / maintenance / never-scraped split.
- **Monitoring summary on location and asset pages** — device counts and availability read directly from the `room:*` recording rules (`PROMETHEUS_URL`), rendered in SAM's own styling. Each user chooses expanded, collapsed or hidden under **Settings → Profile**; hidden skips the query entirely.
- **Location URL template** (Administration → Settings) alongside the existing hostname and MAC templates, with `{fi_number}`, `{location_name}` and `{location_id}`. Points anywhere; pointed at Grafana it adds a *Monitoring* badge to the location page.

### Added — Firmware currency (NIS2)

- **Firmware baselines** (Administration → Firmware Baselines) — the approved version per asset type, optionally narrowed to one model. *Firmware in the field* lists the versions devices actually report, grouped by type and model, with one-click creation of a baseline at the highest version seen.
- **`assets:sync-firmware`** reads `device_firmware_info` from Prometheus into `Asset.firmwareVersion`. The comparison happens in SAM, not in PromQL — PromQL cannot order version strings, and NIS2 wants an auditable record rather than a figure reconstructed from a dashboard.
- **Manual attestation** — devices with no API can never report firmware, so anyone but a Viewer can record a version on the asset page, stored with who and when. A device that later gains an API has its attestation replaced by the measured value.
- **Six firmware states, not two.** Only *compliant* (at or above baseline) is evidence of currency. *Outdated*, *stale* (reading older than `compliance.firmwareMaxAgeDays`, default 90), *unknown* (versions that cannot be ordered), *unclassified* (no baseline) and *no_data* (nothing ever established) are each counted separately, because reporting any of them as compliant would overstate coverage — most importantly for blackbox-probed devices, which can never self-report.
- **Firmware on the compliance dashboard** — outdated, evidence expired, and unmeasured, the last stating *measured coverage*: the share of assets whose currency can be judged at all, and the denominator every other firmware figure should be read against.

### Added — Development

- Grafana, a Prometheus rules mount and a **mock device exporter** in the dev stack, so the whole path — scrape template → service discovery → labels → recording rules → dashboards — can be exercised without reachable AV hardware.

### Changed

- **Remove `regex: "sam_(.*)" / action: labelmap` from your `scrape_configs`.** Prometheus already attaches every non-`__` SD group label to the scraped series, and `labelmap` *copies* rather than renames — leaving every device series carrying both `sam_model` and `model`, `sam_hostname` and `hostname`. Doubled cardinality, and the unprefixed copies can collide with labels an exporter sets natively. The documented examples previously showed this rule.
- **Exporter contract:** custom exporters should emit `probe_success`, not `<vendor>_probe_success`, matching blackbox_exporter. Vendor prefixes stay on genuinely vendor-specific metrics. A transitional recording rule bridges exporters that have not migrated.

### Fixed

- `prisma db push --skip-generate` fails on Prisma 7, which removed the flag. Affected both the dev image and `sam.nomad`'s prestart migrate task, so the next production deploy would have failed.
- The dev Vault healthcheck ran `vault status` without `VAULT_ADDR`, so the container never reported healthy and `app` never started.
- Scrape-template documentation advertised a `{vault_<key>}` substitution that does not exist — only `{vault_path}` is supported, and any other `{vault_*}` placeholder is passed through literally. The schema comment also showed `__param_target__`, which produces a query parameter named `target__`.

### Upgrading

1. `npx prisma generate && npx prisma db push` — adds `FirmwareBaseline`, firmware fields on `Asset`, and `User.monitoringPanel`.
2. Set `PROMETHEUS_URL` (and `PROMETHEUS_TOKEN` if required) for the monitoring summaries. Both are optional; without them the summary reports that it is not configured.
3. Deploy the Prometheus rules from `ops/` — every monitoring figure reads `room:*`.
4. Remove the `labelmap` relabel rule from your `scrape_configs` (see **Changed**).

---

## [1.6.0] - 2026-07-10

### Added — NIS2 compliance features
- **Authentication audit events** — successful logins, failed logins (with reason, including failed and rate-limited 2FA codes), and logouts are recorded in the audit log and forwarded to syslog like every other entry.
- **Asset owner** — assets carry a responsible person (soft user reference). A configurable default owner (e.g. a team account) is applied to newly created assets when none is chosen.
- **Criticality classification** — LOW/MEDIUM/HIGH/CRITICAL, with a default per asset type and an optional per-asset override; reports and the compliance dashboard use the effective value.
- **End-of-support tracking** — per-asset end-of-support date; assets past it are highlighted on the detail page and counted on the compliance dashboard.
- **Suppliers** (Administration → Suppliers) — supplier entities with contract reference, contact info, and a *default window*: assets created within the window without an explicit supplier are assigned it automatically (manual create, CSV import, stock deploy). Overlapping windows are rejected; per-asset override always possible.
- **Structured disposal evidence** — decommissioning now requires a disposal method (wiped/destroyed/returned/resold/other) and records who decommissioned the asset; both appear on the asset page and in the decommissioned CSV export. Reinstating clears them.
- **Audit log retention** — configurable retention (default 730 days) enforced by the new `scripts/purge-audit.mjs` cron script; unforwarded rows are never purged while syslog forwarding is configured. No delete API exists.
- **Access review** — users gain a *last login* timestamp (shown and sortable in the user table) and an ADMIN-only CSV export (name, email, role, provider, 2FA status, last login).
- **Global 2FA enforcement** — a settings toggle forces every local (credentials) account without TOTP into 2FA setup at next login.
- **Signed inventory snapshots** — `GET /api/export/snapshot` returns a point-in-time JSON inventory (session or export-token auth); `scripts/export-backup.mjs` now also writes the JSON snapshot plus a SHA-256 manifest alongside the CSV backup.
- **Compliance dashboard** (Administration → Compliance) — stat cards for assets without owner/classification, past end-of-support, locations missing their periodic inventory review, local users without 2FA, and the audit forwarding backlog, each with expandable sample lists. The hostname compliance report moved onto the same page. All counts are also exposed as Prometheus gauges (`sam_assets_missing_owner`, `sam_users_credentials_without_2fa`, …).
- **CSV round-trip** — the asset import/export format gained `OWNER` (email), `CRITICALITY`, `END_OF_SUPPORT`, and `SUPPLIER` columns; reports gained supplier/criticality/end-of-support filters and columns.
- New settings card **Security & compliance** (Administration → Settings): global 2FA requirement, audit retention days, default asset owner, review work-log item and review period.

---

## [1.5.0] - 2026-07-08

### Added
- New **Administration → Compliance** report showing, per asset type, the share of active hosts whose hostname matches the configured pattern — for demonstrating NIS2 compliance. Types without a configured pattern are measured against the generic FQDN check. Expand any type to see the non-compliant hosts, or export every non-compliant host as CSV. Assets with no hostname are reported separately and excluded from the rate.
- **Decommissioned CSV export** (Administration → Export) — a dedicated download of decommissioned assets, with decommission date, note, and last-location snapshot columns.
- **Stock CSV export** (Administration → Export) — a download of the current stock inventory.

### Changed
- The main CSV export is now explicitly the **active-asset** export: it contains only installed assets (assets in rooms that are in maintenance still count as active); decommissioned assets are available through the separate decommissioned export.

---

## [1.4.1] - 2026-07-07

### Fixed
- Creating a new asset no longer shows leftover data from a previous entry. If a create form was filled in and then dismissed without saving (Cancel or clicking outside), reopening it now starts blank instead of retaining the earlier values.

---

## [1.4.0] - 2026-07-06

### Added
- Asset **model names** get consistency tooling: when a model name similar to an existing one is entered, the asset form now shows a "Did you mean an existing model?" prompt offering to reuse the existing spelling — a soft warning only, you can still keep your own text.
- New **Administration → Model Cleanup** page: review clusters of similar-but-not-identical model spellings (asset count, type(s), and manufacturer(s) shown as context), pick or type the correct spelling, exclude individual entries that don't actually belong together, and merge with one click.
- **Rename a model** — from the same page, search for and batch-rename any model directly, including ones with no detected duplicates (e.g. a single consistently-misspelled entry).
- New maintenance script `assets:normalize-models` (`--dry-run` supported) auto-merges model spellings that differ only by case, whitespace, or punctuation.

---

## [1.2.0] - 2026-07-06

### Added
- Asset types can now define a **hostname format** (regular expression, configured under Administration → Asset Types). When set, hostnames for assets of that type must match it (case-insensitive); types without one fall back to the existing generic FQDN check.
- Hostnames are now **globally unique** across every asset, including decommissioned ones, so a hostname is never silently reused — attempting to reuse one returns a 409 conflict.

---

## [1.1.0] - 2026-06-29

### Added
- Asset reports gain a **Work log item** filter field with *is filled in* / *is not filled in* operators. Picking a [fixed work log item](doc/sam/user-guide/work-logs.md) restricts the report to assets that do (or do not) have a work log entry tagged with that item. Combine it with an asset-type filter to track a recurring work task across every asset of one type (e.g. *all projectors whose firmware-check item is not filled in*).

---

## [1.0.14] - 2026-06-24

### Fixed
- Prometheus now scrapes the **exporter** instead of the device for asset types whose scrape template sets `__address__`. Previously the device hostname was always used as the target group address, so a template pointing Prometheus at an external exporter was silently ignored and Prometheus connected directly to the device (e.g. `dial tcp …: no route to host`). The template `__address__` now becomes the scrape target, and any `http(s)://` scheme is lifted into the `__scheme__` label.
- Corrected scrape-template documentation and UI examples: Prometheus URL parameters use `__param_<name>` (e.g. `__param_target`), not `__param_<name>__`. The trailing `__` produced a malformed parameter name (`target__`). **Migration:** update existing asset-type templates to drop the trailing `__` from any `__param_*` lines.

---

## [1.0.13] - 2026-06-18

### Security
- Device credentials are no longer rendered into the Prometheus HTTP Service Discovery output. Previously `/api/prometheus/sd` fetched each device's secret from Vault and embedded the password in `__param_password__` labels, exposing every credential in plaintext to anyone holding `PROMETHEUS_SD_TOKEN` (and in Prometheus's own service-discovery debug pages and logs).

### Changed
- Scrape target templates now pass a non-secret `{vault_path}` reference instead of `{vault_<key>}` secret placeholders. The external exporter resolves the actual credential from Vault itself using its own Vault access. SAM no longer reads device passwords; its only Vault use is the asset-form **Test** button (lists key names, never values). **Migration:** update existing asset-type templates — replace `__param_user__={vault_username}` / `__param_password__={vault_password}` with `__param_vault_path__={vault_path}` (or the param your exporter expects).

---

## [1.0.12] - 2026-06-15

### Added
- Stock items now have an optional **MAC address** field on the create and edit forms. The MAC is stored on the item and carried over to the asset when a single unit is deployed (matching the existing hostname and custom-field carry-over behaviour).

---

## [1.0.11] - 2026-06-10

### Fixed
- Forms no longer crash when the browser's automatic page translation (Google Translate, Edge, Chrome built-in) is enabled. Translation rewrites the DOM text nodes, which broke React reconciliation on any form with conditional text — observed as 2FA setup and work log entry creation failing. The root `<html>` element now sets `translate="no"`, disabling browser auto-translation app-wide (the app already provides its own localisation via next-intl, so no translation capability is lost).

---

## [1.0.10] - 2026-06-09

### Fixed
- FI number validation now accepts a 2- or 3-digit room (last) segment, e.g. `14.10.100.13` as well as `14.10.100.013`. Previously the location form, the create/update location API, and CSV import all required exactly 3 digits, rejecting valid 2-digit room numbers. Existing 3-digit values remain valid.

---

## [1.0.9] - 2026-06-08

### Added
- **Fixed work log items.** Admins can define a list of reusable work log items (e.g. *Review asset list*) under **Admin → Settings → Work log items**. When adding a work log entry on a location or asset, technicians can tag it with one of these items; the description then becomes optional (the item alone records the entry). Managed via `GET/POST /api/work-log-items` and `PUT/DELETE /api/work-log-items/[id]` (admin only).
- **Location reports.** The report builder gains a report-type selector. *Location* reports produce a coverage matrix over the fixed work log items: every leaf location (no sub-locations) is a row and each selected item is a column showing whether it is filled in (with the date of the most recent entry) or not. Rows are grouped by campus then building, with rooms alphabetical. A **Show** filter limits rows to all / only filled / only not filled, and an optional **time window** (e.g. *within the last 1 year*) makes the check periodic — combine it with *Only not filled in* to list locations whose review is overdue. Results export to CSV.

---

## [1.0.8] - 2026-06-05

### Changed
- Deleting a location that has sub-locations is now possible. The confirmation dialog shows an extra checkbox requiring you to acknowledge that every sub-location — and all assets and attachments they contain — will be permanently deleted and cannot be recovered. The `DELETE /api/locations/[id]` endpoint accepts a `?cascade=true` flag that removes the whole sub-tree transactionally; without it, deleting a location with children still returns `400 HAS_SUBLOCATIONS`.

---

## [1.0.7] - 2026-06-05

### Changed
- The `sync-lokalen` maintenance script now also corrects the parent **building** and **campus** location names when they differ from the lokalen.ugent.be portal (previously it only warned). It additionally fills in their FI numbers, derived from the room's FI number: the campus gets the first group followed by zeroes (e.g. `14.00.000.000`) and the building the first two groups followed by zeroes (e.g. `14.10.000.000`).

---

## [1.0.6] - 2026-06-02

### Added
- Renaming a location to a name that already exists under the same parent now offers to **merge** the two instead of creating a duplicate. Confirming moves the edited location's assets, sub-locations, attachments and work logs into the existing location and deletes the edited one. A new `POST /api/locations/[id]/merge` endpoint performs the merge transactionally and rejects self/cross-parent merges.

---

## [1.0.5] - 2026-06-02

### Added
- Move a location to a new parent from the location detail page. The picker excludes the location itself, its descendants, and its current parent. When the location (or its sub-locations) has assets, a confirmation dialog warns that the assets move along with it. The API guards parent changes server-side, rejecting cycles (moving a location into itself or one of its own sub-locations).

### Fixed
- The asset detail action toolbar could push the **Move** button off-screen for assets with long names; the toolbar now wraps so all actions stay reachable.

---

## [1.0.4] - 2026-06-02

### Changed
- Listing/data views (Locations, Audit Log, Users, Asset Types) now fill the full available width instead of being constrained by a fixed `max-w-*` wrapper. Forms remain narrow for readability.

---

## [1.0.3] - 2026-06-01

### Fixed
- Maintenance scripts run via Nomad Actions failed with `ERR_MODULE_NOT_FOUND` for the generated Prisma 7 client. The shared `_prisma.mjs` helper now self-registers the tsx loader (so plain `node` invocations without `--import tsx/esm` work) and resolves the generated client from either the dev (`../generated/prisma`) or Docker runner (`scripts/generated/prisma`) layout. Fixes every Nomad maintenance action.

### Added
- Nomad Actions for the `resolve-ip-hostnames` migration script (dry-run and apply).

---

## [1.0.2] - 2026-06-01

### Added
- `scripts/resolve-ip-hostnames.mjs` — migration helper that reverse-DNS resolves bare IP addresses left in `Asset.hostname` by older imports and rewrites them to the resolved FQDN. Supports `--dry-run`, `--asset-id`, `--dns-server`, and `--timeout`. npm aliases: `assets:resolve-hostnames` / `:dry-run`.

### Fixed
- Attachment preview navigation arrows were invisible in dark mode (hardcoded white background); now use theme tokens.

---

## [1.0.1] - 2026-06-01

### Added
- Attachment preview dialog now navigates between images: prev/next arrows, ← → arrow keys, wrap-around, and a position counter. Cycles only through previewable images.

### Tests
- Raised coverage above the 80% gate with meaningful tests.

---

## [1.0.0-rc.7] - 2026-05-29

### Added
- Audit log now records all remaining user actions; added audit smoke tests.

### Fixed
- Footer date/time is localized to the app locale instead of the browser default.
- Branding logo replaces the Monitor icon only; the title text is always shown.

---

## [1.0.0-rc.6] - 2026-05-29

### Added
- Configurable branding: custom title, logo, favicon, and per-environment background.

---

## [1.0.0-rc.5] - 2026-05-29

### Added
- Reports: last-changed filter and column.

---

## [1.0.0-rc.4] - 2026-05-28

### Fixed
- Jira: show the link when only `JIRA_BASE_URL` is configured.
- Reports: replaced the "view" text button with an icon; run button is icon-only for consistency.
- Stock: table state now syncs after `router.refresh()`.
- Layout: footer moved outside the scroll region so it spans the full width.
- i18n: added the `reinstate` key to the decommissioned namespace.

### Changed
- `docker-build.sh`: added `--help`/`-h` usage documentation.

---

## [1.0.0-rc.2] - 2026-05-27

### Added
- Layout: footer with a live clock and the app version.

### Fixed
- Stock: added `typeId` and `manufacturerId` to the `StockItem` type.
- Reports: run button is now icon-only for consistency.

### Changed
- Added `docker-build.sh` for local CI-equivalent builds.

---

## [1.0.0-rc.1] - 2026-05-27

### Added
- Reports: show the full location path in report output.

### Fixed
- Asset types: resolved the `prometheusExposed` client mismatch and i18n variable.
- Stock: added the missing GET handler for a stock item by id; edit dialog now populates and shows current type and manufacturer values.
- Reports: delete button is red to match other pages.
- i18n: translated remaining hardcoded strings in the work log and asset form, the work log search placeholder, and the sublocation deletion error message.

---

## [0.2.0-beta.10] - 2026-05-26

### Added
- Assets: type-based icon instead of a fixed monitor icon.
- Assets: manufacturer field is now an autocomplete combobox; model autocomplete is filtered by type/manufacturer and prepopulated on select.
- i18n: translated form validation error messages.
- `scripts/reset-password.mjs` — admin password reset script.

### Fixed
- Scripts: fixed the tsx loader.

---

## [0.2.0-beta.9] - 2026-05-21

### Added
- Search: results paginate beyond 50 assets / 20 locations.

### Tests
- Added unit tests for the paginated search API.

---

## [0.2.0-beta.8] - 2026-05-19

### Added
- Asset types: `prometheusExposed` toggle for Service Discovery filtering.
- Asset types: offer to merge when renaming to an existing type name.

### Changed
- `sync-lokalen`: preserves existing address data and images.
- CI: added `workflow_dispatch` to the Docker workflow for manual triggers.

---

## [0.2.0-beta.7] - 2026-05-13

### Fixed
- Docker: updated maintenance scripts for Prisma 7.

### Security
- Override `@hono/node-server` to `>=1.19.13`.

---

## [0.2.0-beta.6] - 2026-05-13

### Fixed
- Build (Prisma 7): replaced all `@prisma/client` imports with `@/generated/prisma/client`, aliased `@prisma/client` → `generated/prisma/client.ts` in webpack, and added `mariadb` and `@prisma/adapter-mariadb` to `serverExternalPackages`.

---

## [0.2.0-beta.5] - 2026-05-13

### Changed
- Upgraded Prisma 6 → 7.

### Fixed
- Dark mode: amber/decommission button hover and warning colors are now readable.
- SSR: resolved hydration mismatches and a script tag warning.
- Audit: moved the `key` prop to the Fragment to silence the React list-key warning.
- i18n: escaped ICU placeholders in `hostnameTemplateHelp` and `macAddressTemplateHelp`.

---

## [0.2.0-beta.4] - 2026-05-13

### Added
- Profile: dark mode and location navigation preferences.
- This changelog (`CHANGELOG.md`).

### Fixed
- Map: proxy Nominatim geocoding through `/api/geocode`.

---

## [0.2.0-beta.3] - 2026-05-12

### Added
- Nomad Actions for all maintenance scripts: `sync-lokalen` (dry-run / metadata-only / full), `add-location-links`, `export-backup`, `forward-audit`, `clear-import-data`
- New `prod-deps` Dockerfile stage; scripts and their production dependencies are layered into the runner image under `scripts/node_modules/` for Nomad Action compatibility

### Fixed
- `sync-lokalen`: city and country are now hardcoded to Gent / Belgium (all UGent locations)
- Nomad actions use full binary path `/usr/local/bin/node` for compatibility

### Changed
- `jsdom` moved from devDependencies to dependencies (required at runtime by `sync-lokalen.mjs`)

---

## [0.2.0-beta.2] - 2026-05-12

### Fixed
- Restore missing `prisma` import in `app/page.tsx` (broke production build)
- Add missing `macAddressUrlTemplate` prop to `AssetTable` interface (broke TypeScript build)

---

## [0.2.0-beta.1] - 2026-05-12

### Added
- `scripts/sync-lokalen.mjs` — crawls `lokalen.ugent.be` per FI number to sync location name (room part only, strips building/campus suffixes), street address, and photos; validates ancestor hints against the location tree; supports local and S3 storage; handles Apache Wicket session cookies automatically
- Maintenance scripts documentation page under `doc/sam/technical/scripts.md`

### Fixed
- Search results: location asset count now uses a recursive CTE to include all descendant installed assets (was always showing 0 for container locations)
- Login redirect now always lands on the all-locations overview instead of the first location in the tree

### Changed
- Moved from alpha to beta

---

## [0.2.0-alpha.6] - 2026-05

### Added
- Confluence documentation sync via `@telefonica/markdown-confluence-sync`
- CI workflow: skip build/test on documentation-only changes

### Fixed
- Various Confluence sync configuration fixes (auth, workflow triggers, config format)
- ESLint: resolved all errors and warnings (`--max-warnings 0`)
- `fix(attachments)`: allow editing URL on link attachments

---

## [0.2.0-alpha.4] - 2026-05

### Added
- Audit log: meaningful change details for asset mutations across all write routes

---

## [0.2.0-alpha.3] - 2026-05

### Fixed
- Build: remove duplicate `useTranslations` import in move-asset-dialog

---

## [0.2.0-alpha.2] - 2026-05

### Added
- Attachment display names, descriptions, and image previews in gallery
- Column sorting on all data tables

### Fixed
- Mobile: replaced first-location redirect with expandable location tree browser

---

## [0.2.0-alpha.1] - 2026-05

### Added
- Internationalization (next-intl) with English (default) and Dutch
- Stock and decommissioning system with dedicated sidebar section
- S3-compatible storage backend abstraction (local and S3 drivers)
- Audit log forwarding to rsyslog (RFC 5424, UDP/TCP/TLS)
- `scripts/forward-audit.mjs` maintenance script

### Fixed
- Docker build: remove `next/font/google` (network unavailable at build time)
- Sidebar client manifest error (extract `StockNavItems` to own file)
- Various layout and routing fixes
