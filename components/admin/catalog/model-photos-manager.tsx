"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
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
} from "@/components/ui/alert-dialog";
import { apiFetch, jsonBody } from "@/lib/api-client";
import { useApiErrorToast } from "@/components/ui/use-api-error-toast";
import type { ModelImageSummary } from "@/lib/models/images";

/** Lists, uploads, reorders (first = main) and removes the photos of one saved model. */
export function ModelPhotosManager({ modelId }: { modelId: string }) {
  const t = useTranslations("models");
  const tCommon = useTranslations("common");
  const showApiError = useApiErrorToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<ModelImageSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<ModelImageSummary | null>(null);
  const base = `/api/models/${modelId}/images`;

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<ModelImageSummary[]>(base, { signal: controller.signal }).then((res) => {
      if (controller.signal.aborted) return;
      if (res.ok) setImages(res.data);
      else showApiError(res.error);
    });
    return () => controller.abort();
    // showApiError is recreated per render; the list reloads only for another model.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  async function handleUpload(file: File) {
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    const res = await apiFetch<ModelImageSummary>(base, { method: "POST", body: form });
    setBusy(false);
    if (!res.ok) {
      showApiError(res.error);
      return;
    }
    setImages((prev) => [...prev, res.data]);
  }

  async function makeMain(id: string) {
    setBusy(true);
    const imageIds = [id, ...images.filter((i) => i.id !== id).map((i) => i.id)];
    const res = await apiFetch<ModelImageSummary[]>(`${base}/order`, jsonBody("PUT", { imageIds }));
    setBusy(false);
    if (!res.ok) {
      showApiError(res.error);
      return;
    }
    setImages(res.data);
  }

  async function handleRemove(id: string) {
    setBusy(true);
    const res = await apiFetch(`${base}/${id}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) {
      showApiError(res.error);
      return;
    }
    setImages((prev) => prev.filter((i) => i.id !== id));
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{t("photosHelp")}</p>
      <div className="flex flex-wrap gap-2">
        {images.map((image, index) => (
          <div key={image.id} className="w-24 space-y-1">
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`${base}/${image.id}`}
                alt={image.originalName}
                className="h-24 w-24 rounded-md border object-cover"
              />
              {index === 0 && (
                <span className="absolute left-1 top-1 rounded bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">
                  {t("mainPhoto")}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between">
              {index === 0 ? <span /> : (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  disabled={busy}
                  aria-label={t("makeMain")}
                  title={t("makeMain")}
                  onClick={() => makeMain(image.id)}
                >
                  <Star className="h-3.5 w-3.5" />
                </Button>
              )}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-destructive hover:text-destructive"
                disabled={busy}
                aria-label={t("removePhoto")}
                title={t("removePhoto")}
                onClick={() => setRemoving(image)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={t("addPhoto")}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) handleUpload(file);
        }}
      />
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}>
        {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-1 h-4 w-4" />}
        {t("addPhoto")}
      </Button>

      <AlertDialog open={!!removing} onOpenChange={(open) => { if (!open) setRemoving(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("removePhoto")}</AlertDialogTitle>
            <AlertDialogDescription>{t("removePhotoConfirm")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => removing && handleRemove(removing.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {tCommon("remove")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
