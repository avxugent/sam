"use client";

import { createElement, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRightFromLine, History, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/use-toast";
import { useApiErrorToast } from "@/components/ui/use-api-error-toast";
import { ModelPhotos } from "@/components/inventory/model-photos";
import { AssetHistoryTimeline } from "@/components/assets/asset-history-timeline";
import { StockItemFormDialog } from "@/components/stock/stock-item-form-dialog";
import { DeployStockDialog } from "@/components/stock/deploy-stock-dialog";
import { stockInitialData } from "@/components/stock/stock-initial-data";
import type { StockItem } from "@/components/stock/stock-item-table";
import type { ModelImageSummary } from "@/lib/models/images";
import { getAssetTypeIcon } from "@/lib/assets/type-icon";
import { parseStockMetadata } from "@/lib/stock-metadata";
import { formatDate } from "@/lib/dates";
import { canEdit, type Role } from "@/lib/permissions";
import { apiFetch } from "@/lib/api-client";

export type StockDetailItem = Omit<StockItem, "model"> & {
  model: { id: string; name: string; sku: string | null; images: ModelImageSummary[] } | null;
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground mb-1">{label}</dt>
      <dd className="text-[13px] text-foreground">{children}</dd>
    </div>
  );
}

export function StockDetailClient({
  item,
  userRole,
  storageBreadcrumb,
  reservedForBreadcrumb,
}: {
  item: StockDetailItem;
  userRole: Role;
  storageBreadcrumb: string | null;
  reservedForBreadcrumb: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const showApiError = useApiErrorToast();
  const t = useTranslations("stock");
  const tDetail = useTranslations("stock.detail");
  const tField = useTranslations("field");
  const tCommon = useTranslations("common");
  const tHistory = useTranslations("history");
  const [deployOpen, setDeployOpen] = useState(false);

  const editable = canEdit(userRole);
  const meta = parseStockMetadata(item.metadata);
  const macs = (meta.macAddresses ?? []).map((m) => m.address).filter(Boolean);
  const customFields = meta.customFields ?? [];
  const modelName = item.model?.name ?? "";
  const dash = <span className="text-subtle">—</span>;

  async function handleDelete() {
    const res = await apiFetch(`/api/stock/${item.id}`, { method: "DELETE" });
    if (!res.ok) {
      showApiError(res.error);
      return;
    }
    toast({ title: t("stockItemDeleted") });
    router.push("/stock");
  }

  return (
    <div className="space-y-6">
      <Link href="/stock" className="text-[12.5px] text-muted-foreground hover:text-foreground inline-block">
        {t("title")}
      </Link>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[9px] bg-primary-tint flex items-center justify-center flex-shrink-0">
            {createElement(getAssetTypeIcon(item.type.name), { className: "h-4 w-4 text-primary" })}
          </div>
          <div>
            <h1 className="text-[22px] font-bold text-foreground tracking-[-0.01em]">{modelName}</h1>
            {item.model?.sku && (
              <p className="font-mono text-[12px] text-muted-foreground mt-1">{item.model.sku}</p>
            )}
          </div>
        </div>

        {editable && (
          <div className="flex gap-2 flex-wrap justify-end">
            <StockItemFormDialog
              mode="edit"
              itemId={item.id}
              initialData={stockInitialData(item, storageBreadcrumb)}
              onSuccess={() => router.refresh()}
            >
              <Button variant="outline" size="sm" className="h-[34px] rounded-[7px] border-border text-[13px] gap-1.5">
                <Pencil className="h-3.5 w-3.5" />
                {tCommon("edit")}
              </Button>
            </StockItemFormDialog>
            <Button
              variant="outline"
              size="sm"
              className="h-[34px] rounded-[7px] border-border text-[13px] gap-1.5"
              onClick={() => setDeployOpen(true)}
            >
              <ArrowRightFromLine className="h-3.5 w-3.5" />
              {t("deploy")}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="h-[34px] rounded-[7px] border-border text-[13px] gap-1.5 text-destructive">
                  <Trash2 className="h-3.5 w-3.5" />
                  {tCommon("delete")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("deleteConfirmTitle")}</AlertDialogTitle>
                  <AlertDialogDescription>{t("deleteConfirmDescription", { model: modelName })}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90 text-white">
                    {tCommon("delete")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>

      {item.model && <ModelPhotos modelId={item.model.id} modelName={item.model.name} images={item.model.images} />}

      <div className="bg-card border border-border rounded-[10px] p-[18px]">
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field label={tField("type")}>{item.type.name}</Field>
          <Field label={tField("manufacturer")}>{item.manufacturer?.name ?? dash}</Field>
          <Field label={tField("model")}>{modelName || dash}</Field>
          <Field label={tField("sku")}>
            {item.model?.sku ? <span className="font-mono text-[12px]">{item.model.sku}</span> : dash}
          </Field>
          <Field label={tField("serialNumber")}>
            {item.serialNumber ? <span className="font-mono text-[12px]">{item.serialNumber}</span> : dash}
          </Field>
          <Field label={tField("quantity")}>{item.quantity}</Field>
          <Field label={tDetail("storage")}>{storageBreadcrumb ?? <span className="text-subtle">{t("unassigned")}</span>}</Field>
          <Field label={tDetail("reservedFor")}>{reservedForBreadcrumb ?? dash}</Field>
          <Field label={tField("invoiceNumber")}>{item.invoiceNumber ?? dash}</Field>
          <Field label={tField("invoiceDate")}>{item.invoiceDate ? formatDate(item.invoiceDate) : dash}</Field>
          <Field label={tField("notes")}>{item.notes ?? dash}</Field>
        </dl>
      </div>

      {(meta.hostname || macs.length > 0 || meta.firmwareVersion || meta.warrantyMonths !== undefined || customFields.length > 0) && (
        <div className="bg-card border border-border rounded-[10px] p-[18px] space-y-3">
          <h3 className="text-[13px] font-semibold text-foreground">{tDetail("preserved")}</h3>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {meta.hostname && <Field label={tField("hostname")}>{meta.hostname}</Field>}
            {macs.length > 0 && (
              <Field label={tField("macAddresses")}>
                {macs.map((mac) => (
                  <div key={mac} className="font-mono text-[12px]">{mac}</div>
                ))}
              </Field>
            )}
            {meta.firmwareVersion && <Field label={tField("firmwareVersion")}>{meta.firmwareVersion}</Field>}
            {meta.warrantyMonths !== undefined && <Field label={tField("warrantyMonths")}>{meta.warrantyMonths}</Field>}
            {customFields.map((f) => (
              <Field key={f.key} label={f.key}>{f.value}</Field>
            ))}
          </dl>
        </div>
      )}

      <div className="bg-card border border-border rounded-[10px] overflow-hidden">
        <div className="flex items-center gap-2 px-[18px] py-[14px] border-b border-border">
          <span className="text-muted-foreground"><History className="h-3.5 w-3.5" /></span>
          <h3 className="text-[13px] font-semibold text-foreground">{tHistory("title")}</h3>
        </div>
        <div className="p-[18px]">
          <AssetHistoryTimeline historyUrl={`/api/stock/${item.id}/history`} />
        </div>
      </div>

      {editable && deployOpen && (
        <DeployStockDialog
          open={deployOpen}
          onOpenChange={setDeployOpen}
          itemId={item.id}
          itemModel={modelName}
          itemSerial={item.serialNumber}
          availableQuantity={item.quantity}
        />
      )}
    </div>
  );
}
