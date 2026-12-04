import { randomUUID } from "node:crypto";
import path from "node:path";
import type { Prisma } from "@/generated/prisma/client";

export const MODEL_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
export const MODEL_IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

/** Storage key `models/<modelId>/<uuid><ext>`, or null when the id is not path-safe. */
export function modelImageKey(modelId: string, originalName: string): string | null {
  if (!/^[a-zA-Z0-9_-]+$/.test(modelId)) return null;
  const ext = path.extname(originalName).toLowerCase();
  return `models/${modelId}/${randomUUID()}${MODEL_IMAGE_EXTENSIONS.has(ext) ? ext : ""}`;
}

export const MODEL_IMAGES_INCLUDE = {
  images: {
    orderBy: { position: "asc" },
    select: { id: true, originalName: true, mimeType: true, size: true, position: true },
  },
} satisfies Prisma.ModelInclude;

export type ModelImageSummary = {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  position: number;
};

/** Moves every image of one model onto another, after the target's own, keeping order. Returns the count moved. */
export async function moveModelImages(
  tx: Prisma.TransactionClient,
  fromModelId: string,
  toModelId: string,
): Promise<number> {
  const last = await tx.modelImage.aggregate({
    where: { modelId: toModelId },
    _max: { position: true },
  });
  const images = await tx.modelImage.findMany({
    where: { modelId: fromModelId },
    orderBy: { position: "asc" },
    select: { id: true },
  });
  let position = (last._max.position ?? -1) + 1;
  for (const image of images) {
    await tx.modelImage.update({
      where: { id: image.id },
      data: { modelId: toModelId, position: position++ },
    });
  }
  return images.length;
}

/** A merge target without a SKU takes the source's; returns the SKU it took, or null. */
export async function inheritSku(
  tx: Prisma.TransactionClient,
  fromModelId: string,
  toModelId: string,
): Promise<string | null> {
  const from = await tx.model.findUnique({ where: { id: fromModelId }, select: { sku: true } });
  const to = await tx.model.findUnique({ where: { id: toModelId }, select: { sku: true } });
  if (from?.sku && to && to.sku === null) {
    await tx.model.update({ where: { id: toModelId }, data: { sku: from.sku } });
    return from.sku;
  }
  return null;
}
