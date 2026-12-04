import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
const mockToast = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: mockToast }) }));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch: vi.fn(),
}));

import { ModelPhotosManager } from "@/components/admin/catalog/model-photos-manager";
import { apiFetch } from "@/lib/api-client";

const mockApiFetch = vi.mocked(apiFetch);
const img = (id: string, position: number) => ({ id, originalName: `${id}.png`, mimeType: "image/png", size: 10, position });
const LIST = [img("a", 0), img("b", 1), img("c", 2)];

function mockList(list = LIST) {
  mockApiFetch.mockResolvedValueOnce({ ok: true, status: 200, data: list });
}

beforeEach(() => vi.resetAllMocks());

describe("ModelPhotosManager", () => {
  it("renders thumbnails and labels the first as main", async () => {
    mockList();
    render(<ModelPhotosManager modelId="m1" />);
    const imgs = await screen.findAllByRole("img");
    expect(imgs).toHaveLength(3);
    expect(imgs[0]).toHaveAttribute("src", "/api/models/m1/images/a");
    expect(mockApiFetch.mock.calls[0][0]).toBe("/api/models/m1/images");
    expect(screen.getAllByText("mainPhoto")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "makeMain" })).toHaveLength(2);
  });

  it("sends the order with the chosen image first", async () => {
    mockList();
    render(<ModelPhotosManager modelId="m1" />);
    await screen.findAllByRole("img");
    mockApiFetch.mockResolvedValueOnce({ ok: true, status: 200, data: [img("b", 0), img("a", 1), img("c", 2)] });
    await userEvent.click(screen.getAllByRole("button", { name: "makeMain" })[0]);
    await waitFor(() => expect(mockApiFetch.mock.calls[1][0]).toBe("/api/models/m1/images/order"));
    expect(mockApiFetch.mock.calls[1][1]!.method).toBe("PUT");
    expect(JSON.parse(mockApiFetch.mock.calls[1][1]!.body as string)).toEqual({ imageIds: ["b", "a", "c"] });
    await waitFor(() => expect(screen.getAllByRole("img")[0]).toHaveAttribute("src", "/api/models/m1/images/b"));
  });

  it("removes a photo after confirmation", async () => {
    mockList();
    render(<ModelPhotosManager modelId="m1" />);
    await screen.findAllByRole("img");
    mockApiFetch.mockResolvedValueOnce({ ok: true, status: 200, data: { ok: true } });
    await userEvent.click(screen.getAllByRole("button", { name: "removePhoto" })[1]);
    expect(mockApiFetch).toHaveBeenCalledTimes(1);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("removePhotoConfirm")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "remove" }));
    await waitFor(() => expect(mockApiFetch.mock.calls[1][0]).toBe("/api/models/m1/images/b"));
    expect(mockApiFetch.mock.calls[1][1]!.method).toBe("DELETE");
    await waitFor(() => expect(screen.getAllByRole("img")).toHaveLength(2));
  });

  it("uploads a file as multipart form data", async () => {
    mockList([]);
    render(<ModelPhotosManager modelId="m1" />);
    const input = await screen.findByLabelText("addPhoto");
    expect(input).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
    mockApiFetch.mockResolvedValueOnce({ ok: true, status: 201, data: img("n", 0) });
    await userEvent.upload(input, new File(["x"], "n.png", { type: "image/png" }));
    await waitFor(() => expect(mockApiFetch.mock.calls[1][0]).toBe("/api/models/m1/images"));
    const init = mockApiFetch.mock.calls[1][1]!;
    expect(init.method).toBe("POST");
    expect((init.body as FormData).get("file")).toBeInstanceOf(File);
    await waitFor(() => expect(screen.getAllByRole("img")).toHaveLength(1));
  });

  it("toasts a failed upload", async () => {
    mockList([]);
    render(<ModelPhotosManager modelId="m1" />);
    const input = await screen.findByLabelText("addPhoto");
    mockApiFetch.mockResolvedValueOnce({ ok: false, status: 400, error: { error: "Unsupported file type" } });
    await userEvent.upload(input, new File(["x"], "n.png", { type: "image/png" }));
    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ description: "Unsupported file type", variant: "destructive" })),
    );
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });
});
