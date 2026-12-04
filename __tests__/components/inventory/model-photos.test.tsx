import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => (values?.name ? `${key}:${values.name}` : key),
}));

import { ModelPhotos } from "@/components/inventory/model-photos";

const img = (id: string, position: number) => ({
  id,
  originalName: `${id}.jpg`,
  mimeType: "image/jpeg",
  size: 10,
  position,
});

describe("ModelPhotos", () => {
  it("renders nothing without images", () => {
    const { container } = render(<ModelPhotos modelId="mo1" modelName="Pearl-2" images={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the first photo large and the rest as thumbnails", () => {
    render(<ModelPhotos modelId="mo1" modelName="Pearl-2" images={[img("i1", 0), img("i2", 1), img("i3", 2)]} />);
    const imgs = screen.getAllByRole("img");
    expect(imgs).toHaveLength(3);
    for (const el of imgs) expect(el.getAttribute("src")).toMatch(/^\/api\/models\/mo1\/images\/i[123]$/);
    expect(screen.getAllByRole("button")).toHaveLength(3);
  });

  it("opens the lightbox on the clicked thumbnail", async () => {
    render(<ModelPhotos modelId="mo1" modelName="Pearl-2" images={[img("i1", 0), img("i2", 1), img("i3", 2)]} />);
    await userEvent.click(screen.getAllByRole("button")[2]);
    const dialog = await screen.findByRole("dialog");
    expect(dialog.querySelector("img")?.getAttribute("src")).toBe("/api/models/mo1/images/i3");
  });
});
