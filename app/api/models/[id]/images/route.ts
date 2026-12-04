import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { canManageCatalog } from "@/lib/permissions";
import { attemptStorage, getStorageDriver } from "@/lib/uploads/storage";
import { MAX_ATTACHMENT_BYTES, contentMatchesType, safeFilename } from "@/lib/uploads/policy";
import { MODEL_IMAGE_MIME_TYPES, modelImageKey } from "@/lib/models/images";
import { formFile, isForeignKeyError, notFoundResponse, readFormData } from "@/lib/route-helpers";

const SUMMARY_SELECT = { id: true, originalName: true, mimeType: true, size: true, position: true } as const;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const model = await prisma.model.findUnique({ where: { id }, select: { id: true } });
  if (!model) return notFoundResponse("Model");

  const images = await prisma.modelImage.findMany({
    where: { modelId: id },
    orderBy: { position: "asc" },
    select: SUMMARY_SELECT,
  });
  return NextResponse.json(images);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageCatalog(session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const body = await readFormData(req);
  if ("error" in body) return body.error;
  const file = formFile(body.form, "file");
  if (!file) return NextResponse.json({ error: "No file provided." }, { status: 400 });
  if (file.size > MAX_ATTACHMENT_BYTES) return NextResponse.json({ error: "File too large (max 50 MB)." }, { status: 400 });
  if (!MODEL_IMAGE_MIME_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Only JPEG, PNG and WebP images are allowed." }, { status: 400 });
  }

  const model = await prisma.model.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!model) return notFoundResponse("Model");

  const key = modelImageKey(id, file.name);
  if (!key) return NextResponse.json({ error: "Invalid path." }, { status: 400 });

  const buffer = Buffer.from(await file.arrayBuffer());
  // The declared type comes from the client, so a script sent as image/png
  // must still fail on its bytes.
  if (!contentMatchesType(buffer, file.type)) {
    return NextResponse.json({ error: "File content does not match declared type." }, { status: 400 });
  }

  const stored = await attemptStorage("model image write", "Could not store the file. Please try again.", () =>
    getStorageDriver().putObject(key, buffer, file.type)
  );
  if ("error" in stored) return stored.error;

  // Remove the stored file again if the row cannot be written, so it is not orphaned.
  let image;
  try {
    const position = await prisma.modelImage.count({ where: { modelId: id } });
    image = await prisma.modelImage.create({
      data: {
        modelId: id,
        filename: key,
        originalName: safeFilename(file.name),
        mimeType: file.type,
        size: file.size,
        position,
        uploadedById: session.user.id,
      },
      select: SUMMARY_SELECT,
    });
  } catch (err) {
    await getStorageDriver()
      .deleteObject(key)
      .catch((cleanupErr) => console.error("[storage] orphan cleanup failed", key, cleanupErr));
    // The model was deleted while the file was being stored.
    if (isForeignKeyError(err)) return notFoundResponse("Model");
    throw err;
  }

  await logAudit({
    session,
    req,
    action: "UPDATE",
    entityType: "Model",
    entityId: id,
    entityName: model.name,
    detail: { snapshot: { "Photo added": image.originalName } },
  });
  return NextResponse.json(image, { status: 201 });
}
