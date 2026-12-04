import type { Prisma } from "@/generated/prisma/client";
import { MODEL_IMAGES_INCLUDE } from "@/lib/models/images";

/** Relations of a stock item as the stock table and form expect it; the stock page and the stock create/update endpoints return this shape. */
export const STOCK_ITEM_ROW_INCLUDE = {
  type: true,
  manufacturer: true,
  model: true,
  location: { select: { id: true, name: true } },
} satisfies Prisma.StockItemInclude;

/** The stock detail page: the row relations, with the model's photos. */
export const STOCK_ITEM_DETAIL_INCLUDE = {
  ...STOCK_ITEM_ROW_INCLUDE,
  model: { include: MODEL_IMAGES_INCLUDE },
} satisfies Prisma.StockItemInclude;
