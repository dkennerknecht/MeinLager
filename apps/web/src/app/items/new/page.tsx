"use client";

import { useEffect, useState } from "react";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { ItemForm } from "@/components/forms/item-form";
import { PageHeader } from "@/components/ui/page-header";
import { useSession } from "@/components/ui/session-provider";
import { createItem, uploadItemImages } from "@/features/items/api";
import { useMeta } from "@/features/items/hooks";
import { validateItemImageFiles } from "@/features/items/upload-validation";
import { useStorageOverview } from "@/features/storage/hooks";
import { canCreateItems } from "@/lib/roles";

export default function NewItemPage() {
  const router = useRouter();
  const { session } = useSession();
  const { data: meta } = useMeta();
  const { data: storageOverview } = useStorageOverview();
  const canWriteItems = canCreateItems(session);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: async (values: Record<string, unknown> & { images?: File[] }) => {
      const { images = [], ...itemValues } = values;
      const imageValidationError = validateItemImageFiles(images);
      if (imageValidationError) {
        throw new Error(imageValidationError);
      }
      const item = await createItem(itemValues);
      if (images.length) {
        await uploadItemImages(item.id, images);
      }
      return item;
    },
    onSuccess: (item) => {
      router.push(`/items/${item.id}`);
    },
    onError: (error: Error) => {
      setErrorMessage(error.message);
    }
  });

  useEffect(() => {
    if (!canWriteItems) {
      router.replace("/items");
    }
  }, [canWriteItems, router]);

  if (!canWriteItems) {
    return null;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Neuer Artikel" description="Erfasst Kernattribute; weitere Attribute kommen ueber Attribut-Sets." />
      <ItemForm
        categories={meta?.categories}
        errorMessage={errorMessage}
        itemTypes={meta?.item_types}
        units={meta?.units}
        pending={mutation.isPending}
        onSubmit={async (values) => {
          setErrorMessage(null);
          await mutation.mutateAsync(
            {
              ...Object.fromEntries(
                Object.entries(values)
                  .filter(([key]) => key !== "images")
                  .map(([key, value]) => [key, Number.isNaN(value) || value === "" ? undefined : value])
              ),
              images: values.images ?? []
            } as Record<string, unknown> & { images?: File[] }
          );
        }}
        locations={(storageOverview as { locations?: Array<{ id: string; name: string; code?: string | null; shelves?: Array<{ id: string; code: string; label?: string | null; drawers?: Array<{ id: string; code?: string | null; label?: string | null; bins?: Array<{ id: string; code?: string | null }> }> }> }> } | undefined)?.locations ?? []}
      />
    </div>
  );
}
