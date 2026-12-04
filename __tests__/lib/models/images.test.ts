import { describe, it, expect, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { modelImageKey, moveModelImages, inheritSku } from "@/lib/models/images";

function makeTx() {
  return {
    modelImage: {
      aggregate: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    model: { findUnique: vi.fn(), update: vi.fn() },
  };
}
const asTx = (tx: ReturnType<typeof makeTx>) => tx as unknown as Prisma.TransactionClient;

describe("modelImageKey", () => {
  it("lower-cases an allowed extension", () => {
    expect(modelImageKey("mo1", "Front.JPG")).toMatch(/^models\/mo1\/[0-9a-f-]{36}\.jpg$/);
  });
  it("drops a disallowed extension", () => {
    expect(modelImageKey("mo1", "x.php")).toMatch(/^models\/mo1\/[0-9a-f-]{36}$/);
  });
  it("rejects an unsafe model id", () => {
    expect(modelImageKey("../x", "a.png")).toBeNull();
  });
});

describe("moveModelImages", () => {
  it("appends source images after the target's, keeping order", async () => {
    const tx = makeTx();
    tx.modelImage.aggregate.mockResolvedValue({ _max: { position: 1 } });
    tx.modelImage.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    expect(await moveModelImages(asTx(tx), "src", "dst")).toBe(2);
    expect(tx.modelImage.update).toHaveBeenNthCalledWith(1, {
      where: { id: "a" },
      data: { modelId: "dst", position: 2 },
    });
    expect(tx.modelImage.update).toHaveBeenNthCalledWith(2, {
      where: { id: "b" },
      data: { modelId: "dst", position: 3 },
    });
  });
  it("starts at 0 when the target has no images", async () => {
    const tx = makeTx();
    tx.modelImage.aggregate.mockResolvedValue({ _max: { position: null } });
    tx.modelImage.findMany.mockResolvedValue([{ id: "a" }]);
    await moveModelImages(asTx(tx), "src", "dst");
    expect(tx.modelImage.update).toHaveBeenCalledWith({
      where: { id: "a" },
      data: { modelId: "dst", position: 0 },
    });
  });
  it("returns 0 without updates when the source has none", async () => {
    const tx = makeTx();
    tx.modelImage.aggregate.mockResolvedValue({ _max: { position: 3 } });
    tx.modelImage.findMany.mockResolvedValue([]);
    expect(await moveModelImages(asTx(tx), "src", "dst")).toBe(0);
    expect(tx.modelImage.update).not.toHaveBeenCalled();
  });
});

describe("inheritSku", () => {
  it("copies the source sku to a target without one", async () => {
    const tx = makeTx();
    tx.model.findUnique
      .mockResolvedValueOnce({ sku: "A" })
      .mockResolvedValueOnce({ sku: null });
    expect(await inheritSku(asTx(tx), "src", "dst")).toBe("A");
    expect(tx.model.update).toHaveBeenCalledWith({ where: { id: "dst" }, data: { sku: "A" } });
  });
  it("keeps the target's own sku", async () => {
    const tx = makeTx();
    tx.model.findUnique
      .mockResolvedValueOnce({ sku: "A" })
      .mockResolvedValueOnce({ sku: "B" });
    expect(await inheritSku(asTx(tx), "src", "dst")).toBeNull();
    expect(tx.model.update).not.toHaveBeenCalled();
  });
  it("does nothing when neither has a sku", async () => {
    const tx = makeTx();
    tx.model.findUnique.mockResolvedValue({ sku: null });
    await inheritSku(asTx(tx), "src", "dst");
    expect(tx.model.update).not.toHaveBeenCalled();
  });
});
