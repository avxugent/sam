import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    stockItem: { findUnique: vi.fn() },
    auditLog: { findMany: vi.fn() },
  },
}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { GET as getHistory } from "@/app/api/stock/[id]/history/route";

const mockAuth = vi.mocked(auth);
const mockFindUnique = vi.mocked(prisma.stockItem.findUnique);
const mockFindMany = vi.mocked(prisma.auditLog.findMany);

const req = () => new NextRequest("http://localhost/api/stock/s1/history");
const PARAMS = Promise.resolve({ id: "s1" });

beforeEach(() => vi.clearAllMocks());

describe("GET /api/stock/[id]/history", () => {
  it("returns 401 when unauthenticated", async () => {
    mockAuth.mockResolvedValue(null as never);
    const res = await getHistory(req(), { params: PARAMS });
    expect(res.status).toBe(401);
  });

  it("returns 404 for an unknown stock item", async () => {
    mockAuth.mockResolvedValue({ user: { id: "u1", role: "VIEWER" } } as never);
    mockFindUnique.mockResolvedValue(null as never);
    const res = await getHistory(req(), { params: PARAMS });
    expect(res.status).toBe(404);
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("returns the entries of the item's lineage, newest first", async () => {
    mockAuth.mockResolvedValue({ user: { id: "u1", role: "VIEWER" } } as never);
    mockFindUnique.mockResolvedValue({ lineageId: "lin1" } as never);
    mockFindMany.mockResolvedValue([{ id: "log1" }] as never);
    const res = await getHistory(req(), { params: PARAMS });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: "log1" }]);
    expect(mockFindUnique).toHaveBeenCalledWith({ where: { id: "s1" }, select: { lineageId: true } });
    expect(mockFindMany).toHaveBeenCalledWith({ where: { lineageId: "lin1" }, orderBy: { timestamp: "desc" } });
  });
});
