import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { auditChanges } from "@/lib/audit/diff";
import { canManageCatalog } from "@/lib/permissions";
import { invalidInput, isForeignKeyError, isRecordNotFoundError, isUniqueConstraintError, nameTakenResponse, notFoundResponse, readJsonBody, unknownReferenceResponse } from "@/lib/route-helpers";
import { nameConflictResponse } from "@/lib/catalog/merge";
import { deleteStoredFiles } from "@/lib/uploads/storage";
import { idSchema } from "@/lib/schemas/ids";
import { skuSchema } from "@/lib/schemas/model";

const updateSchema = z.object({
  typeId: idSchema,
  manufacturerId: idSchema.optional().nullable(),
  name: z.string().min(1).max(255),
  documentationUrl: z.url().max(2048).nullable().optional(),
  sku: skuSchema,
});

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageCatalog(session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const body = await readJsonBody(req);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return invalidInput(parsed.error);

  const { typeId, name } = parsed.data;
  const manufacturerId = parsed.data.manufacturerId || null;
  const documentationUrl = parsed.data.documentationUrl || null;
  const sku = parsed.data.sku ?? null;

  const [current, existing] = await Promise.all([
    prisma.model.findUnique({ where: { id }, select: { typeId: true, manufacturerId: true, name: true, documentationUrl: true, sku: true } }),
    prisma.model.findFirst({
      where: { typeId, manufacturerId, name, NOT: { id } },
      include: { _count: { select: { assets: true, stockItems: true } } },
    }),
  ]);
  if (!current) return notFoundResponse("Model");
  if (existing) {
    return nameConflictResponse(`"${existing.name}" already exists for this type/manufacturer.`, existing);
  }

  let model;
  try {
    model = await prisma.model.update({ where: { id }, data: { typeId, manufacturerId, name, documentationUrl, sku } });
  } catch (err) {
    // Races with a concurrent delete or rename, and a stale type/manufacturer id.
    if (isRecordNotFoundError(err)) return notFoundResponse("Model");
    if (isUniqueConstraintError(err)) return nameTakenResponse(`"${name}" already exists for this type/manufacturer.`);
    if (isForeignKeyError(err)) return unknownReferenceResponse("The asset type or manufacturer");
    throw err;
  }

  const changes = auditChanges([
    { label: "Asset type", before: current.typeId, after: typeId },
    { label: "Manufacturer", before: current.manufacturerId, after: manufacturerId },
    { label: "Name", before: current.name, after: name },
    { label: "Documentation URL", before: current.documentationUrl, after: documentationUrl },
    { label: "SKU", before: current.sku, after: sku },
  ]);

  await logAudit({
    session,
    req,
    action: "UPDATE",
    entityType: "Model",
    entityId: id,
    entityName: model.name,
    detail: Object.keys(changes).length > 0 ? { changes } : undefined,
  });

  return NextResponse.json(model);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageCatalog(session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const model = await prisma.model.findUnique({ where: { id }, select: { name: true } });
  if (!model) return notFoundResponse("Model");

  const [assetCount, stockCount] = await Promise.all([
    prisma.asset.count({ where: { modelId: id } }),
    prisma.stockItem.count({ where: { modelId: id } }),
  ]);
  if (assetCount > 0 || stockCount > 0) {
    return NextResponse.json(
      { error: `This model is used by ${assetCount} asset(s) and ${stockCount} stock item(s). Reassign or merge them first.` },
      { status: 400 }
    );
  }

  let filenames: string[] | null;
  try {
    // A photo row takes a shared lock on its model row while it is inserted.
    // Locking the model row first means an upload has either committed (and
    // the fresh read-committed read below sees its file) or waits and then
    // fails on the deleted model (and the upload removes its own file), so the
    // cascade never removes a photo whose file is left behind.
    filenames = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const locked = await tx.model.updateMany({ where: { id }, data: { name: model.name } });
        if (locked.count === 0) return null;
        const images = await tx.modelImage.findMany({ where: { modelId: id }, select: { filename: true } });
        await tx.model.delete({ where: { id } });
        return images.map((image) => image.filename);
      },
      { isolationLevel: "ReadCommitted" },
    );
  } catch (err) {
    // Deleted by a concurrent request since the read.
    if (isRecordNotFoundError(err)) return notFoundResponse("Model");
    throw err;
  }
  // Deleted by a concurrent request since the read.
  if (!filenames) return notFoundResponse("Model");
  await deleteStoredFiles(filenames);
  await logAudit({
    session,
    req,
    action: "DELETE",
    entityType: "Model",
    entityId: id,
    entityName: model.name,
  });
  return NextResponse.json({ ok: true });
}
