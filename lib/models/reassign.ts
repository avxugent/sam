import type { Prisma } from "@/generated/prisma/client";
import { moveModelImages, inheritSku } from "@/lib/models/images";

/**
 * Moves every Model of a merged-away asset type or manufacturer onto the
 * merge target. Models are unique per (typeId, manufacturerId, name), so a
 * source model whose name already exists under the target is folded into that
 * model (its assets, stock, photos and SKU carried over, the source model deleted) instead of
 * moved. Without this, deleting the source type fails on the RESTRICT foreign
 * key, and deleting the source manufacturer silently nulls the models' brand.
 *
 * Returns how many source models were moved and folded, and how many photos
 * the folded ones carried over.
 */
export async function reassignModels(
  tx: Prisma.TransactionClient,
  from: { typeId: string } | { manufacturerId: string },
  to: { typeId: string } | { manufacturerId: string }
): Promise<{ modelsMoved: number; modelsFolded: number; photosMoved: number }> {
  const sources = await tx.model.findMany({ where: from, select: { id: true, name: true, typeId: true, manufacturerId: true } });
  let modelsMoved = 0;
  let modelsFolded = 0;
  let photosMoved = 0;

  for (const source of sources) {
    const destination = { typeId: source.typeId, manufacturerId: source.manufacturerId, ...to };
    const existing = await tx.model.findFirst({ where: { ...destination, name: source.name }, select: { id: true } });
    if (existing) {
      await tx.asset.updateMany({ where: { modelId: source.id }, data: { modelId: existing.id } });
      await tx.stockItem.updateMany({ where: { modelId: source.id }, data: { modelId: existing.id } });
      // Before the delete: ModelImage cascades from Model.
      photosMoved += await moveModelImages(tx, source.id, existing.id);
      await inheritSku(tx, source.id, existing.id);
      await tx.model.delete({ where: { id: source.id } });
      modelsFolded++;
    } else {
      await tx.model.update({ where: { id: source.id }, data: to });
      modelsMoved++;
    }
  }

  return { modelsMoved, modelsFolded, photosMoved };
}
