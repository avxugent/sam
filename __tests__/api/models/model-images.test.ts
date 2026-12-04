// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => {
  const prisma = {
    model: { findUnique: vi.fn() },
    modelImage: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
      update: vi.fn(),
    },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(prisma));
  return { prisma };
});
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
vi.mock("@/lib/uploads/storage", async () => {
  const actual = await vi.importActual<typeof import("@/lib/uploads/storage")>("@/lib/uploads/storage");
  return { ...actual, getStorageDriver: vi.fn() };
});

import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { getStorageDriver, StorageNotFoundError } from "@/lib/uploads/storage";
import { GET as list, POST } from "@/app/api/models/[id]/images/route";
import { GET as bytes, DELETE } from "@/app/api/models/[id]/images/[imageId]/route";
import { PUT as reorder } from "@/app/api/models/[id]/images/order/route";

const mockAuth = vi.mocked(auth);
const model = vi.mocked(prisma.model.findUnique);
const img = vi.mocked(prisma.modelImage);
const putObject = vi.fn();
const getObject = vi.fn();
const deleteObject = vi.fn();

const session = (role: string) => ({ user: { id: "u1", role, email: "a@x", name: "A" } });
const as = (role: string | null) => mockAuth.mockResolvedValue((role ? session(role) : null) as never);

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3]);
const params = { params: Promise.resolve({ id: "mo1" }) };
const imgParams = (imageId = "im1") => ({ params: Promise.resolve({ id: "mo1", imageId }) });

function upload(file?: File) {
  const fd = new FormData();
  if (file) fd.set("file", file);
  return new NextRequest("http://localhost/api/models/mo1/images", { method: "POST", body: fd });
}
const png = (type = "image/png", data: BlobPart = PNG, name = "a.png") => new File([data], name, { type });
const jsonReq = (body: unknown, method = "PUT") =>
  new NextRequest("http://localhost/x", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const plain = () => new NextRequest("http://localhost/x");

const row = { id: "im1", modelId: "mo1", filename: "models/mo1/u.png", originalName: "a.png", mimeType: "image/png", size: 12, position: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  putObject.mockReset().mockResolvedValue(undefined);
  getObject.mockReset();
  deleteObject.mockReset().mockResolvedValue(undefined);
  vi.mocked(getStorageDriver).mockReturnValue({ name: "local", putObject, getObject, deleteObject });
  model.mockResolvedValue({ id: "mo1", name: "Model X" } as never);
  img.count.mockResolvedValue(2 as never);
  img.create.mockResolvedValue({ id: "new", originalName: "a.png", mimeType: "image/png", size: 12, position: 2 } as never);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("auth", () => {
  it("answers 401 without a session on every route", async () => {
    as(null);
    expect((await list(plain(), params)).status).toBe(401);
    expect((await POST(upload(png()), params)).status).toBe(401);
    expect((await bytes(plain(), imgParams())).status).toBe(401);
    expect((await DELETE(plain(), imgParams())).status).toBe(401);
    expect((await reorder(jsonReq({ imageIds: [] }), params)).status).toBe(401);
  });

  it("answers 403 to an editor on every write", async () => {
    as("EDITOR");
    expect((await POST(upload(png()), params)).status).toBe(403);
    expect((await DELETE(plain(), imgParams())).status).toBe(403);
    expect((await reorder(jsonReq({ imageIds: [] }), params)).status).toBe(403);
    expect(putObject).not.toHaveBeenCalled();
  });
});

describe("GET list", () => {
  it("lets a viewer list photos in position order", async () => {
    as("VIEWER");
    img.findMany.mockResolvedValue([{ id: "im1" }] as never);
    const res = await list(plain(), params);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: "im1" }]);
    expect(img.findMany.mock.calls[0][0]).toMatchObject({ where: { modelId: "mo1" }, orderBy: { position: "asc" } });
  });

  it("404s an unknown model", async () => {
    as("VIEWER");
    model.mockResolvedValue(null as never);
    expect((await list(plain(), params)).status).toBe(404);
  });
});

describe("POST", () => {
  beforeEach(() => as("MAINTAINER"));

  it("400s without a file", async () => {
    expect((await POST(upload(), params)).status).toBe(400);
  });

  it.each(["image/gif", "image/svg+xml", "application/pdf"])("400s %s without storing", async (type) => {
    expect((await POST(upload(png(type)), params)).status).toBe(400);
    expect(putObject).not.toHaveBeenCalled();
  });

  it("400s JPEG bytes declared as PNG", async () => {
    expect((await POST(upload(png("image/png", JPEG)), params)).status).toBe(400);
    expect(putObject).not.toHaveBeenCalled();
  });

  it("400s text bytes declared as PNG", async () => {
    expect((await POST(upload(png("image/png", "<script>alert(1)</script>")), params)).status).toBe(400);
    expect(putObject).not.toHaveBeenCalled();
  });

  it("400s a file over 50 MB", async () => {
    const big = png();
    Object.defineProperty(big, "size", { value: 50 * 1024 * 1024 + 1 });
    const fd = { get: () => big } as unknown as FormData;
    const req = { formData: async () => fd } as unknown as NextRequest;
    expect((await POST(req, params)).status).toBe(400);
    expect(putObject).not.toHaveBeenCalled();
  });

  it("404s an unknown model", async () => {
    model.mockResolvedValue(null as never);
    expect((await POST(upload(png()), params)).status).toBe(404);
    expect(putObject).not.toHaveBeenCalled();
  });

  it("stores a valid PNG, appends it and audits", async () => {
    const res = await POST(upload(png()), params);
    expect(res.status).toBe(201);
    expect(putObject.mock.calls[0][0]).toMatch(/^models\/mo1\/.+\.png$/);
    expect(putObject.mock.calls[0][2]).toBe("image/png");
    const data = img.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ modelId: "mo1", position: 2, filename: putObject.mock.calls[0][0], mimeType: "image/png" });
    const body = await res.json();
    expect(body).not.toHaveProperty("filename");
    expect(vi.mocked(logAudit).mock.calls[0][0]).toMatchObject({
      action: "UPDATE", entityType: "Model", entityId: "mo1", entityName: "Model X",
      detail: { snapshot: { "Photo added": "a.png" } },
    });
  });

  it("deletes the stored object when the row cannot be created", async () => {
    img.create.mockRejectedValue(new Error("db down"));
    await expect(POST(upload(png()), params)).rejects.toThrow("db down");
    expect(deleteObject).toHaveBeenCalledWith(putObject.mock.calls[0][0]);
  });

  it("answers 404 and removes the stored file when the model is deleted during the upload", async () => {
    img.create.mockRejectedValue(Object.assign(new Error("fk"), { code: "P2003" }));
    const res = await POST(upload(png()), params);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Model not found." });
    expect(deleteObject).toHaveBeenCalledWith(putObject.mock.calls[0][0]);
    expect(vi.mocked(logAudit)).not.toHaveBeenCalled();
  });

  it("answers 502 when storage fails", async () => {
    putObject.mockRejectedValue(new Error("s3"));
    expect((await POST(upload(png()), params)).status).toBe(502);
    expect(img.create).not.toHaveBeenCalled();
  });

  it("400s a model id that is not path-safe", async () => {
    const res = await POST(upload(png()), { params: Promise.resolve({ id: "../x" }) });
    expect(res.status).toBe(400);
    expect(putObject).not.toHaveBeenCalled();
  });
});

describe("GET bytes", () => {
  beforeEach(() => as("VIEWER"));

  it("serves the image inline for a viewer", async () => {
    img.findFirst.mockResolvedValue(row as never);
    getObject.mockResolvedValue(Buffer.from(PNG));
    const res = await bytes(plain(), imgParams());
    expect(res.status).toBe(200);
    expect(img.findFirst).toHaveBeenCalledWith({ where: { id: "im1", modelId: "mo1" } });
    expect(getObject).toHaveBeenCalledWith("models/mo1/u.png");
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(res.headers.get("Content-Disposition")).toMatch(/^inline;/);
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=3600");
  });

  it("serves a photo with a non-Latin-1 name", async () => {
    img.findFirst.mockResolvedValue({ ...row, originalName: "照片.png" } as never);
    getObject.mockResolvedValue(Buffer.from(PNG));
    const res = await bytes(plain(), imgParams());
    expect(res.status).toBe(200);
    const cd = res.headers.get("Content-Disposition")!;
    expect(cd).toContain(`filename*=UTF-8''${encodeURIComponent("照片.png")}`);
    expect(cd).toContain('filename="__.png"');
  });

  it("404s an image of another model without reading storage", async () => {
    img.findFirst.mockResolvedValue(null as never);
    expect((await bytes(plain(), imgParams("other"))).status).toBe(404);
    expect(getObject).not.toHaveBeenCalled();
  });

  it("404s when the object is missing from storage", async () => {
    img.findFirst.mockResolvedValue(row as never);
    getObject.mockRejectedValue(new StorageNotFoundError("x"));
    expect((await bytes(plain(), imgParams())).status).toBe(404);
  });

  it("answers 502 on a storage error", async () => {
    img.findFirst.mockResolvedValue(row as never);
    getObject.mockRejectedValue(new Error("boom"));
    expect((await bytes(plain(), imgParams())).status).toBe(502);
  });
});

describe("DELETE", () => {
  beforeEach(() => as("MAINTAINER"));

  it("404s an image of another model without deleting anything", async () => {
    img.findFirst.mockResolvedValue(null as never);
    expect((await DELETE(plain(), imgParams("other"))).status).toBe(404);
    expect(img.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "other", modelId: "mo1" } }));
    expect(deleteObject).not.toHaveBeenCalled();
    expect(img.delete).not.toHaveBeenCalled();
  });

  it("keeps the row and answers 502 when storage fails", async () => {
    img.findFirst.mockResolvedValue({ ...row, model: { name: "Model X" } } as never);
    deleteObject.mockRejectedValue(new Error("s3"));
    expect((await DELETE(plain(), imgParams())).status).toBe(502);
    expect(img.delete).not.toHaveBeenCalled();
  });

  it("deletes the object and row, renumbers the rest and audits", async () => {
    img.findFirst.mockResolvedValue({ ...row, model: { name: "Model X" } } as never);
    img.findMany.mockResolvedValue([{ id: "b", position: 1 }, { id: "c", position: 2 }] as never);
    const res = await DELETE(plain(), imgParams());
    expect(await res.json()).toEqual({ ok: true });
    expect(deleteObject).toHaveBeenCalledWith("models/mo1/u.png");
    expect(img.delete).toHaveBeenCalledWith({ where: { id: "im1" } });
    expect(img.update).toHaveBeenCalledWith({ where: { id: "b" }, data: { position: 0 } });
    expect(img.update).toHaveBeenCalledWith({ where: { id: "c" }, data: { position: 1 } });
    expect(vi.mocked(logAudit).mock.calls[0][0]).toMatchObject({ detail: { snapshot: { "Photo removed": "a.png" } } });
  });
});

describe("PUT order", () => {
  beforeEach(() => {
    as("MAINTAINER");
    img.findMany.mockResolvedValueOnce([{ id: "a" }, { id: "b" }, { id: "c" }] as never);
  });

  it("rewrites positions to the new order", async () => {
    img.findMany.mockResolvedValueOnce([
      { id: "c", originalName: "c.png", position: 0 },
      { id: "a", originalName: "a.png", position: 1 },
      { id: "b", originalName: "b.png", position: 2 },
    ] as never);
    const res = await reorder(jsonReq({ imageIds: ["c", "a", "b"] }), params);
    expect(res.status).toBe(200);
    expect(img.update.mock.calls.map((c) => c[0])).toEqual([
      { where: { id: "c" }, data: { position: 0 } },
      { where: { id: "a" }, data: { position: 1 } },
      { where: { id: "b" }, data: { position: 2 } },
    ]);
    expect(await res.json()).toHaveLength(3);
    expect(vi.mocked(logAudit).mock.calls[0][0]).toMatchObject({
      detail: { snapshot: { "Photos reordered": "c.png, a.png, b.png" } },
    });
  });

  it.each([
    ["a missing id", ["a", "b"]],
    ["an extra id", ["a", "b", "c", "d"]],
    ["a foreign id", ["a", "b", "z"]],
    ["a duplicate id", ["a", "a", "b"]],
  ])("400s %s without updating", async (_n, imageIds) => {
    expect((await reorder(jsonReq({ imageIds }), params)).status).toBe(400);
    expect(img.update).not.toHaveBeenCalled();
  });

  it("400s a body that is not an id list", async () => {
    expect((await reorder(jsonReq({ imageIds: "a" }), params)).status).toBe(400);
  });

  it("404s an unknown model", async () => {
    model.mockResolvedValue(null as never);
    expect((await reorder(jsonReq({ imageIds: [] }), params)).status).toBe(404);
  });
});
