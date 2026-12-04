# Model photos, model SKU and stock detail page — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Models get an optional SKU and an ordered set of photos (maintainer-managed); the photos and SKU show on the asset detail page and on a new stock detail page with history; SKU is searchable (assets + a new stock result group), shown in the model picker and exported in CSV.

**Architecture:** New `ModelImage` table and `/api/models/[id]/images/*` routes that reuse the storage driver and upload policy but never touch `/api/attachments/*`. A shared `ModelPhotos` display component (main photo + thumbnails + the existing lightbox, generalised to take an image URL) is used by the asset page and the new `app/(dashboard)/stock/[id]` page. Merge/fold paths move image rows before deleting the source model.

**Tech Stack:** Next.js 16 route handlers, Prisma 7 / MySQL 8, Zod v4, next-intl v4, React 19, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-04-model-images-and-sku-design.md`

## Global Constraints

- Follow AGENTS.md: async `params`, `readJsonBody` + `invalidInput`, error body `{ error, code?, details? }`, `idSchema` / `MAX_ID_LENGTH` for ids, length caps on every string, `DELETE` returns `{ ok: true }`, `logAudit` on every write, clients use `apiFetch` / `useApiErrorToast`, never `fetch`.
- Photo writes and SKU writes: `canManageCatalog`. Photo reads: any `auth()` session. Stock actions on the detail page: `canEdit`.
- Photo types: `image/jpeg`, `image/png`, `image/webp` only; extensions `.jpg .jpeg .png .webp`; size cap `MAX_ATTACHMENT_BYTES` (50 MB); bytes checked with `contentMatchesType()`; name via `safeFilename()`.
- SKU: optional, trimmed, max 100 chars, empty → `null`, **not unique**.
- Storage keys: `models/<modelId>/<uuid><ext>`, modelId must match `^[a-zA-Z0-9_-]+$`.
- Migration via `npm run db:migrate` (named `add_model_sku_and_images`), committed with the schema. Never `db push`.
- Every new UI string in both `messages/en.json` and `messages/nl.json`.
- `npm test` green after every task; `npm run test:coverage` ≥ 80% at the end.
- Do not route model photos through `/api/attachments/*` or change its role checks.

## Review Focus

1. **Spoofed or disallowed uploads** (GIF, SVG, PDF, or a script sent as `image/png`) → 400, nothing stored. Pinned in Task 3.
2. **Merging or folding a model that has photos** → photo rows move to the target *before* the source model is deleted (cascade would otherwise drop the rows and orphan the files). Pinned in Task 4.
3. **Fetching or deleting an image through a different model's URL** (`/api/models/A/images/<image of B>`) → 404, no bytes, no delete. Pinned in Task 3.
4. **Reorder body that isn't exactly the model's image ids** (missing, extra, duplicated, foreign id) → 400, positions unchanged. Pinned in Task 3.
5. **Stock detail page for an id that doesn't exist** (deleted elsewhere, or after a full deploy) → Next `notFound()`; after Delete on the page → navigate to `/stock`. Pinned in Task 8.

---

## File Structure

| File | Responsibility |
|---|---|
| `prisma/schema.prisma`, `prisma/migrations/<ts>_add_model_sku_and_images/` | `Model.sku`, `ModelImage` |
| `lib/models/images.ts` (new) | Photo upload policy constants, storage-key builder, `MODEL_IMAGES_INCLUDE`, `moveModelImages`, `inheritSku` |
| `lib/schemas/model.ts` (new) | `skuSchema` shared by model create/update routes and the form |
| `app/api/models/route.ts`, `app/api/models/[id]/route.ts` | SKU on create/update/list; delete removes files |
| `app/api/models/[id]/images/route.ts` (new) | GET list, POST upload |
| `app/api/models/[id]/images/[imageId]/route.ts` (new) | GET bytes, DELETE |
| `app/api/models/[id]/images/order/route.ts` (new) | PUT reorder |
| `app/api/models/[id]/merge/route.ts`, `lib/models/reassign.ts` | move photos + SKU fallback |
| `components/admin/catalog/model-form-dialog.tsx`, `models-client.tsx`, `app/(dashboard)/admin/models/page.tsx` | SKU field/column |
| `components/admin/catalog/model-photos-manager.tsx` (new) | upload / delete / make-main inside the model dialog |
| `components/inventory/model-autocomplete.tsx`, `app/api/models/route.ts` | SKU in picker |
| `components/attachments/attachment-lightbox.tsx`, `attachment.ts` | lightbox takes an optional `src` function |
| `components/inventory/model-photos.tsx` (new) | read-only main photo + thumbnails + lightbox |
| `lib/assets/include.ts`, `components/assets/asset-detail-client.tsx`, `asset-detail-data.ts` | photos + SKU on asset page |
| `components/assets/asset-history-timeline.tsx`, `app/api/stock/[id]/history/route.ts` (new) | timeline takes a URL; stock history |
| `lib/stock/include.ts`, `app/(dashboard)/stock/[id]/page.tsx` (new), `components/stock/stock-detail-client.tsx` (new), `components/stock/stock-initial-data.ts` (new), `components/stock/stock-item-table.tsx` | stock detail page + row link |
| `app/api/search/route.ts`, `components/search/search-results.tsx` | SKU on assets, stock group |
| `lib/csv/export.ts` | SKU column in asset + stock CSV |
| `lib/mcp/tools.ts` | `sku` in `list_models` |
| `doc/sam/...` | docs |

---

### Task 1: Schema, SKU on the model API, MCP

**Files:**
- Modify: `prisma/schema.prisma` (Model, User relation `modelImages ModelImage[]`), new migration folder
- Create: `lib/schemas/model.ts`
- Modify: `app/api/models/route.ts`, `app/api/models/[id]/route.ts`, `app/(dashboard)/admin/models/page.tsx` (select `sku`), `lib/mcp/tools.ts`
- Test: `__tests__/lib/schemas/model.test.ts`, `__tests__/api/models/models.test.ts`, `__tests__/api/models/models-id.test.ts`, the existing MCP tools test

**Interfaces:**
- Produces: Prisma `Model.sku: string | null`; `ModelImage { id, modelId, filename, originalName, mimeType, size, position, uploadedById, createdAt }` (exactly the spec's block, `onDelete: Cascade` on model, `@@index([modelId, position])`, `@@map("model_images")`).
- Produces: `export const skuSchema` in `lib/schemas/model.ts` — `z.string().trim().max(100)` transformed `"" → null`, `.nullable().optional()`.
- Produces: `GET /api/models` items gain `sku: string | null`; `q` matches `name` **or** `sku`.

- [ ] **Step 1:** Add schema changes; run `npm run db:migrate -- --name add_model_sku_and_images`. Expected: migration created and applied; `prisma generate` ran. Both changes are additive (nullable column, new table), so no hand-editing.
- [ ] **Step 2: Failing tests**
  - `skuSchema`: `"  ABC-1 "` → `"ABC-1"`; `""` → `null`; `null` → `null`; 101 chars → fails; `undefined` → `undefined`.
  - `POST /api/models` with `sku: " 6511437 "` → `prisma.model.create` called with `data` containing `sku: "6511437"`; with `sku: "x".repeat(101)` → 400.
  - `PUT /api/models/[id]` with a changed SKU → `logAudit` detail `changes` contains key `"SKU"`; with `sku` omitted → `update` data has `sku: null` (the dialog always sends the full record; same as `documentationUrl`).
  - `GET /api/models?q=6511` → `findMany` `where` contains `OR: [{ name: { contains: "6511" } }, { sku: { contains: "6511" } }]`; response items include `sku`.
  - MCP `list_models` selects and returns `sku`; `q` also matches `sku`.
- [ ] **Step 3:** Run `npx vitest run __tests__/lib/schemas/model.test.ts __tests__/api/models` → FAIL.
- [ ] **Step 4:** Implement. Audit label `"SKU"` in the PUT `auditChanges` list.
- [ ] **Step 5:** Run the same command → PASS; then `npm test` → all pass.
- [ ] **Step 6: Commit** `feat(models): optional SKU and ModelImage table`

---

### Task 2: Model photo helpers

**Files:**
- Create: `lib/models/images.ts`
- Test: `__tests__/lib/models/images.test.ts`

**Interfaces:**
- Produces:
  - `MODEL_IMAGE_MIME_TYPES: Set<string>` = jpeg, png, webp
  - `MODEL_IMAGE_EXTENSIONS: Set<string>` = `.jpg .jpeg .png .webp`
  - `modelImageKey(modelId: string, originalName: string): string | null` — `null` when modelId fails `^[a-zA-Z0-9_-]+$`; else `models/<modelId>/<randomUUID()><ext>` where ext is the lower-cased extension if in `MODEL_IMAGE_EXTENSIONS`, else `""`.
  - `MODEL_IMAGES_INCLUDE = { images: { orderBy: { position: "asc" }, select: { id: true, originalName: true, mimeType: true, size: true, position: true } } } satisfies Prisma.ModelInclude`
  - `type ModelImageSummary = { id: string; originalName: string; mimeType: string; size: number; position: number }`
  - `moveModelImages(tx: Prisma.TransactionClient, fromModelId: string, toModelId: string): Promise<number>` — appends source images after the target's (target's max position + 1, keeping source order); returns count moved.
  - `inheritSku(tx: Prisma.TransactionClient, fromModelId: string, toModelId: string): Promise<void>` — sets target `sku` to source `sku` only when target's is `null` and source's is not.

- [ ] **Step 1: Failing tests** (mock a `tx` object with `vi.fn()`s):
  - `modelImageKey("mo1", "Front.JPG")` matches `/^models\/mo1\/[0-9a-f-]{36}\.jpg$/`; `("mo1", "x.php")` ends in the uuid with no extension; `("../x", "a.png")` → `null`.
  - `moveModelImages`: target has positions 0,1; source has 0,1 → source images updated to positions 2,3 with `modelId` = target; returns 2. Source with no images → 0, no updates.
  - `inheritSku`: target null + source "A" → update target sku "A"; target "B" + source "A" → no update; both null → no update.
- [ ] **Step 2:** `npx vitest run __tests__/lib/models/images.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5: Commit** `feat(models): photo storage keys and merge helpers`

---

### Task 3: Model photo routes

**Files:**
- Create: `app/api/models/[id]/images/route.ts`, `app/api/models/[id]/images/[imageId]/route.ts`, `app/api/models/[id]/images/order/route.ts`
- Test: `__tests__/api/models/model-images.test.ts` (copy the storage-driver mock pattern from `__tests__/api/attachments/attachments.test.ts`)

**Interfaces:**
- Consumes: Task 2 helpers; `attemptStorage`, `attemptStorageRead`, `getStorageDriver` (`lib/uploads/storage.ts`); `contentMatchesType`, `safeFilename`, `MAX_ATTACHMENT_BYTES` (`lib/uploads/policy.ts`); `formFile`, `readFormData` (`lib/route-helpers.ts`).
- Produces:
  - `GET /api/models/[id]/images` → `ModelImageSummary[]` ordered by position; 404 `notFoundResponse("Model")`.
  - `POST` multipart field `file` → 201 `ModelImageSummary`, position = current count. Store first; if the row create fails, delete the stored object (same pattern as `app/api/attachments/route.ts`).
  - `GET /api/models/[id]/images/[imageId]` → bytes, `Content-Type` from row, `Content-Disposition: inline`, `Cache-Control: private, max-age=3600`.
  - `DELETE` → delete stored object via `attemptStorage` (failure ⇒ 502, row kept), then in a transaction delete the row and renumber remaining positions 0..n-1; `{ ok: true }`.
  - `PUT /api/models/[id]/images/order` body `{ imageIds: idSchema[] (max 100) }` → 200 `ModelImageSummary[]` in new order.
  - Audit: `entityType: "Model"`, `action: "UPDATE"`, `entityId` = model id, `entityName` = model name, `detail.snapshot` = `{ "Photo added": originalName }` / `{ "Photo removed": originalName }` / `{ "Photos reordered": originalNames.join(", ") }`.

- [ ] **Step 1: Failing tests**
  - Every route: no session → 401. POST/DELETE/PUT as `EDITOR` → 403; as `MAINTAINER` → not 403. GET list and GET bytes as `VIEWER` → 200.
  - POST: no file → 400; `image/gif` → 400; `image/svg+xml` → 400; `image/png` declared with JPEG bytes or text bytes → 400 and `putObject` not called; > 50 MB → 400; unknown model → 404; valid PNG → 201, `putObject` key matches `/^models\/mo1\/.+\.png$/`, row created with position = existing count, `logAudit` called; row create throws → `deleteObject` called with the same key.
  - GET bytes: image row whose `modelId` ≠ URL id → 404, `getObject` not called; storage missing → 404; storage error → 502.
  - DELETE: image of another model → 404 and `deleteObject` not called; storage failure → 502 and row not deleted; success → `{ ok: true }`, remaining positions renumbered.
  - PUT order: ids equal to the model's set in new order → positions rewritten, 200; missing one id → 400; extra/foreign id → 400; duplicate id → 400; in every 400 case no update was called.
- [ ] **Step 2:** `npx vitest run __tests__/api/models/model-images.test.ts` → FAIL.
- [ ] **Step 3:** Implement the three route files. Look up the image with `findFirst({ where: { id: imageId, modelId: id } })` so a mismatched pair is simply not found.
- [ ] **Step 4:** Same command → PASS; `npm test` → all pass.
- [ ] **Step 5: Commit** `feat(models): upload, serve, delete and reorder model photos`

---

### Task 4: Delete, merge and fold keep photos consistent

**Files:**
- Modify: `app/api/models/[id]/route.ts` (DELETE), `app/api/models/[id]/merge/route.ts`, `lib/models/reassign.ts`
- Test: `__tests__/api/models/models-id.test.ts`, `__tests__/api/models/models-merge.test.ts`, the existing `reassignModels` test (find with `grep -rl reassignModels __tests__`)

**Interfaces:**
- Consumes: `moveModelImages`, `inheritSku` (Task 2); `deleteStoredFiles` (`lib/uploads/storage.ts`).

- [ ] **Step 1: Failing tests**
  - DELETE model with two images → after `model.delete`, `deleteStoredFiles` called with both images' `filename` keys; model in use → 400 and `deleteStoredFiles` not called.
  - Merge: inside the transaction `moveModelImages(tx, sourceId, targetId)` and `inheritSku(tx, sourceId, targetId)` are called **before** `tx.model.delete` (assert call order with `mock.invocationCallOrder`).
  - `reassignModels` fold branch: same two calls before `tx.model.delete`; move branch: neither is called.
- [ ] **Step 2:** Run those test files → FAIL.
- [ ] **Step 3:** Implement. For DELETE, read `images: { select: { filename: true } }` with the model before deleting.
- [ ] **Step 4:** Run → PASS; `npm test` → all pass.
- [ ] **Step 5: Commit** `feat(models): carry photos and SKU through merge, clean files on delete`

---

### Task 5: Admin → Models: SKU field, column and photo manager

**Files:**
- Modify: `components/admin/catalog/model-form-dialog.tsx` (`ModelFields` gains `sku: string | null`; input below the name), `components/admin/catalog/models-client.tsx` (SKU column; new-model defaults include `sku: null`)
- Create: `components/admin/catalog/model-photos-manager.tsx`
- Modify: `messages/en.json`, `messages/nl.json` (namespace `models`: `sku`, `skuPlaceholder`, `photos`, `photosHelp`, `photosSaveFirst`, `addPhoto`, `makeMain`, `mainPhoto`, `removePhoto`, `removePhotoConfirm`)
- Test: `__tests__/components/admin/catalog/model-form-dialog.test.tsx` (create or extend), `__tests__/components/admin/catalog/model-photos-manager.test.tsx`

**Interfaces:**
- Consumes: Task 3 routes; `ModelImageSummary` (Task 2).
- Produces: `ModelPhotosManager({ modelId }: { modelId: string })` — loads `GET /api/models/{id}/images` itself; upload via `apiFetch` with a `FormData` body (accept `image/jpeg,image/png,image/webp`); "Make main" sends the order with that id first; remove asks for confirmation (AlertDialog) then DELETE. Errors through `useApiErrorToast()`.

- [ ] **Step 1: Failing tests**
  - Dialog: typing a SKU sends `sku` in the POST/PUT body; clearing it sends `sku: null`. A new model (`initial.id === null`) shows the `photosSaveFirst` text instead of the manager; editing shows the manager.
  - Manager: renders thumbnails from the mocked list, first one labelled as main; clicking "Make main" on the second sends `PUT …/images/order` with `[second, first, …]`; confirming remove sends `DELETE …/images/{id}` and removes the thumbnail; a failed upload shows a toast.
  - Models list shows the SKU column value.
- [ ] **Step 2:** Run those tests → FAIL.
- [ ] **Step 3:** Implement. Thumbnails use `<img src="/api/models/{modelId}/images/{id}">` (no `next/image`, matching the lightbox).
- [ ] **Step 4:** Run → PASS; `npm test` → all pass.
- [ ] **Step 5: Commit** `feat(admin): edit model SKU and manage model photos`

---

### Task 6: SKU in the model picker

**Files:**
- Modify: `components/inventory/model-autocomplete.tsx` (`ModelOption` gains `sku: string | null`)
- Test: `__tests__/components/inventory/model-autocomplete.test.tsx`

- [ ] **Step 1: Failing tests:** an option with `sku: "6511437"` shows "6511437" next to its name; typing `"6511"` keeps that option in the filtered list; options without SKU render unchanged.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Filter on `name` or `sku`; render SKU as muted secondary text. **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5: Commit** `feat(inventory): show and match SKU in model picker`

---

### Task 7: Shared photo display + asset page

**Files:**
- Modify: `components/attachments/attachment.ts` (`attachmentLabel` param becomes `Pick<Attachment, "displayName" | "originalName">`), `components/attachments/attachment-lightbox.tsx`
- Create: `components/inventory/model-photos.tsx`
- Modify: `lib/assets/include.ts` (`ASSET_DETAIL_INCLUDE.model = { include: MODEL_IMAGES_INCLUDE }`), `components/assets/asset-detail-data.ts` if the type needs it, `components/assets/asset-detail-client.tsx`
- Modify: messages (`modelPhotos.alt`, `modelPhotos.morePhotos`, `fields.sku`)
- Test: `__tests__/components/attachments/attachment-gallery.test.tsx` (still passes), `__tests__/components/inventory/model-photos.test.tsx`, `__tests__/components/assets/asset-detail-client.test.tsx`

**Interfaces:**
- Produces: `AttachmentLightbox` props: `images: Pick<Attachment, "id" | "originalName" | "displayName" | "description">[]`, new optional `src?: (id: string) => string` defaulting to ``id => `/api/attachments/${id}` `` (used for both `<img>` and the "open full size" link).
- Produces: `ModelPhotos({ modelId, modelName, images }: { modelId: string; modelName: string; images: ModelImageSummary[] })` — renders `null` when `images` is empty; otherwise the first image large, the rest as thumbnails; clicking any opens `AttachmentLightbox` with `src = id => /api/models/${modelId}/images/${id}`.

- [ ] **Step 1: Failing tests**
  - `ModelPhotos` with `[]` renders nothing; with 3 images renders 1 large image + 2 thumbnails, `src` under `/api/models/mo1/images/`; clicking a thumbnail opens the lightbox showing that image.
  - Asset detail: with model images → photo rendered near the header; with a SKU → SKU shown next to the model name; without either → neither rendered.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; place `ModelPhotos` beside the identity fields in the asset page header block. **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5: Commit** `feat(assets): show model photos and SKU on the asset page`

---

### Task 8: Stock detail page with history

**Files:**
- Create: `app/api/stock/[id]/history/route.ts`
- Modify: `components/assets/asset-history-timeline.tsx` (prop becomes `historyUrl: string`; update the asset page call to `` `/api/assets/${asset.id}/history` ``)
- Modify: `lib/stock/include.ts` — add `STOCK_ITEM_DETAIL_INCLUDE = { ...STOCK_ITEM_ROW_INCLUDE, model: { include: MODEL_IMAGES_INCLUDE } }`
- Create: `components/stock/stock-initial-data.ts` — `stockInitialData(item: StockItem, locationBreadcrumb: string | null): StockItemInitialData`, extracted from the inline object in `stock-item-table.tsx` (table switches to it)
- Create: `app/(dashboard)/stock/[id]/page.tsx`, `components/stock/stock-detail-client.tsx`
- Modify: `components/stock/stock-item-table.tsx` — model cell becomes a `Link` to `/stock/${item.id}`
- Modify: messages (`stock.detail.*`: `title`, `storage`, `reservedFor`, `preserved`, `history`, `notFound` as needed)
- Test: `__tests__/api/stock/stock-history.test.ts`, `__tests__/components/assets/asset-history-timeline.test.tsx` (update), `__tests__/components/stock/stock-detail-client.test.tsx`, `__tests__/components/stock/stock-item-table.test.tsx` (link)

**Interfaces:**
- `GET /api/stock/[id]/history` — 401 without session; 404 `notFoundResponse("Stock item")`; else audit entries where `lineageId` = the item's, newest first (mirror `app/api/assets/[id]/history/route.ts`).
- Page: `auth()`; load with `STOCK_ITEM_DETAIL_INCLUDE`; `notFound()` when missing; breadcrumb strings for `locationId` and `reservedForLocationId` via `locationBreadcrumbsFromRows` as `app/(dashboard)/stock/page.tsx` does; dates as ISO strings.
- `StockDetailClient({ item, userRole, storageBreadcrumb, reservedForBreadcrumb })` — header (type icon, model name, SKU), `ModelPhotos`, field grid (type, manufacturer, model, SKU, serial, quantity, storage, reserved for, invoice number/date, notes), preserved metadata from `parseStockMetadata(item.metadata)` (hostname, MACs, firmware, warranty, custom fields — only those present), Edit (`StockItemFormDialog mode="edit"` with `stockInitialData`), Deploy (`DeployStockDialog`; it already navigates to the target location), Delete (AlertDialog → `DELETE /api/stock/{id}` → `router.push("/stock")`); actions only when `canEdit(userRole)`; then `AssetHistoryTimeline historyUrl={/api/stock/${id}/history}`.

- [ ] **Step 1: Failing tests**
  - History route: 401; 404 for unknown id; 200 with entries queried by the item's `lineageId` ordered `timestamp desc`.
  - Timeline fetches exactly the `historyUrl` it is given.
  - Detail client: renders model name, SKU, storage breadcrumb, reserved-for breadcrumb, preserved hostname/MACs when present; VIEWER sees no Edit/Deploy/Delete; EDITOR sees all three; confirming Delete calls `DELETE /api/stock/s1` and then `router.push("/stock")`; failed delete shows a toast and does not navigate.
  - Stock table: the model cell links to `/stock/{id}`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5:** Manual check: `npm run dev`, open `/stock`, click a row, confirm photo/fields/history; open `/stock/does-not-exist` → 404 page.
- [ ] **Step 6: Commit** `feat(stock): stock detail page with model photos and history`

---

### Task 9: Search by SKU, stock results

**Files:**
- Modify: `app/api/search/route.ts`, `components/search/search-results.tsx`, messages (`search.stock`)
- Test: `__tests__/api/search/*.test.ts`, `__tests__/components/search/*.test.tsx`

**Interfaces:**
- `ASSET_SEARCH_FIELDS` gains `{ where: q => ({ model: { sku: { contains: q } } }), weight: 10, matches: (a, ql) => hit(a.model?.sku, ql), snippet: a => \`SKU: ${a.model?.sku}\` }`; `ASSET_SELECT.model` selects `sku`.
- New `STOCK_PAGE_SIZE = 20`; stock where = `OR` of `model.name`, `model.sku`, `serialNumber` contains `q`; select `id, serialNumber, quantity, model { id, name, sku }, type { id, name }, location { id, name }`; ordered `updatedAt desc`.
- Response adds `stock: StockResult[]`, `totalStock`, `stockPages`; `total` includes `totalStock`; the short-query early return includes `stock: [], totalStock: 0, stockPages: 0`.
- UI: a "Stock" section after assets, each row linking to `/stock/{id}`, same row styling as asset results.

- [ ] **Step 1: Failing tests:** `q=6511` → asset `where.OR` includes the SKU clause and a matching asset's snippet contains `SKU: 6511437`; `stockItem.findMany` called with the OR above; response has `stock`, `totalStock`, and `total` = assets + locations + stock; query of length 1 → `stock: []`. UI: stock results render with links to `/stock/s1`; no stock section when empty.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5: Commit** `feat(search): match model SKU and list stock items`

---

### Task 10: SKU in CSV exports

**Files:**
- Modify: `lib/csv/export.ts`
- Test: the existing export tests (`grep -rl generateStockCsv __tests__`)

**Interfaces:**
- Asset CSV (`generateActiveAssetsCsv`, and `generateDecommissionedCsv` if it shares the header builder): append header `MODEL_SKU` as the **last** column, outside `ASSET_CSV_COLUMNS` (`lib/csv/columns.ts` untouched); empty-location room rows get `""`. `ASSET_EXPORT_INCLUDE.model` selects `sku`.
- Stock CSV: `STOCK_COLUMNS` gets `"MODEL_SKU"` right after `"MODEL"`; row cell `item.model?.sku ?? ""`.

- [ ] **Step 1: Failing tests:** asset CSV header ends with `MODEL_SKU` and a row with SKU ends with it; `ASSET_CSV_COLUMNS` does not contain `MODEL_SKU`; stock CSV header has `MODEL_SKU` at index 3 and rows carry it. Import-page column guide test still passes unchanged.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. Confirm the import parser ignores unknown trailing headers (`grep` the parser; if it rejects unknown columns, the existing export→import round-trip test will show it — fix by ignoring `MODEL_SKU` in the parser and add that assertion). **Step 4:** Run → PASS; `npm test`.
- [ ] **Step 5: Commit** `feat(export): model SKU column in asset and stock CSV`

---

### Task 11: Docs and final verification

**Files:**
- Modify: `doc/sam/user-guide/administration.md` (SKU, photos), `assets.md` (photo + SKU on asset page), `stock.md` (detail page, history), `search-reports.md` (SKU, stock results), `import-export.md` (MODEL_SKU export-only), `doc/sam/technical/api-reference.md` (new routes + SKU fields + stock history), `doc/sam/technical/database.md` (`Model.sku`, `ModelImage`), `AGENTS.md` architecture block (`stock/[id]` page, `lib/models/images.ts`)

- [ ] **Step 1:** Update the docs.
- [ ] **Step 2:** `npm run lint` → no errors. `npx tsc --noEmit` → no errors.
- [ ] **Step 3:** `npm run test:coverage` → all pass, thresholds met.
- [ ] **Step 4: Commit** `docs: model photos, SKU and stock detail page`
