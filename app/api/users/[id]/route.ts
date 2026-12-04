import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hashPassword } from "@/lib/passwords";
import { logAudit } from "@/lib/audit";
import { auditChanges } from "@/lib/audit/diff";
import { isAdmin, Role } from "@/lib/permissions";
import { updateUserSchema } from "@/lib/schemas/user";
import { invalidInput, isForeignKeyError, isRecordNotFoundError, isUniqueConstraintError, nameTakenResponse, notFoundResponse, readJsonBody } from "@/lib/route-helpers";
import type { Prisma } from "@/generated/prisma/client";

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdmin(session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const body = await readJsonBody(req);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) return invalidInput(parsed.error);

  const target = await prisma.user.findUnique({
    where: { id },
    select: { provider: true, name: true, email: true, role: true, twoFactorRequired: true },
  });
  if (!target) return notFoundResponse("User");

  if (isAdmin(target.role) && parsed.data.role !== undefined && !isAdmin(parsed.data.role)) {
    const adminCount = await prisma.user.count({ where: { role: Role.ADMIN } });
    if (adminCount <= 1) {
      return NextResponse.json({ error: "Cannot demote the last admin account." }, { status: 400 });
    }
  }

  const { password, ...data } = parsed.data;
  const updateData: Prisma.UserUpdateInput = { ...data };

  if (password) {
    // Cannot set password for SSO users
    if (target.provider !== "credentials") {
      return NextResponse.json(
        { error: "Cannot set a password for an SSO user." },
        { status: 400 }
      );
    }
    updateData.passwordHash = await hashPassword(password);
    // Admin password reset forces user to change it on next login
    updateData.mustChangePassword = true;
  }

  let user;
  try {
    user = await prisma.user.update({
      where: { id },
      data: updateData,
      select: { id: true, name: true, email: true, role: true, provider: true, totpEnabled: true, mustChangePassword: true, twoFactorRequired: true, createdAt: true },
    });
  } catch (err) {
    // Deleted by a concurrent request since the read.
    if (isRecordNotFoundError(err)) return notFoundResponse("User");
    if (isUniqueConstraintError(err)) return nameTakenResponse("Email already in use.");
    throw err;
  }

  const d = parsed.data;
  const changes = auditChanges([
    d.name !== undefined && { label: "Name", before: target.name, after: d.name },
    d.email !== undefined && { label: "Email", before: target.email, after: d.email },
    d.role !== undefined && { label: "Role", before: target.role, after: d.role },
    d.twoFactorRequired !== undefined && { label: "2FA required", before: target.twoFactorRequired, after: d.twoFactorRequired },
    // A new password always counts as a change; never record password material.
    !!password && { label: "Password", before: false, after: true, display: ["•••", "•••"] },
  ]);

  await logAudit({
    session,
    req,
    action: "UPDATE",
    entityType: "User",
    entityId: id,
    entityName: user.email,
    detail: Object.keys(changes).length > 0 ? { changes } : undefined,
  });

  return NextResponse.json(user);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdmin(session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;

  if (id === session.user.id) {
    return NextResponse.json({ error: "You cannot delete your own account." }, { status: 400 });
  }

  const userToDelete = await prisma.user.findUnique({
    where: { id },
    select: { role: true, email: true, _count: { select: { attachments: true, modelImages: true, workLogs: true } } },
  });
  if (!userToDelete) return notFoundResponse("User");

  const adminCount = await prisma.user.count({ where: { role: Role.ADMIN } });
  if (isAdmin(userToDelete.role) && adminCount <= 1) {
    return NextResponse.json({ error: "Cannot delete the last admin account." }, { status: 400 });
  }

  // Attachments, model photos and work logs keep pointing at the person who
  // made them, so a user with any of them cannot be deleted.
  const owned = userRecordsSummary(userToDelete._count);
  if (owned) return userHasRecordsResponse(owned);

  try {
    await prisma.user.delete({ where: { id } });
  } catch (err) {
    // Deleted by a concurrent request since the read.
    if (isRecordNotFoundError(err)) return notFoundResponse("User");
    // A record pointing at the user was added since the count.
    if (isForeignKeyError(err)) return userHasRecordsResponse("records");
    throw err;
  }
  await logAudit({
    session,
    req,
    action: "DELETE",
    entityType: "User",
    entityId: id,
    entityName: userToDelete.email,
    detail: { snapshot: { Email: userToDelete.email, Role: userToDelete.role } },
  });
  return NextResponse.json({ ok: true });
}

/** "3 attachments, 1 model photo and 12 work log entries", or null when there are none. */
function userRecordsSummary(counts: { attachments: number; modelImages: number; workLogs: number }): string | null {
  const parts = [
    [counts.attachments, "attachment", "attachments"],
    [counts.modelImages, "model photo", "model photos"],
    [counts.workLogs, "work log entry", "work log entries"],
  ] as const;
  const named = parts.filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  if (named.length === 0) return null;
  return named.length === 1 ? named[0] : `${named.slice(0, -1).join(", ")} and ${named[named.length - 1]}`;
}

function userHasRecordsResponse(owned: string) {
  return NextResponse.json(
    {
      error: `This user is linked to ${owned} and cannot be deleted. Change their role to Viewer instead.`,
      code: "userHasRecords",
    },
    { status: 400 }
  );
}
