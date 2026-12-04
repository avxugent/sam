"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AttachmentLightbox } from "@/components/attachments/attachment-lightbox";
import type { ModelImageSummary } from "@/lib/models/images";

/** A model's photos, read-only: the main one large, the rest as thumbnails; click opens a full-size preview. */
export function ModelPhotos({
  modelId,
  modelName,
  images,
}: {
  modelId: string;
  modelName: string;
  images: ModelImageSummary[];
}) {
  const t = useTranslations("modelPhotos");
  const [openId, setOpenId] = useState<string | null>(null);
  if (images.length === 0) return null;

  const src = (id: string) => `/api/models/${modelId}/images/${id}`;
  const [main, ...rest] = images;

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={() => setOpenId(main.id)} className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src(main.id)} alt={t("alt", { name: modelName })} className="h-40 w-40 rounded-[8px] border border-border object-cover" />
      </button>
      {rest.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("morePhotos")}>
          {rest.map((image) => (
            <button key={image.id} type="button" onClick={() => setOpenId(image.id)} className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src(image.id)} alt={t("alt", { name: modelName })} className="h-12 w-12 rounded-[6px] border border-border object-cover" />
            </button>
          ))}
        </div>
      )}
      <AttachmentLightbox
        images={images.map((i) => ({ id: i.id, originalName: i.originalName, displayName: null, description: null }))}
        openId={openId}
        onOpenIdChange={setOpenId}
        src={src}
      />
    </div>
  );
}
