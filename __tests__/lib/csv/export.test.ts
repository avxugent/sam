import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  __esModule: true,
  prisma: {
    location: { findMany: vi.fn() },
    asset: { findMany: vi.fn() },
    stockItem: { findMany: vi.fn() },
    user: { findMany: vi.fn() },
    $queryRaw: vi.fn(),
  },
}));
// The stock export resolves its location paths through this helper; its own
// tree query is covered by the path tests, so it is stubbed with the fixture.
vi.mock("@/lib/locations/path", () => ({ locationExportPathsBatch: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { locationExportPathsBatch } from "@/lib/locations/path";
import { ancestorChain } from "@/lib/locations/tree";
import { parseImportRow } from "@/lib/csv/import";
import { ASSET_CSV_COLUMNS, CUSTOM_FIELD_COLUMNS } from "@/lib/csv/columns";
import { generateActiveAssetsCsv, generateDecommissionedCsv, generateHostnameComplianceCsv, generateReportCsv, generateStockCsv } from "@/lib/csv/export";

const mockLocFind = vi.mocked(prisma.location.findMany);
const mockAssetFind = vi.mocked(prisma.asset.findMany);
const mockStockFind = vi.mocked(prisma.stockItem.findMany);

// campus → building → room hierarchy
const LOCATIONS = [
  { id: "campus", name: "Campus A", fiNumber: null, parentId: null },
  { id: "bldg", name: "Building B", fiNumber: null, parentId: "campus" },
  { id: "room", name: "Room 101", fiNumber: "14.10.100.013", parentId: "bldg" },
];

function asset(overrides: Record<string, unknown> = {}) {
  return {
    id: "a1",
    model: { name: "OptiPlex 7090" },
    serialNumber: "SN123",
    quantity: 1,
    hostname: "pc-01",
    installationDate: new Date("2024-01-15T00:00:00Z"),
    invoiceDate: new Date("2024-02-20T00:00:00Z"),
    invoiceNumber: "INV-9",
    status: "INSTALLED",
    type: { name: "Desktop" },
    manufacturer: { name: "Dell" },
    macAddresses: [{ address: "aa:bb:cc:dd:ee:ff" }],
    customFields: [{ key: "guid", value: "G-1" }],
    location: LOCATIONS[2],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockLocFind.mockResolvedValue(LOCATIONS as never);
  mockAssetFind.mockResolvedValue([asset()] as never);
  vi.mocked(prisma.user.findMany).mockResolvedValue([] as never);
});

describe("MODEL_SKU export column", () => {
  it("is not an import column", () => {
    expect(ASSET_CSV_COLUMNS).not.toContain("MODEL_SKU");
  });

  it("ends the active asset header and carries the SKU, empty for room rows and no-SKU models", async () => {
    mockAssetFind.mockResolvedValue([asset({ model: { name: "X", sku: "SKU-1" } }), asset({ id: "a2" })] as never);
    mockLocFind.mockResolvedValue([...LOCATIONS, { id: "room2", name: "Room 2", fiNumber: null, parentId: "bldg" }] as never);
    const lines = (await generateActiveAssetsCsv()).split("\r\n").map((l) => l.split(";"));
    const width = lines[0].length;
    expect(lines[0][width - 1]).toBe("MODEL_SKU");
    expect(lines[1][width - 1]).toBe("SKU-1");
    expect(lines[2][width - 1]).toBe("");
    expect(lines[3]).toHaveLength(width);
    expect(lines[3][width - 1]).toBe("");
  });

  it("selects sku on the model in the asset query", async () => {
    await generateActiveAssetsCsv();
    expect(mockAssetFind).toHaveBeenCalledWith(
      expect.objectContaining({ include: expect.objectContaining({ model: { select: { name: true, sku: true } } }) })
    );
  });

  it("is in the decommissioned export too, with matching cell counts", async () => {
    mockAssetFind.mockResolvedValue([{ ...asset({ status: "DECOMMISSIONED", model: { name: "X", sku: "SKU-9" } }) }] as never);
    const [header, row] = (await generateDecommissionedCsv()).split("\r\n").map((l) => l.split(";"));
    expect(row).toHaveLength(header.length);
    expect(row[header.indexOf("MODEL_SKU")]).toBe("SKU-9");
  });

  it("sits right after MODEL in the stock export", async () => {
    vi.mocked(locationExportPathsBatch).mockResolvedValue(new Map());
    mockStockFind.mockResolvedValue([
      { type: null, manufacturer: null, model: { name: "M", sku: "S-1" }, quantity: 1, metadata: null, locationId: null, reservedForLocationId: null },
      { type: null, manufacturer: null, model: null, quantity: 1, metadata: null, locationId: null, reservedForLocationId: null },
    ] as never);
    const [header, r1, r2] = (await generateStockCsv()).split("\r\n").map((l) => l.split(";"));
    expect(header.indexOf("MODEL_SKU")).toBe(3);
    expect(r1[3]).toBe("S-1");
    expect(r2[3]).toBe("");
  });
});

describe("generateActiveAssetsCsv()", () => {
  it("emits a header row first", async () => {
    const csv = await generateActiveAssetsCsv();
    const header = csv.split("\r\n")[0];
    expect(header.startsWith("CAMPUS;GEBOUW;LOKAAL;FI NUMMER;")).toBe(true);
    expect(header).toContain("GUID");
    expect(header).toContain("CONTACTPERSOON");
  });

  it("writes every custom field the import stores back under its import column", async () => {
    // Exactly what parseImportRow stores for a row that fills every legacy column.
    const parsed = parseImportRow(
      Object.fromEntries([["LOKAAL", "Room 101"], ...CUSTOM_FIELD_COLUMNS.map(({ column }) => [column, `v-${column}`])]),
      new Map()
    );
    if ("skip" in parsed) throw new Error("row skipped");
    mockAssetFind.mockResolvedValue([asset({ customFields: parsed.asset.customFields })] as never);

    const [header, row] = (await generateActiveAssetsCsv()).split("\r\n").map((line) => line.split(";"));
    for (const { column } of CUSTOM_FIELD_COLUMNS) {
      expect(row[header.indexOf(column)]).toBe(`v-${column}`);
    }
  });

  it("maps an asset row with full hierarchy, mac, dates, and custom fields", async () => {
    const csv = await generateActiveAssetsCsv();
    const row = csv.split("\r\n")[1].split(";");
    expect(row[0]).toBe("Campus A");
    expect(row[1]).toBe("Building B");
    expect(row[2]).toBe("Room 101");
    expect(row[3]).toBe("14.10.100.013");
    expect(row[4]).toBe("Desktop");
    expect(row[5]).toBe("Dell");
    expect(row[6]).toBe("OptiPlex 7090");
    expect(row[7]).toBe("SN123");
    expect(row[8]).toBe("1");
    expect(row[9]).toBe("aa:bb:cc:dd:ee:ff");
    expect(row[10]).toBe("pc-01");
    expect(row[11]).toBe("2024-01-15");
    expect(row[12]).toBe("2024-02-20");
    expect(row[13]).toBe("INV-9");
    // GUID is the first custom field column
    expect(row[14]).toBe("G-1");
  });

  it("exports the physical unit count for a bulk item", async () => {
    mockAssetFind.mockResolvedValue([asset({ quantity: 12, serialNumber: null })] as never);
    const csv = await generateActiveAssetsCsv();
    const row = csv.split("\r\n")[1].split(";");
    expect(row[8]).toBe("12");
  });

  it("exports installed assets only", async () => {
    await generateActiveAssetsCsv();
    expect(mockAssetFind).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "INSTALLED" } })
    );
  });

  it("escapes cells containing the delimiter, quotes, or newlines", async () => {
    mockAssetFind.mockResolvedValue([
      asset({ model: { name: 'has;semi' }, serialNumber: 'a"b', hostname: "line\nbreak" }),
    ] as never);
    const csv = await generateActiveAssetsCsv();
    const row = csv.split("\r\n")[1];
    expect(row).toContain('"has;semi"');
    expect(row).toContain('"a""b"'); // doubled quote
    expect(row).toContain('"line\nbreak"');
  });

  it("falls back to location name when room level is missing", async () => {
    const flat = [{ id: "solo", name: "Standalone", fiNumber: null, parentId: null }];
    mockLocFind.mockResolvedValue(flat as never);
    mockAssetFind.mockResolvedValue([asset({ location: flat[0] })] as never);
    const csv = await generateActiveAssetsCsv();
    const row = csv.split("\r\n")[1].split(";");
    // campus=Standalone, building="", room falls back to loc.name
    expect(row[0]).toBe("Standalone");
    expect(row[2]).toBe("Standalone");
  });

  it("appends asset-less leaf locations, skipping non-leaf ones", async () => {
    mockAssetFind.mockResolvedValue([] as never); // no assets at all
    const csv = await generateActiveAssetsCsv();
    const lines = csv.split("\r\n");
    // header + one row for the leaf "room"; campus & bldg are non-leaf → skipped
    expect(lines).toHaveLength(2);
    const row = lines[1].split(";");
    expect(row[2]).toBe("Room 101");
    expect(row[4]).toBe(""); // empty asset fields
  });

  it("formats empty string for missing dates", async () => {
    mockAssetFind.mockResolvedValue([
      asset({ installationDate: null, invoiceDate: null }),
    ] as never);
    const csv = await generateActiveAssetsCsv();
    const row = csv.split("\r\n")[1].split(";");
    expect(row[11]).toBe("");
    expect(row[12]).toBe("");
  });

  it("filters on status only — never excludes maintenance-room assets", async () => {
    await generateActiveAssetsCsv();
    const call = mockAssetFind.mock.calls[0][0] as { where: Record<string, unknown> };
    // Exactly the status filter: no location / inMaintenance constraint that
    // could drop assets sitting in a room that is in maintenance.
    expect(call.where).toEqual({ status: "INSTALLED" });
  });
});

describe("generateDecommissionedCsv()", () => {
  function decommissioned(overrides: Record<string, unknown> = {}) {
    return asset({
      status: "DECOMMISSIONED",
      decommissionedAt: new Date("2025-03-10T00:00:00Z"),
      decommissionNote: "end of life",
      lastLocationName: "Room 101",
      lastLocationFiNumber: "14.10.100.013",
      ...overrides,
    });
  }

  it("queries only DECOMMISSIONED assets and appends the decommission columns", async () => {
    mockAssetFind.mockResolvedValue([
      decommissioned({ disposalMethod: "WIPED", decommissionedById: "u1" }),
    ] as never);
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: "u1", name: "Jane Doe" }] as never);
    const csv = await generateDecommissionedCsv();

    expect(mockAssetFind).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "DECOMMISSIONED" } })
    );

    const lines = csv.split("\r\n");
    const header = lines[0];
    expect(header.endsWith("DECOMMISSIONED_AT;DECOMMISSION_NOTE;DISPOSAL_METHOD;DECOMMISSIONED_BY;LAST_LOCATION;LAST_FI_NUMBER")).toBe(true);

    const row = lines[1].split(";");
    expect(row.slice(-6)).toEqual([
      "2025-03-10",
      "end of life",
      "WIPED",
      "Jane Doe",
      "Room 101",
      "14.10.100.013",
    ]);
  });

  it("falls back to the raw id when the decommissioner was deleted", async () => {
    mockAssetFind.mockResolvedValue([
      decommissioned({ disposalMethod: "DESTROYED", decommissionedById: "gone" }),
    ] as never);
    const csv = await generateDecommissionedCsv();
    const row = csv.split("\r\n")[1].split(";");
    expect(row.slice(-4, -2)).toEqual(["DESTROYED", "gone"]);
  });

  it("renders empty cells for an asset with all-null fields", async () => {
    mockAssetFind.mockResolvedValue([
      decommissioned({
        type: null,
        manufacturer: null,
        model: null,
        serialNumber: null,
        hostname: null,
        installationDate: null,
        invoiceDate: null,
        invoiceNumber: null,
        macAddresses: [],
        customFields: [],
        decommissionedAt: null,
        decommissionNote: null,
        lastLocationName: null,
        lastLocationFiNumber: null,
      }),
    ] as never);
    const csv = await generateDecommissionedCsv();
    const row = csv.split("\r\n")[1].split(";");
    // Location columns still resolve; the trailing decommission cells are empty.
    expect(row[2]).toBe("Room 101");
    expect(row.slice(-4)).toEqual(["", "", "", ""]);
  });
});

describe("generateStockCsv()", () => {
  function stockItem(overrides: Record<string, unknown> = {}) {
    return {
      id: "s1",
      model: { name: "Latitude 5540" },
      serialNumber: "SN-STK",
      quantity: 3,
      locationId: "bldg",
      reservedForLocationId: "room",
      metadata: JSON.stringify({ macAddresses: [{ address: "11:22:33:44:55:66" }] }),
      notes: "spare",
      invoiceDate: new Date("2024-05-01T00:00:00Z"),
      invoiceNumber: "INV-STK",
      type: { name: "Laptop" },
      manufacturer: { name: "Dell" },
      ...overrides,
    };
  }

  beforeEach(() => {
    // Paths from the fixture tree; the export's own query is the FI-number lookup.
    const byId = new Map(LOCATIONS.map((l) => [l.id, l]));
    vi.mocked(locationExportPathsBatch).mockImplementation(async (ids, separator = " - ") =>
      new Map(ids.map((id) => [id, ancestorChain(id, byId).map((l) => l.name).join(separator)]))
    );
    mockLocFind.mockResolvedValue([{ id: "room", fiNumber: "14.10.100.013" }] as never);
  });

  it("emits the stock header and maps a row with reserved location and mac", async () => {
    mockStockFind.mockResolvedValue([stockItem()] as never);
    const csv = await generateStockCsv();
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("TYPE;BRAND;MODEL;MODEL_SKU;SERIAL;QUANTITY;STORAGE_LOCATION;RESERVED_FOR;RESERVED_FI;MAC;NOTES;INVOICE_DATE;INVOICE_NUMBER");

    const row = lines[1].split(";");
    expect(row[0]).toBe("Laptop");
    expect(row[1]).toBe("Dell");
    expect(row[2]).toBe("Latitude 5540");
    expect(row[4]).toBe("SN-STK");
    expect(row[5]).toBe("3");
    expect(row[6]).toBe("Campus A - Building B");
    expect(row[7]).toBe("Campus A - Building B - Room 101");
    expect(row[8]).toBe("14.10.100.013");
    expect(row[9]).toBe("11:22:33:44:55:66");
    expect(row[10]).toBe("spare");
    expect(row[11]).toBe("2024-05-01");
    expect(row[12]).toBe("INV-STK");
  });

  it("leaves location/reserved/mac columns empty for unassigned items with no metadata", async () => {
    mockStockFind.mockResolvedValue([
      stockItem({
        locationId: null,
        reservedForLocationId: null,
        metadata: null,
        type: null,
        manufacturer: null,
        serialNumber: null,
        notes: null,
        invoiceDate: null,
        invoiceNumber: null,
      }),
    ] as never);
    const csv = await generateStockCsv();
    const row = csv.split("\r\n")[1].split(";");
    expect(row[0]).toBe(""); // TYPE
    expect(row[1]).toBe(""); // BRAND
    expect(row[6]).toBe(""); // STORAGE_LOCATION
    expect(row[7]).toBe(""); // RESERVED_FOR
    expect(row[8]).toBe(""); // RESERVED_FI
    expect(row[9]).toBe(""); // MAC
    expect(row[10]).toBe(""); // NOTES
    expect(row[11]).toBe(""); // INVOICE_DATE
  });

  it("treats malformed metadata as no mac addresses", async () => {
    mockStockFind.mockResolvedValue([
      stockItem({ reservedForLocationId: null, metadata: "{not valid json" }),
    ] as never);
    const csv = await generateStockCsv();
    const row = csv.split("\r\n")[1].split(";");
    expect(row[9]).toBe(""); // MAC — parse failure falls back to empty
  });
});

describe("generateUsersCsv", () => {
  it("produces header + one row per user, escaping cells", async () => {
    const { generateUsersCsv } = await import("@/lib/csv/export");
    const csv = generateUsersCsv([
      {
        name: 'Doe; "Jane"',
        email: "jane@x.y",
        role: "ADMIN",
        provider: "credentials",
        totpEnabled: true,
        twoFactorRequired: false,
        lastLoginAt: new Date("2026-01-02T03:04:05Z"),
      },
      {
        name: "No Login",
        email: "n@x.y",
        role: "VIEWER",
        provider: "microsoft-entra-id",
        totpEnabled: false,
        twoFactorRequired: false,
        lastLoginAt: null,
      },
    ]);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("NAME;EMAIL;ROLE;PROVIDER;2FA_ENABLED;2FA_REQUIRED;LAST_LOGIN");
    expect(lines[1]).toBe('"Doe; ""Jane""";jane@x.y;ADMIN;credentials;yes;no;2026-01-02T03:04:05.000Z');
    expect(lines[2]).toBe("No Login;n@x.y;VIEWER;microsoft-entra-id;no;no;");
  });

  it("returns only the header for an empty user list", async () => {
    const { generateUsersCsv } = await import("@/lib/csv/export");
    expect(generateUsersCsv([])).toBe("NAME;EMAIL;ROLE;PROVIDER;2FA_ENABLED;2FA_REQUIRED;LAST_LOGIN");
  });
});

describe("CSV round-trip contract", () => {
  // Every exported column must be recognized by the import route — if this
  // fails you added an export column without teaching the import to read it.
  const IMPORT_RECOGNIZED = [
    "CAMPUS", "GEBOUW", "LOKAAL", "FI NUMMER",
    "TYPE", "BRAND", "MODEL", "SERIAL", "MAC", "IP_HOSTNAME",
    "INSTALL_DATE", "Factuurdatum", "Factuurnummer",
    "GUID", "QUANTITY", "DIAGONAL", "WIDTH", "HEIGHT",
    "MIC_TYPE", "FREQUENCY", "ROOM_LOCATION", "INTEGRATOR", "CONTACTPERSOON",
    "OWNER", "CRITICALITY", "END_OF_SUPPORT", "SUPPLIER",
  ];
  // Export-only: the import ignores it, so it stays out of ASSET_CSV_COLUMNS.
  const EXPORT_ONLY = ["MODEL_SKU"];

  it("export headers are a subset of import-recognized headers", async () => {
    const csv = await generateActiveAssetsCsv();
    const headers = csv.split("\r\n")[0].split(";");
    const unknown = headers.filter((h) => !IMPORT_RECOGNIZED.includes(h) && !EXPORT_ONLY.includes(h));
    expect(unknown).toEqual([]);
  });

  it("exports the new NIS2 columns with owner as email", async () => {
    mockAssetFind.mockResolvedValue([
      asset({
        ownerId: "u1",
        criticality: "HIGH",
        endOfSupportDate: new Date("2030-06-30T00:00:00Z"),
        supplier: { name: "CampusStore" },
      }),
    ] as never);
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: "u1", email: "jane@x.y" }] as never);

    const csv = await generateActiveAssetsCsv();
    const lines = csv.split("\r\n");
    expect(lines[0].endsWith("OWNER;CRITICALITY;END_OF_SUPPORT;SUPPLIER;MODEL_SKU")).toBe(true);
    const row = lines[1].split(";");
    expect(row.slice(-5, -1)).toEqual(["jane@x.y", "HIGH", "2030-06-30", "CampusStore"]);
  });
});

describe("generateReportCsv() / generateHostnameComplianceCsv()", () => {
  it("writes an asset report's chosen columns, ';'-delimited", () => {
    const csv = generateReportCsv(
      { filters: [], groupBy: "none", columns: ["model", "hostname"] } as never,
      { source: "asset", rows: [{ model: "XPS; 13", hostname: null }], groups: [], total: 1 } as never
    );
    expect(csv.split("\r\n")).toEqual(["Model;Hostname", '"XPS; 13";']);
  });

  it("writes a location report's review grid", () => {
    const csv = generateReportCsv(
      { source: "location" } as never,
      {
        source: "location",
        itemColumns: [{ id: "i1", name: "Review" }],
        rows: [{ campus: "C", building: null, name: "Room", fiNumber: null, items: { i1: { filled: false, date: "2026-01-01" } } }],
      } as never
    );
    expect(csv.split("\r\n")).toEqual(["Campus;Building;Room;FI number;Review", "C;;Room;;Overdue (2026-01-01)"]);
  });

  it("writes one row per non-compliant hostname", () => {
    const csv = generateHostnameComplianceCsv([
      { typeName: "PC", pattern: "^pc-", nonCompliantAssets: [{ hostname: "x", model: null, serialNumber: "S", locationPath: "A > B", fiNumber: null }] },
    ] as never);
    expect(csv.split("\r\n")).toEqual(["TYPE;PATTERN;HOSTNAME;MODEL;SERIAL;LOCATION;FI_NUMBER", "PC;^pc-;x;;S;A > B;"]);
  });
});

describe("generateReportCsv() — mismatched result", () => {
  it("throws instead of returning an empty CSV when an asset result meets a location definition", () => {
    expect(() =>
      generateReportCsv(
        { source: "location", itemIds: ["i1"], status: "all" },
        { source: "asset", rows: [], groups: [], total: 0 }
      )
    ).toThrow("Report result does not match its definition");
  });
});
