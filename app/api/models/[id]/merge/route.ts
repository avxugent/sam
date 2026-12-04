import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import type { Prisma } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { canManageCatalog } from "@/lib/permissions";
import { moveModelImages, inheritSku } from "@/lib/models/images";
import { mergeAuditDetail, mergeResponse, readMergeRequest } from "@/lib/catalog/merge";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageCatalog(session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const merge = await readMergeRequest(req, id, { article: "a", name: "model" }, (mid) => prisma.model.findUnique({ where: { id: mid } }));
  if ("error" in merge) return merge.error;
  const { source, target, targetId } = merge;

  // A Model is scoped to exactly one asset type, so every asset/stock item
  // that follows it must stay in sync with that type. A cross-type merge
  // (only reachable by an admin deliberately retyping a model into a
  // collision — the "possible duplicates" suggestions are same-type only)
  // carries that retype onto the rows being moved, rather than leaving them
  // pointed at a model whose type no longer matches their own.
  const retyped = source.typeId !== target.typeId;
  const data = retyped ? { modelId: targetId, typeId: target.typeId } : { modelId: targetId };

  const { assetsMoved, stockItemsMoved, photosMoved, skuTaken } = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const assetResult = await tx.asset.updateMany({
      where: { modelId: id },
      data,
    });
    const stockResult = await tx.stockItem.updateMany({
      where: { modelId: id },
      data,
    });
    // Before the delete: ModelImage cascades from Model.
    const photosMoved = await moveModelImages(tx, id, targetId);
    const skuTaken = await inheritSku(tx, id, targetId);
    await tx.model.delete({ where: { id } });
    return { assetsMoved: assetResult.count, stockItemsMoved: stockResult.count, photosMoved, skuTaken };
  });

  const counts = { assetsMoved, stockItemsMoved, photosMoved };
  await logAudit({
    session,
    req,
    action: "DELETE",
    entityType: "Model",
    entityId: id,
    entityName: source.name,
    detail: mergeAuditDetail(target.name, counts, {
      ...(retyped ? { "Retyped to": target.typeId } : {}),
      ...(skuTaken ? { "SKU taken over": skuTaken } : {}),
    }),
  });

  return mergeResponse(counts);
}
