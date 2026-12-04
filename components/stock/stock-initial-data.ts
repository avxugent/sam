import type { StockItem } from "@/components/stock/stock-item-table";
import type { StockItemInitialData } from "@/components/stock/stock-item-form-dialog";
import { toIsoDay } from "@/lib/dates";
import { stockMetadataMacs } from "@/lib/stock-metadata";

/** The edit form's initial values for a stock item; `locationBreadcrumb` is the storage location's path, if any. */
export function stockInitialData(item: StockItem, locationBreadcrumb: string | null): StockItemInitialData {
  return {
    typeId: item.typeId,
    typeName: item.type.name,
    manufacturerId: item.manufacturerId ?? null,
    manufacturerName: item.manufacturer?.name ?? null,
    modelId: item.modelId ?? "",
    serialNumber: item.serialNumber ?? null,
    quantity: item.quantity,
    notes: item.notes ?? null,
    locationId: item.locationId ?? null,
    locationBreadcrumb,
    invoiceNumber: item.invoiceNumber ?? null,
    invoiceDate: item.invoiceDate ? toIsoDay(item.invoiceDate) : null,
    macAddresses: stockMetadataMacs(item.metadata),
  };
}
