"use client";

import { useState } from "react";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { ItemForm } from "@/components/forms/item-form";
import { PageHeader } from "@/components/ui/page-header";
import { createItem } from "@/features/items/api";
import { useMeta } from "@/features/items/hooks";

export default function NewItemPage() {
  const router = useRouter();
  const { data: meta } = useMeta();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: createItem,
    onSuccess: (item) => {
      router.push(`/items/${item.id}`);
    },
    onError: (error: Error) => {
      setErrorMessage(error.message);
    }
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Neuer Artikel" description="Erfasst Kernattribute; weitere Attribute kommen ueber Attribut-Sets." />
      <ItemForm
        categories={meta?.categories}
        errorMessage={errorMessage}
        itemTypes={meta?.item_types}
        pending={mutation.isPending}
        onSubmit={async (values) => {
          setErrorMessage(null);
          await mutation.mutateAsync(values);
        }}
      />
    </div>
  );
}
