import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: vi.fn() }),
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
const mockToast = vi.fn();
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: mockToast }) }));
vi.mock("@/components/assets/asset-history-timeline", () => ({
  AssetHistoryTimeline: ({ historyUrl }: { historyUrl: string }) => <div data-testid="timeline">{historyUrl}</div>,
}));
vi.mock("@/components/inventory/model-photos", () => ({ ModelPhotos: () => <div data-testid="photos" /> }));
vi.mock("@/components/stock/stock-item-form-dialog", () => ({
  StockItemFormDialog: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/stock/deploy-stock-dialog", () => ({ DeployStockDialog: () => null }));
const mockFetch = vi.fn();
global.fetch = mockFetch as never;

import { StockDetailClient, type StockDetailItem } from "@/components/stock/stock-detail-client";

const ITEM: StockDetailItem = {
  id: "s1", typeId: "at1", type: { id: "at1", name: "Laptop" },
  manufacturerId: "m1", manufacturer: { id: "m1", name: "Dell" },
  modelId: "mo1", model: { id: "mo1", name: "XPS 13", sku: "SKU-9", images: [] },
  serialNumber: "SN1", quantity: 1, invoiceNumber: "INV-1", invoiceDate: "2026-01-02", notes: "Shelf 3",
  locationId: "loc1", location: { id: "loc1", name: "Room" }, reservedForLocationId: "loc2",
  metadata: JSON.stringify({ hostname: "pc1.example.com", macAddresses: [{ address: "AA:BB:CC:DD:EE:FF" }] }),
};

const renderIt = (role: string) =>
  render(<StockDetailClient item={ITEM} userRole={role as never} storageBreadcrumb="Campus › Room" reservedForBreadcrumb="Campus › Lab" />);

beforeEach(() => {
  vi.clearAllMocks();
  mockFetch.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
});

describe("<StockDetailClient />", () => {
  it("renders model, SKU, breadcrumbs and preserved metadata", () => {
    renderIt("VIEWER");
    expect(screen.getByRole("heading", { name: "XPS 13" })).toBeInTheDocument();
    expect(screen.getAllByText("SKU-9").length).toBeGreaterThan(0);
    expect(screen.getByText("Campus › Room")).toBeInTheDocument();
    expect(screen.getByText("Campus › Lab")).toBeInTheDocument();
    expect(screen.getByText("pc1.example.com")).toBeInTheDocument();
    expect(screen.getByText("AA:BB:CC:DD:EE:FF")).toBeInTheDocument();
    expect(screen.getByTestId("timeline")).toHaveTextContent("/api/stock/s1/history");
  });

  it("links back to the stock list", () => {
    renderIt("VIEWER");
    expect(screen.getByRole("link", { name: "title" })).toHaveAttribute("href", "/stock");
  });

  it("hides actions from a viewer", () => {
    renderIt("VIEWER");
    expect(screen.queryByRole("button", { name: "edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "deploy" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "delete" })).not.toBeInTheDocument();
  });

  it("shows all actions to an editor", () => {
    renderIt("EDITOR");
    expect(screen.getByRole("button", { name: "edit" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "deploy" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "delete" })).toBeInTheDocument();
  });

  async function confirmDelete() {
    const user = userEvent.setup();
    renderIt("EDITOR");
    await user.click(screen.getByRole("button", { name: "delete" }));
    const buttons = screen.getAllByRole("button", { name: "delete" });
    await user.click(buttons[buttons.length - 1]);
  }

  it("deletes the item and returns to the stock list", async () => {
    await confirmDelete();
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/stock"));
    expect(mockFetch).toHaveBeenCalledWith("/api/stock/s1", expect.objectContaining({ method: "DELETE" }));
  });

  it("shows a toast and stays when the delete fails", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: "boom" }) });
    await confirmDelete();
    await waitFor(() => expect(mockToast).toHaveBeenCalled());
    expect(mockPush).not.toHaveBeenCalled();
  });
});
