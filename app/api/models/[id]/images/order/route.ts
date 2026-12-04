import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { canManageCatalog } from "@/lib/permissions";
import { idSchema } from "@/lib/schemas/ids";
import { invalidInput, notFoundResponse, readJsonBody } from "@/lib/route-helpers";

const orderSchema = z.object({ imageIds: z.array(idSchema).max(100) });

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageCatalog(session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const parsed = orderSchema.safeParse(await readJsonBody(req));
  if (!parsed.success) return invalidInput(parsed.error);
  const { imageIds } = parsed.data;

  const model = await prisma.model.findUnique({ where: { id }, select: { name: true } });
  if (!model) return notFoundResponse("Model");

  const current = await prisma.modelImage.findMany({ where: { modelId: id }, select: { id: true } });
  const currentIds = new Set(current.map((image) => image.id));
  const exact =
    imageIds.length === currentIds.size &&
    new Set(imageIds).size === imageIds.length &&
    imageIds.every((imageId) => currentIds.has(imageId));
  if (!exact) {
    return NextResponse.json({ error: "imageIds must list every photo of this model exactly once." }, { status: 400 });
  }

  const images = await prisma.$transaction(async (tx) => {
    for (const [position, imageId] of imageIds.entries()) {
      await tx.modelImage.update({ where: { id: imageId }, data: { position } });
    }
    return tx.modelImage.findMany({
      where: { modelId: id },
      orderBy: { position: "asc" },
      select: { id: true, originalName: true, mimeType: true, size: true, position: true },
    });
  });

  await logAudit({
    session,
    req,
    action: "UPDATE",
    entityType: "Model",
    entityId: id,
    entityName: model.name,
    detail: { snapshot: { "Photos reordered": images.map((image) => image.originalName).join(", ") } },
  });
  return NextResponse.json(images);
}
