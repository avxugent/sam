import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { StockDetailClient } from "@/components/stock/stock-detail-client";
import { locationBreadcrumbsFromRows } from "@/lib/locations/path";
import { Role } from "@/lib/permissions";
import { STOCK_ITEM_DETAIL_INCLUDE } from "@/lib/stock/include";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("stock.detail");
  return { title: t("title") };
}

export default async function StockDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const session = await auth();
  const userRole = session?.user?.role ?? Role.VIEWER;

  const [item, allLocations] = await Promise.all([
    prisma.stockItem.findUnique({ where: { id }, include: STOCK_ITEM_DETAIL_INCLUDE }),
    prisma.location.findMany({ select: { id: true, name: true, parentId: true } }),
  ]);
  if (!item) notFound();

  const breadcrumbs = locationBreadcrumbsFromRows(allLocations);
  const breadcrumbFor = (locationId: string | null) => (locationId ? breadcrumbs.get(locationId) ?? null : null);

  return (
    <StockDetailClient
      item={{ ...item, invoiceDate: item.invoiceDate?.toISOString() ?? null }}
      userRole={userRole}
      storageBreadcrumb={breadcrumbFor(item.locationId)}
      reservedForBreadcrumb={breadcrumbFor(item.reservedForLocationId)}
    />
  );
}
