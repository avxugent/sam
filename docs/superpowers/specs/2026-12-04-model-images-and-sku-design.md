# Model photos, model SKU, and a stock detail page — design

Date: 2026-12-04
Status: draft, awaiting approval

## Intent

Technicians on site (in a room, or in a storage location) need to match what
SAM lists to the physical device or box in front of them. A photo of the model
is the visual reference; the SKU / part number — often printed on the label or
box — is a second check. Stock currently has no page where this can be shown,
so stock gets a detail page.

## Goals

1. A **model** can have zero or more photos. The first (by order) is the main
   photo; the order can be changed so another photo becomes main.
2. The model's photos appear on:
   - the **asset detail page** (`/locations/[id]/assets/[assetId]`), main photo
     near the top next to the identity fields, other photos as thumbnails that
     open in the existing lightbox (`components/attachments/attachment-lightbox.tsx`);
   - a **new stock detail page** (same treatment).
3. A model has an optional **SKU / part number** in addition to its name.
4. A **stock detail page**, reached by clicking a row in the stock table.

## Non-goals

- Photos on individual assets or stock items (assets already have attachments;
  stock items get none in this work).
- Making model photos editable by editors — they are catalog data.
- Importing SKUs or photos through CSV import.
- Thumbnails/resizing server-side. Images are served as uploaded; the UI sizes
  them with CSS.

## Anti-goals (would be a failure even if it works)

- Weakening the attachment routes: model photos must not go through
  `/api/attachments/*` or add role exceptions there.
- An editor or viewer being able to change or delete model photos.
- Leaving orphaned files in storage when a photo or a model is deleted, or when
  a model is folded away during a merge (the rows move, so files stay valid).

## Constraints

- Next 16 conventions (async `params`, `proxy.ts`), Zod on every input with
  length caps, `idSchema` for ids, `readJsonBody` / `invalidInput`, error body
  shape, `apiFetch` in clients — see AGENTS.md.
- Uploads through the storage driver (`lib/uploads/storage.ts`, local or S3),
  `attemptStorage` / `attemptStorageRead`, `contentMatchesType()` and
  `safeFilename()` from `lib/uploads/policy.ts`, path checks via
  `assertSafePath()`.
- Committed Prisma migration (`npm run db:migrate`), never `db push`.
- `logAudit` for every write. Every user-visible string in both
  `messages/en.json` and `messages/nl.json`.
- Tests per AGENTS.md (route smoke tests 401/403/2xx/400, lib unit tests), 80%
  coverage, docs in `doc/sam/` updated.

## Approaches considered

- **A. Reuse Attachment** (`modelId` on Attachment + a main-photo pointer on
  Model, like `Location.coverImageId`). Reuses upload/serve/gallery, but the
  attachment routes check `canEdit`; model photos need `canManageCatalog`, so
  every attachment route would need parent-dependent role checks and an
  images-only rule for one parent type. Spreads exceptions through the most
  security-sensitive routes.
- **B. Dedicated `ModelImage` table + `/api/models/[id]/images` routes**,
  reusing the storage driver, upload policy and lightbox. One clear permission
  rule, images only, ordering built in, attachment code untouched. Slightly
  more new code.
- **C. Single image column on Model.** Rejected: multiple photos are wanted.

**Chosen: B** (user's pick), for the clean permission boundary.

## Decided design

### Data model

```prisma
model Model {
  …
  sku     String?      @db.VarChar(100)   // optional, NOT unique
  images  ModelImage[]
}

model ModelImage {
  id           String   @id @default(cuid())
  modelId      String
  filename     String                 // storage key
  originalName String                 // safeFilename()
  mimeType     String
  size         Int
  position     Int      @default(0)   // 0 = main photo
  uploadedById String
  createdAt    DateTime @default(now())

  model      Model @relation(fields: [modelId], references: [id], onDelete: Cascade)
  uploadedBy User  @relation(fields: [uploadedById], references: [id])

  @@index([modelId, position])
  @@map("model_images")
}
```

Both columns are nullable/new-table, so the migration is a plain add.

### Permissions

- Read (list + serve image bytes): any fully signed-in user (`auth()`), like
  attachments.
- Upload, reorder, delete photos; set SKU: `canManageCatalog` (maintainer,
  admin).

### API

- `GET /api/models/[id]/images` — list (id, originalName, mimeType, size,
  position).
- `POST /api/models/[id]/images` — multipart upload of one image. Allowed:
  JPEG, PNG, WebP only (MIME + extension allowlists, checked separately), the
  existing 50 MB cap, `contentMatchesType()`. New image is appended (last
  position). 201.
- `GET /api/models/[id]/images/[imageId]` — serve bytes, `inline`, correct
  content type. 404 if the image doesn't belong to that model.
- `DELETE /api/models/[id]/images/[imageId]` — delete row and stored file;
  close the gap in positions. `{ ok: true }`.
- `PUT /api/models/[id]/images/order` — body `{ imageIds: string[] }`, must be
  exactly the model's current image ids; rewrites positions. "Make main" in the
  UI = move to front.
- Existing `POST /api/models` and `PUT /api/models/[id]` accept optional
  `sku` (trimmed, max 100, empty → null). Audit diff includes SKU.
- Existing `DELETE /api/models/[id]` also removes the model's stored image
  files (rows cascade).
- New `GET /api/stock/[id]/history` — same as the asset history route, keyed
  by the stock item's `lineageId`.

### Merge / fold

- Model merge (`/api/models/[id]/merge`) and the manufacturer-merge fold in
  `lib/models/reassign.ts`: source model's `ModelImage` rows move to the target,
  appended after the target's images. SKU: target keeps its own; if the target
  has none, it takes the source's.

### UI

- **Admin → Models** (`components/admin/catalog/model-form-dialog.tsx`,
  `models-client.tsx`): SKU field in the dialog; SKU column in the list; a
  photos section for an existing model (upload, delete, make main). Photos can
  only be added once the model exists (needs an id).
- **Model picker** (`components/inventory/model-autocomplete.tsx`): show the
  SKU next to the name and match on it when typing.
- **Asset detail page**: main photo + thumbnails strip, lightbox on click; SKU
  shown next to the model name. No photos → nothing shown (no placeholder box).
- **Stock detail page** — new route `app/(dashboard)/stock/[id]/page.tsx`:
  ```
  Stock › Crestron TSW-1070
  ┌──────────────┐  Type: Touch panel      Storage: Bldg 14 › Magazijn
  │   [photo]    │  Model: TSW-1070        Reserved for: Aula A
  │              │  SKU: 6511437           Serial: 1934JBH0042   Qty: 1
  └──────────────┘  [Edit] [Deploy] [Delete]
   ▫ ▫ ▫  (more photos)
  Notes / preserved asset data (hostname, MACs, firmware, …)
  History timeline
  ```
  Fields: everything the stock row and edit dialog hold, plus the preserved
  metadata (`lib/stock-metadata.ts`). Actions reuse the existing
  `StockItemFormDialog`, `DeployStockDialog` and the delete confirm; actions
  only for roles that `canEdit`. After delete, navigate back to
  `/stock`; deploy keeps the existing `DeployStockDialog` behaviour and goes to
  the target location. A back link to `/stock` sits above the heading. History reuses `AssetHistoryTimeline` (generalised to take the
  history URL). Stock table rows link to the page. The lightbox currently
  hard-codes `/api/attachments/{id}`; generalise it to take an image URL.
- **Search**: SKU matches in global search. Asset results match on
  `model.sku`. Stock items are not in search today; they are added as a new
  result group linking to the stock detail page, matching on model name, SKU
  and serial number (confirmed by the user).
- **CSV export** *(builder's call, settled in review)*: a "Model SKU" column in
  the asset CSV (`/api/export/csv`) **and** the stock CSV
  (`generateStockCsv`, `/api/export/stock`). In the asset export it is added
  *outside* the shared `ASSET_CSV_COLUMNS` list (`lib/csv/columns.ts`), so the
  import parser and the import page's column guide don't advertise it. CSV
  import ignores it.
- **MCP** (`lib/mcp/format.ts`): include `sku` in model output. No image data.

### Docs

Update `doc/sam/user-guide/stock.md`, `assets.md`, `administration.md`,
`search-reports.md`, `import-export.md`, and `doc/sam/technical/api-reference.md`,
`database.md`.

## Left to the builder

- Exact layout/styling of the photo block and thumbnails, consistent with the
  existing location cover image.
- Storage key scheme for model images (e.g. a `models/` prefix), as long as it
  goes through the storage driver and path checks.
- Audit detail shape for photo add/delete/reorder (entityType `Model`).
- Whether stock search results are a separate section or mixed into asset
  results, in line with how `components/search/` renders groups.
