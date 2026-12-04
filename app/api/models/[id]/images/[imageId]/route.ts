import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { canManageCatalog } from "@/lib/permissions";
import { attemptStorage, attemptStorageRead, getStorageDriver } from "@/lib/uploads/storage";
import { safeFilename } from "@/lib/uploads/policy";
import { isRecordNotFoundError, notFoundResponse } from "@/lib/route-helpers";

type Params = { params: Promise<{ id: string; imageId: string }> };

/** RFC 6266 Content-Disposition value: ASCII `filename` plus UTF-8 `filename*`. */
function contentDispositionHeader(disposition: "inline" | "attachment", filename: string): string {
  // Headers only accept Latin-1 values, so the plain parameter is ASCII-only.
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_");
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export async function GET(_req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, imageId } = await params;
  // Scoped to the model in the URL, so another model's image is simply not found.
  const image = await prisma.modelImage.findFirst({ where: { id: imageId, modelId: id } });
  if (!image) return notFoundResponse("Image");

  const key = image.filename;
  const read = await attemptStorageRead("model image read", "Could not read the stored file. Please try again.", () =>
    getStorageDriver().getObject(key)
  );
  if ("error" in read) return read.error;
  const buffer = read.value;
  if (!buffer) return notFoundResponse("File");

  return new NextResponse(buffer as BodyInit, {
    headers: {
      "Content-Type": image.mimeType,
      "Content-Disposition": contentDispositionHeader("inline", safeFilename(image.originalName)),
      "Content-Length": buffer.length.toString(),
      "Cache-Control": "private, max-age=3600",
    },
  });
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageCatalog(session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id, imageId } = await params;
  const image = await prisma.modelImage.findFirst({
    where: { id: imageId, modelId: id },
    include: { model: { select: { name: true } } },
  });
  if (!image) return notFoundResponse("Image");

  // Drivers treat a missing file as deleted. Any other storage failure keeps
  // the row, so the delete can be retried instead of orphaning the file.
  const key = image.filename;
  const removed = await attemptStorage(
    "model image delete",
    "Could not delete the stored file. The photo was kept; please try again.",
    () => getStorageDriver().deleteObject(key)
  );
  if ("error" in removed) return removed.error;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.modelImage.delete({ where: { id: imageId } });
      const rest = await tx.modelImage.findMany({
        where: { modelId: id },
        orderBy: { position: "asc" },
        select: { id: true, position: true },
      });
      for (const [position, row] of rest.entries()) {
        if (row.position !== position) {
          await tx.modelImage.update({ where: { id: row.id }, data: { position } });
        }
      }
    });
  } catch (err) {
    // Deleted by a concurrent request since the read.
    if (isRecordNotFoundError(err)) return notFoundResponse("Image");
    throw err;
  }

  await logAudit({
    session,
    req,
    action: "UPDATE",
    entityType: "Model",
    entityId: id,
    entityName: image.model.name,
    detail: { snapshot: { "Photo removed": image.originalName } },
  });
  return NextResponse.json({ ok: true });
}
