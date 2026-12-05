"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Boxes, Camera, Check, ChevronLeft, ChevronRight, ClipboardCheck, Package, PackagePlus, ShieldCheck, Warehouse, X, ZoomIn, ZoomOut } from "lucide-react";
import { useParams } from "next/navigation";

import { buildAttributeValueState, CustomFieldsPanel } from "@/components/items/custom-fields-panel";
import { ItemHistory } from "@/components/items/item-history";
import { useSession } from "@/components/ui/session-provider";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { Card } from "@/components/ui/card";
import { InfoList, InfoListItem } from "@/components/ui/info-list";
import { NotFoundPanel } from "@/components/ui/not-found-panel";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import {
  createMovement,
  createReservation,
  countItemFromImage,
  applyItemAiCountRun,
  reorderItemImages,
  updateItem,
  updateItemAttributes,
  uploadItemImages
} from "@/features/items/api";
import { useItem, useItemHistory, useMeta } from "@/features/items/hooks";
import type { ItemDetail } from "@/features/items/types";
import type { AiCountRun } from "@/features/ai/types";
import { ITEM_IMAGE_MAX_COUNT, ITEM_IMAGE_MAX_FILE_SIZE_MB, validateItemImageFiles } from "@/features/items/upload-validation";
import { cancelReservation, fetchReservationTargetSuggestions, releaseReservation } from "@/features/reservations/api";
import { useStorageOverview } from "@/features/storage/hooks";
import { getApiUrl } from "@/lib/env";
import { getNamedIcon } from "@/lib/icon-registry";
import { isNotFoundError } from "@/lib/api";
import { hasRequiredRole } from "@/lib/roles";

const inputClassName = "w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden";

type ItemEditState = {
  name: string;
  manufacturer: string;
  description: string;
  unit: string;
  minimum_stock: string;
  category_id: string;
  item_type_id: string;
  location_id: string;
  shelf_id: string;
  drawer_id: string;
  bin_id: string;
};

type ReservationDraft = {
  quantity: string;
  target_label: string;
};

type MovementDraft = {
  quantity: string;
  movement_type: string;
  reason: string;
};

type OverviewAttribute = NonNullable<ItemDetail["attribute_values"]>[number];

function createItemEditState(data: {
  name: string;
  manufacturer?: string | null;
  description?: string | null;
  unit: string;
  minimum_stock?: number | null;
  category_id?: string | null;
  item_type_id?: string | null;
  storage?: ItemDetail["storage"] | null;
}): ItemEditState {
  return {
    name: data.name,
    manufacturer: data.manufacturer ?? "",
    description: data.description ?? "",
    unit: data.unit,
    minimum_stock: data.minimum_stock !== null && data.minimum_stock !== undefined ? String(data.minimum_stock) : "",
    category_id: data.category_id ?? "",
    item_type_id: data.item_type_id ?? "",
    location_id: data.storage?.location?.id ?? "",
    shelf_id: data.storage?.shelf?.id ?? "",
    drawer_id: data.storage?.drawer?.id ?? "",
    bin_id: data.storage?.bin?.id ?? ""
  };
}

function formatAttributeValue(attribute: OverviewAttribute) {
  if (attribute.value_json?.length) {
    return attribute.value_json.join(", ");
  }
  if (attribute.value_text) {
    return attribute.value_text;
  }
  if (attribute.value_number !== null && attribute.value_number !== undefined) {
    return String(attribute.value_number);
  }
  if (attribute.value_boolean !== null && attribute.value_boolean !== undefined) {
    return attribute.value_boolean ? "Ja" : "Nein";
  }
  if (attribute.value_date) {
    return attribute.value_date;
  }
  return null;
}

export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const { data, isLoading, error } = useItem(params.id);
  const { data: historyEntries = [], isLoading: isHistoryLoading } = useItemHistory(params.id);
  const { data: meta } = useMeta();
  const { data: storageOverview } = useStorageOverview();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isEditingItem, setIsEditingItem] = useState(false);
  const [itemForm, setItemForm] = useState<ItemEditState | null>(null);
  const [attributeForm, setAttributeForm] = useState<Record<string, string>>({});
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [imageOrder, setImageOrder] = useState<string[]>([]);
  const [draggedImageId, setDraggedImageId] = useState<string | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [lightboxZoom, setLightboxZoom] = useState(1);
  const [reservationDraft, setReservationDraft] = useState<ReservationDraft>({ quantity: "1", target_label: "" });
  const [movementDraft, setMovementDraft] = useState<MovementDraft>({ quantity: "1", movement_type: "IN", reason: "MANUAL" });
  const [showReservationSuggestions, setShowReservationSuggestions] = useState(false);
  const [aiFastSuggestion, setAiFastSuggestion] = useState<AiCountRun | null>(null);
  const [aiFinalSuggestion, setAiFinalSuggestion] = useState<AiCountRun | null>(null);
  const [aiFastError, setAiFastError] = useState<string | null>(null);
  const [aiFinalError, setAiFinalError] = useState<string | null>(null);
  const [aiApplyError, setAiApplyError] = useState<string | null>(null);
  const canEditItem = hasRequiredRole(session, "EDITOR");

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["item", params.id] });
    await queryClient.invalidateQueries({ queryKey: ["item-history", params.id] });
    await queryClient.invalidateQueries({ queryKey: ["items"] });
  };

  useEffect(() => {
    if (data) {
      setItemForm(createItemEditState(data));
      setAttributeForm(buildAttributeValueState(data.attribute_values ?? []));
    }
  }, [data]);

  useEffect(() => {
    const imageCount = data?.images?.length ?? 0;
    if (!imageCount) {
      setActiveImageIndex(0);
      setImageOrder([]);
      return;
    }
    const sortedIds = [...(data?.images ?? [])]
      .sort((left, right) => (left.position ?? 0) - (right.position ?? 0))
      .map((image) => image.id);
    setImageOrder(sortedIds);
    setActiveImageIndex((current) => (current >= imageCount ? 0 : current));
  }, [data?.images]);

  const movementMutation = useMutation({
    mutationFn: (payload: { quantity: number; movement_type: string; reason: string }) => createMovement(params.id, payload),
    onSuccess: async () => {
      setStatusMessage("Bestandsbewegung gespeichert.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const reservationMutation = useMutation({
    mutationFn: (payload: { quantity: number; target_label: string }) => createReservation(params.id, payload),
    onSuccess: async () => {
      setStatusMessage("Reservierung gespeichert.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const reservationStatusMutation = useMutation({
    mutationFn: ({ reservationId, action }: { reservationId: string; action: "release" | "cancel" }) =>
      action === "release" ? releaseReservation(reservationId) : cancelReservation(reservationId),
    onSuccess: async (_, variables) => {
      setStatusMessage(variables.action === "release" ? "Reservierung freigegeben." : "Reservierung storniert.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const itemMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const next = (await updateItem(params.id, payload)) as ItemDetail;
      const attributePayload = (data?.attribute_values ?? []).map((attribute) => {
        const rawValue = attributeForm[attribute.attribute_id] ?? "";
        return {
          attribute_id: attribute.attribute_id,
          value_text: ["TEXT", "SELECT"].includes(attribute.data_type) ? rawValue || null : null,
          value_number: attribute.data_type === "NUMBER" && rawValue !== "" ? Number(rawValue) : null,
          value_boolean: attribute.data_type === "BOOLEAN" && rawValue !== "" ? rawValue === "true" : null,
          value_date: attribute.data_type === "DATE" ? rawValue || null : null,
          value_json:
            attribute.data_type === "MULTISELECT"
              ? rawValue
                  .split(",")
                  .map((entry) => entry.trim())
                  .filter(Boolean)
              : null
        };
      });
      if (attributePayload.length) {
        await updateItemAttributes(params.id, attributePayload);
      }
      return next;
    },
    onSuccess: async (next) => {
      setItemForm(createItemEditState(next as ItemDetail));
      setAttributeForm(buildAttributeValueState((next as ItemDetail).attribute_values ?? data?.attribute_values ?? []));
      setIsEditingItem(false);
      setStatusMessage("Artikel gespeichert.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const imageMutation = useMutation({
    mutationFn: (files: File[]) => uploadItemImages(params.id, files),
    onSuccess: async (_, files) => {
      setStatusMessage(files.length > 1 ? "Bilder hochgeladen." : "Bild hochgeladen.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => setErrorMessage(error.message)
  });

  const imageOrderMutation = useMutation({
    mutationFn: (nextOrder: string[]) => reorderItemImages(params.id, nextOrder),
    onSuccess: async () => {
      setStatusMessage("Bildreihenfolge gespeichert.");
      setErrorMessage(null);
      await invalidate();
    },
    onError: (error: Error) => {
      setErrorMessage(error.message);
      const fallbackOrder = [...(data?.images ?? [])]
        .sort((left, right) => (left.position ?? 0) - (right.position ?? 0))
        .map((image) => image.id);
      setImageOrder(fallbackOrder);
    }
  });

  const itemAiFastMutation = useMutation({
    mutationFn: (file: File) => countItemFromImage(params.id, file, { provider: "opencv" }),
    onSuccess: (result) => {
      setAiFastSuggestion(result as AiCountRun);
      setAiFastError(null);
    },
    onError: (error: Error) => setAiFastError(error.message),
  });

  const itemAiFinalMutation = useMutation({
    mutationFn: (file: File) => countItemFromImage(params.id, file, { provider: "count_ml" }),
    onSuccess: (result) => {
      setAiFinalSuggestion(result as AiCountRun);
      setAiFinalError(null);
      setStatusMessage("Finaler KI-Zählvorschlag erstellt.");
    },
    onError: (error: Error) => setAiFinalError(error.message),
  });

  const applyAiCountMutation = useMutation({
    mutationFn: (runId: string) => applyItemAiCountRun(params.id, runId),
    onSuccess: async (result) => {
      setAiApplyError(null);
      setStatusMessage(result.message || "KI-Zählvorschlag übernommen.");
      await invalidate();
    },
    onError: (error: Error) => setAiApplyError(error.message),
  });

  const reservationTargetQuery = reservationDraft.target_label.trim();
  const { data: reservationTargetSuggestions = [] } = useQuery({
    queryKey: ["reservation-target-suggestions", reservationTargetQuery],
    queryFn: () => fetchReservationTargetSuggestions(reservationTargetQuery),
    enabled: reservationTargetQuery.length > 0,
    staleTime: 30_000,
  });

  if (isLoading) {
    return <p>Lade Artikel...</p>;
  }

  if (isNotFoundError(error)) {
    return <NotFoundPanel kind="item" missingId={params.id} />;
  }

  if (error && !data) {
    return <p className="text-sm text-danger">{error.message}</p>;
  }

  if (!data) {
    return <NotFoundPanel kind="item" missingId={params.id} />;
  }

  const category = meta?.categories.find((entry) => entry.id === data.category_id);
  const itemType = meta?.item_types.find((entry) => entry.id === data.item_type_id);
  const unitOptions = (meta?.units?.length ? meta.units : [{ value: data.unit, canonical_value: data.unit }]).map((entry) => ({
    value: entry.canonical_value ?? entry.value,
    label: entry.canonical_value ?? entry.value
  }));
  const CategoryIcon = getNamedIcon(category?.icon_name, "Boxes");
  const TypeIcon = getNamedIcon(itemType?.icon_name, "Package");
  const storagePath =
    [data.storage?.location?.code || data.storage?.location?.name, data.storage?.shelf?.code, data.storage?.drawer?.code, data.storage?.bin?.code]
      .filter(Boolean)
      .join(" / ") || "Kein fester Platz";
  const lowStock = data.minimum_stock !== null && data.minimum_stock !== undefined && data.current_stock <= data.minimum_stock;
  const overviewAttributes = (data.attribute_values ?? []).map((attribute) => ({
    ...attribute,
    displayValue: formatAttributeValue(attribute)
  }));
  const activeReservations = (data.reservations ?? []).filter((reservation) => reservation.status === "ACTIVE");
  const orderedImages = (imageOrder.length ? imageOrder.map((id) => (data.images ?? []).find((image) => image.id === id)).filter(Boolean) : [...(data.images ?? [])].sort((left, right) => (left.position ?? 0) - (right.position ?? 0))) as NonNullable<ItemDetail["images"]>;
  const activeImage = orderedImages[activeImageIndex] ?? orderedImages[0];
  const imageUrls =
    orderedImages.map((image) => ({
      id: image.id,
      url: getApiUrl(`/uploads/${image.relative_path}`),
      alt: image.original_name || data.name
    }));
  const primaryImage = activeImage;
  const primaryImageUrl = primaryImage ? getApiUrl(`/uploads/${primaryImage.relative_path}`) : null;

  const handleItemFieldChange = (field: keyof ItemEditState, value: string) => {
    setItemForm((current) => (current ? { ...current, [field]: value } : current));
  };

  const handleCancelEdit = () => {
    setItemForm(createItemEditState(data));
    setAttributeForm(buildAttributeValueState(data.attribute_values ?? []));
    setIsEditingItem(false);
    setErrorMessage(null);
  };

  const handleSaveItem = () => {
    if (!itemForm) {
      return;
    }
    itemMutation.mutate({
      name: itemForm.name,
      manufacturer: itemForm.manufacturer || null,
      description: itemForm.description || null,
      unit: itemForm.unit,
      minimum_stock: itemForm.minimum_stock !== "" ? Number(itemForm.minimum_stock) : null,
      category_id: itemForm.category_id || null,
      item_type_id: itemForm.item_type_id || null,
      location_id: itemForm.location_id || null,
      shelf_id: itemForm.shelf_id || null,
      drawer_id: itemForm.drawer_id || null,
      bin_id: itemForm.bin_id || null
    });
  };

  const storageLocations =
    ((storageOverview as {
      locations?: Array<{
        id: string;
        name: string;
        code?: string | null;
        shelves: Array<{
          id: string;
          code: string;
          drawers?: Array<{
            id: string;
            code?: string | null;
            label?: string | null;
            bins?: Array<{ id: string; code?: string | null }>;
          }>;
        }>;
      }>;
    } | undefined)
      ?.locations ?? []);
  const availableShelves = itemForm?.location_id
    ? storageLocations.find((location) => location.id === itemForm.location_id)?.shelves ?? []
    : [];
  const availableDrawers = itemForm?.shelf_id
    ? availableShelves.find((shelf) => shelf.id === itemForm.shelf_id)?.drawers ?? []
    : [];
  const availableBins = itemForm?.drawer_id
    ? availableDrawers.find((drawer) => drawer.id === itemForm.drawer_id)?.bins ?? []
    : [];

  const handlePrevImage = () => {
    if (!imageUrls.length) {
      return;
    }
    setActiveImageIndex((current) => (current - 1 + imageUrls.length) % imageUrls.length);
    setLightboxZoom(1);
  };

  const handleNextImage = () => {
    if (!imageUrls.length) {
      return;
    }
    setActiveImageIndex((current) => (current + 1) % imageUrls.length);
    setLightboxZoom(1);
  };

  const handleImageReorder = (draggedId: string, targetId: string) => {
    if (draggedId === targetId) {
      return;
    }
    const nextOrder = [...imageOrder];
    const draggedIndex = nextOrder.indexOf(draggedId);
    const targetIndex = nextOrder.indexOf(targetId);
    if (draggedIndex === -1 || targetIndex === -1) {
      return;
    }
    nextOrder.splice(draggedIndex, 1);
    nextOrder.splice(targetIndex, 0, draggedId);
    setImageOrder(nextOrder);
    setDraggedImageId(null);
    const activeImageId = orderedImages[activeImageIndex]?.id;
    if (activeImageId) {
      const nextActiveIndex = nextOrder.indexOf(activeImageId);
      setActiveImageIndex(nextActiveIndex === -1 ? 0 : nextActiveIndex);
    }
    imageOrderMutation.mutate(nextOrder);
  };

  const handleReservationSubmit = () => {
    const quantity = Number(reservationDraft.quantity);
    if (!quantity || !reservationDraft.target_label.trim()) {
      return;
    }
    reservationMutation.mutate(
      { quantity, target_label: reservationDraft.target_label.trim() },
      {
        onSuccess: async () => {
          setReservationDraft({ quantity: "1", target_label: "" });
          setShowReservationSuggestions(false);
          setStatusMessage("Reservierung gespeichert.");
          setErrorMessage(null);
          await invalidate();
        }
      }
    );
  };

  const handleMovementSubmit = () => {
    const quantity = Number(movementDraft.quantity);
    if (!quantity || !movementDraft.reason.trim()) {
      return;
    }
    movementMutation.mutate(
      {
        quantity,
        movement_type: movementDraft.movement_type,
        reason: movementDraft.reason.trim()
      },
      {
        onSuccess: async () => {
          setMovementDraft((current) => ({ ...current, quantity: "1", reason: "MANUAL" }));
          setStatusMessage("Bestandsbewegung gespeichert.");
          setErrorMessage(null);
          await invalidate();
        }
      }
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.name}
        subtitle={undefined}
        description={data.description || "Keine Beschreibung hinterlegt."}
        meta={[
          category?.name || "Ohne Kategorie",
          storagePath,
          itemType?.name || "Ohne Typ",
          data.manufacturer || "Ohne Hersteller",
          lowStock ? "Low Stock" : "Bestand stabil"
        ]}
        action={
          <div className="flex flex-wrap gap-3">
            {isEditingItem ? (
              <>
                <button className="rounded-full border border-border bg-surface-strong px-4 py-2 text-sm" onClick={handleCancelEdit} type="button">
                  Abbrechen
                </button>
                <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-[color:var(--app-accent-contrast)] disabled:opacity-50" disabled={itemMutation.isPending || !itemForm?.name.trim()} onClick={handleSaveItem} type="button">
                  Speichern
                </button>
              </>
            ) : (
              <button className="rounded-full border border-border bg-surface-strong px-4 py-2 text-sm" onClick={() => setIsEditingItem(true)} type="button">
                Artikel bearbeiten
              </button>
            )}
            <Link className="rounded-full border border-border bg-surface-strong px-4 py-2 text-sm" href="/items">
              Zur Liste
            </Link>
          </div>
        }
      />
      {statusMessage ? <p className="rounded-2xl border border-success/35 bg-success-soft px-4 py-3 text-sm text-success">{statusMessage}</p> : null}
      {data.missing_required_attributes?.length ? (
        <div className="flex items-start gap-3 rounded-3xl border border-warning/35 bg-warning-soft px-4 py-4 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Pflichtattribute fehlen</p>
            <p className="mt-1">Diese Felder sind für bestehende Artikel noch offen: {data.missing_required_attributes.join(", ")}</p>
          </div>
        </div>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <Card className="h-full space-y-5">
          <div className="overflow-hidden rounded-[28px] border border-border/75 bg-surface-strong/80">
            {primaryImageUrl ? (
              <button className="relative aspect-[4/3] w-full cursor-zoom-in" onClick={() => setIsLightboxOpen(true)} type="button">
                <Image
                  alt={primaryImage?.original_name ?? data.name}
                  className="object-cover"
                  fill
                  sizes="(min-width: 1280px) 36vw, 100vw"
                  src={primaryImageUrl}
                  unoptimized
                />
              </button>
            ) : (
              <div className="flex aspect-[4/3] items-center justify-center bg-surface-strong/70">
                <div className="relative h-40 w-40">
                  <div className="absolute inset-0 rounded-[32px] border border-dashed border-border/80 bg-surface/60" />
                  <div className="absolute left-6 top-8 h-10 w-10 rounded-2xl bg-accent-soft/80" />
                  <div className="absolute right-8 top-10 h-5 w-5 rounded-full bg-accent/65" />
                  <div className="absolute bottom-8 left-8 right-8 h-14 rounded-[24px] bg-surface-strong/90" />
                  <div className="absolute bottom-10 left-10 h-10 w-16 rounded-[18px] bg-accent-soft/70" />
                  <Camera className="absolute bottom-12 right-10 h-7 w-7 text-accent-strong/85" />
                </div>
              </div>
            )}
          </div>
          {imageUrls.length ? (
            <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
              {imageUrls.map((image, index) => (
                <button
                  className={`relative aspect-square overflow-hidden rounded-2xl border bg-surface-strong/80 ${index === activeImageIndex ? "border-accent shadow-panel" : "border-border/70"} ${isEditingItem ? "cursor-grab active:cursor-grabbing" : ""} ${draggedImageId === image.id ? "opacity-70" : ""}`}
                  draggable={isEditingItem}
                  key={image.id}
                  onDragOver={(event) => {
                    if (isEditingItem) {
                      event.preventDefault();
                    }
                  }}
                  onDragStart={() => {
                    if (isEditingItem) {
                      setDraggedImageId(image.id);
                    }
                  }}
                  onDrop={(event) => {
                    if (!isEditingItem || !draggedImageId) {
                      return;
                    }
                    event.preventDefault();
                    handleImageReorder(draggedImageId, image.id);
                  }}
                  onClick={() => {
                    setActiveImageIndex(index);
                    setLightboxZoom(1);
                  }}
                  onDragEnd={() => setDraggedImageId(null)}
                  type="button"
                >
                  <Image alt={image.alt} className="object-cover" fill sizes="96px" src={image.url} unoptimized />
                </button>
              ))}
            </div>
          ) : null}
          {isEditingItem ? (
            <UploadDropzone
              accept="image/jpeg,image/png,image/webp,image/avif"
              footer={`JPG, PNG, WebP oder AVIF, bis ${ITEM_IMAGE_MAX_FILE_SIZE_MB} MB pro Datei, maximal ${ITEM_IMAGE_MAX_COUNT} Bilder`}
              label="Artikelbilder hochladen"
              multiple
              onFiles={(files) => {
                const validationError = validateItemImageFiles(files, data.images?.length ?? 0);
                if (validationError) {
                  setErrorMessage(validationError);
                  return;
                }
                setErrorMessage(null);
                imageMutation.mutate(files);
              }}
            />
          ) : null}
        </Card>
        <SectionCard
          className="h-full"
          contentClassName="space-y-5"
          icon={Package}
          title="Überblick"
        >
          {isEditingItem && itemForm ? (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <label className="space-y-2 md:col-span-2">
                  <span className="text-sm font-medium text-ink">Name</span>
                  <input className={inputClassName} onChange={(event) => handleItemFieldChange("name", event.target.value)} value={itemForm.name} />
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-medium text-ink">Hersteller</span>
                  <input className={inputClassName} onChange={(event) => handleItemFieldChange("manufacturer", event.target.value)} value={itemForm.manufacturer} />
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-medium text-ink">Kategorie</span>
                  <select className={inputClassName} onChange={(event) => handleItemFieldChange("category_id", event.target.value)} value={itemForm.category_id}>
                    <option value="">Nicht gesetzt</option>
                    {(meta?.categories ?? []).map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-medium text-ink">Typ</span>
                  <select className={inputClassName} onChange={(event) => handleItemFieldChange("item_type_id", event.target.value)} value={itemForm.item_type_id}>
                    <option value="">Nicht gesetzt</option>
                    {(meta?.item_types ?? []).map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-2 md:col-span-2">
                  <span className="text-sm font-medium text-ink">Beschreibung</span>
                  <textarea
                    className="min-h-24 w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden"
                    onChange={(event) => handleItemFieldChange("description", event.target.value)}
                    value={itemForm.description}
                  />
                </label>
              </div>
              <CustomFieldsPanel
                attributes={data.attribute_values ?? []}
                description={null}
                embedded
                title={null}
                values={attributeForm}
                onValueChange={(attributeId, value) =>
                  setAttributeForm((current) => ({
                    ...current,
                    [attributeId]: value
                  }))
                }
              />
              <div className="grid gap-3 md:grid-cols-2">
                <label className="space-y-2">
                  <span className="text-sm font-medium text-ink">Einheit</span>
                  <select className={inputClassName} onChange={(event) => handleItemFieldChange("unit", event.target.value)} value={itemForm.unit}>
                    {unitOptions.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-medium text-ink">Mindestbestand</span>
                  <input
                    className={inputClassName}
                    min="0"
                    onChange={(event) => handleItemFieldChange("minimum_stock", event.target.value)}
                    type="number"
                    value={itemForm.minimum_stock}
                  />
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border/75 bg-surface-strong/70 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.16em] text-ink/45">Artikelname</p>
                <p className="mt-1 text-xl font-semibold text-ink">{data.name}</p>
              </div>
              <InfoList>
                <InfoListItem
                  label="Kategorie"
                  value={
                    <span className="inline-flex items-center gap-2">
                      <CategoryIcon className="h-4 w-4 text-accent-strong" />
                      {category?.name || "Nicht gesetzt"}
                    </span>
                  }
                />
                <InfoListItem
                  label="Typ"
                  value={
                    <span className="inline-flex items-center gap-2">
                      <TypeIcon className="h-4 w-4 text-accent-strong" />
                      {itemType?.name || "Nicht gesetzt"}
                    </span>
                  }
                />
                <InfoListItem label="Hersteller" value={data.manufacturer || "Nicht gesetzt"} />
                {overviewAttributes.map((attribute) => (
                  <InfoListItem
                    key={attribute.attribute_id}
                    label={attribute.label}
                    value={
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{attribute.displayValue || "Noch kein Wert gesetzt"}</span>
                        <span className="text-xs uppercase tracking-[0.14em] text-ink/45">{attribute.key}</span>
                        {attribute.is_missing_required ? <StatusPill tone="warning">Fehlt</StatusPill> : null}
                      </div>
                    }
                  />
                ))}
                <InfoListItem label="Einheit" value={data.unit} />
                <InfoListItem label="Mindestbestand" value={data.minimum_stock ?? "-"} />
              </InfoList>
            </div>
          )}
        </SectionCard>
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <SectionCard className="h-full" contentClassName="space-y-5" icon={ClipboardCheck} title="Bestandslage">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <StatusPill tone={lowStock ? "warning" : "success"}>{lowStock ? "Low Stock" : "In stock"}</StatusPill>
            <p className="text-sm text-ink/68">Einheit: {data.unit}</p>
          </div>
          <div className="grid gap-3 min-[600px]:grid-cols-3">
            <div className="rounded-[24px] border border-border/75 bg-surface-strong/70 px-5 py-4">
              <div className="mb-3 flex items-start justify-between gap-3">
                <p className="text-xs uppercase tracking-[0.18em] text-ink/50">Bestand</p>
                <Warehouse className="h-4 w-4 text-accent-strong" />
              </div>
              <p className="text-4xl font-semibold tracking-tight text-ink">
                {data.current_stock} <span className="text-2xl text-ink/75">{data.unit}</span>
              </p>
            </div>
            <div className="rounded-[24px] border border-warning/30 bg-warning-soft px-5 py-4">
              <div className="mb-3 flex items-start justify-between gap-3">
                <p className="text-xs uppercase tracking-[0.18em] text-warning/80">Reserviert</p>
                <ShieldCheck className="h-4 w-4 text-warning" />
              </div>
              <p className="text-4xl font-semibold tracking-tight text-warning">
                {data.reserved_stock} <span className="text-2xl text-warning/80">{data.unit}</span>
              </p>
            </div>
            <div className="rounded-[24px] border border-success/30 bg-success-soft px-5 py-4">
              <div className="mb-3 flex items-start justify-between gap-3">
                <p className="text-xs uppercase tracking-[0.18em] text-success/80">Verfügbar</p>
                <PackagePlus className="h-4 w-4 text-success" />
              </div>
              <p className="text-4xl font-semibold tracking-tight text-success">
                {data.available_stock} <span className="text-2xl text-success/80">{data.unit}</span>
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-border/70 bg-surface-strong/55 px-4 py-3 text-sm text-ink/78">
            Mindestbestand: <span className="font-medium text-ink">{data.minimum_stock ?? "-"}</span>
          </div>
          <div className="border-t border-border/70 pt-4">
            <p className="text-sm font-semibold text-ink">Aktive Reservierungen</p>
            <div className="mt-3 space-y-2">
              {activeReservations.length ? (
                activeReservations.map((reservation) => (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-surface-strong/55 px-4 py-3 text-sm" key={reservation.id}>
                    <div>
                      <p className="font-medium text-ink">{reservation.target_label}</p>
                      <p className="text-ink/65">{reservation.note || reservation.target_type || "Ohne Zusatzinfo"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill tone="accent">{reservation.status}</StatusPill>
                      <span className="font-medium text-ink">
                        {reservation.quantity} {data.unit}
                      </span>
                      <button
                        aria-label="Reservierung freigeben"
                        className="rounded-full border border-border p-2 text-ink transition hover:bg-surface"
                        onClick={() => reservationStatusMutation.mutate({ reservationId: reservation.id, action: "release" })}
                        title="Freigeben"
                        type="button"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        aria-label="Reservierung stornieren"
                        className="rounded-full border border-border p-2 text-ink transition hover:bg-surface"
                        onClick={() => reservationStatusMutation.mutate({ reservationId: reservation.id, action: "cancel" })}
                        title="Stornieren"
                        type="button"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-ink/68">Keine aktiven Reservierungen vorhanden.</p>
              )}
            </div>
          </div>
          <div className="border-t border-border/70 pt-4">
            <p className="mb-3 text-sm font-semibold text-ink">Reservierung</p>
            <div className="grid gap-3 md:grid-cols-[120px_1fr_auto]">
              <input
                className={inputClassName}
                inputMode="numeric"
                min="1"
                onChange={(event) => setReservationDraft((current) => ({ ...current, quantity: event.target.value }))}
                step="1"
                type="number"
                value={reservationDraft.quantity}
              />
              <div className="relative">
                <input
                  className={inputClassName}
                  onBlur={() => {
                    window.setTimeout(() => setShowReservationSuggestions(false), 120);
                  }}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setReservationDraft((current) => ({ ...current, target_label: nextValue }));
                    setShowReservationSuggestions(true);
                  }}
                  onFocus={() => {
                    if (reservationDraft.target_label.trim()) {
                      setShowReservationSuggestions(true);
                    }
                  }}
                  placeholder="Projekt / Person"
                  value={reservationDraft.target_label}
                />
                {showReservationSuggestions && reservationTargetQuery && reservationTargetSuggestions.length ? (
                  <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-20 overflow-hidden rounded-2xl border border-border bg-surface shadow-panel">
                    {reservationTargetSuggestions.map((entry) => (
                      <button
                        className="block w-full border-b border-border/70 px-4 py-3 text-left text-sm text-ink transition hover:bg-surface-strong last:border-b-0"
                        key={entry.value}
                        onClick={() => {
                          setReservationDraft((current) => ({ ...current, target_label: entry.value }));
                          setShowReservationSuggestions(false);
                        }}
                        type="button"
                      >
                        {entry.value}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <button
                className="rounded-2xl bg-accent px-4 py-3 text-sm font-medium text-[color:var(--app-accent-contrast)] disabled:opacity-50"
                disabled={reservationMutation.isPending || !reservationDraft.target_label.trim() || !Number(reservationDraft.quantity)}
                onClick={handleReservationSubmit}
                type="button"
              >
                Reservieren
              </button>
            </div>
          </div>
          <div className="border-t border-border/70 pt-4">
            <p className="mb-3 text-sm font-semibold text-ink">Bestandsbuchung</p>
            <div className="grid gap-3 md:grid-cols-[120px_180px_1fr_auto]">
              <input
                className={inputClassName}
                inputMode="numeric"
                min="1"
                onChange={(event) => setMovementDraft((current) => ({ ...current, quantity: event.target.value }))}
                step="1"
                type="number"
                value={movementDraft.quantity}
              />
              <select
                className={inputClassName}
                onChange={(event) => setMovementDraft((current) => ({ ...current, movement_type: event.target.value }))}
                value={movementDraft.movement_type}
              >
                <option value="IN">Eingang</option>
                <option value="OUT">Entnahme</option>
                <option value="CORRECTION">Korrektur</option>
              </select>
              <input
                className={inputClassName}
                onChange={(event) => setMovementDraft((current) => ({ ...current, reason: event.target.value }))}
                placeholder="Grund"
                value={movementDraft.reason}
              />
              <button
                className="rounded-2xl bg-accent px-4 py-3 text-sm font-medium text-[color:var(--app-accent-contrast)] disabled:opacity-50"
                disabled={movementMutation.isPending || !movementDraft.reason.trim() || !Number(movementDraft.quantity)}
                onClick={handleMovementSubmit}
                type="button"
              >
                Buchen
              </button>
            </div>
          </div>
        </SectionCard>
        <SectionCard description="Fest zugewiesener Lagerpfad oder bewusst mobiler Artikel ohne fixen Platz." icon={Boxes} title="Lagerplatz">
          {isEditingItem && itemForm ? (
            <div className="grid gap-3 md:grid-cols-2">
              <label className="space-y-2">
                <span className="text-sm font-medium text-ink">Lagerort</span>
                <select
                  className={inputClassName}
                  onChange={(event) =>
                    setItemForm((current) =>
                      current
                        ? {
                            ...current,
                            location_id: event.target.value,
                            shelf_id: "",
                            drawer_id: "",
                            bin_id: "",
                          }
                        : current
                    )
                  }
                  value={itemForm.location_id}
                >
                  <option value="">Kein fester Platz</option>
                  {storageLocations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.code || location.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-medium text-ink">Regal</span>
                <select
                  className={inputClassName}
                  onChange={(event) =>
                    setItemForm((current) =>
                      current
                        ? {
                            ...current,
                            shelf_id: event.target.value,
                            drawer_id: "",
                            bin_id: "",
                          }
                        : current
                    )
                  }
                  value={itemForm.shelf_id}
                >
                  <option value="">Nicht gesetzt</option>
                  {availableShelves.map((shelf) => (
                    <option key={shelf.id} value={shelf.id}>
                      {shelf.code}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-medium text-ink">Schublade</span>
                <select
                  className={inputClassName}
                  onChange={(event) =>
                    setItemForm((current) =>
                      current
                        ? {
                            ...current,
                            drawer_id: event.target.value,
                            bin_id: "",
                          }
                        : current
                    )
                  }
                  value={itemForm.drawer_id}
                >
                  <option value="">Nicht gesetzt</option>
                  {availableDrawers.map((drawer) => (
                    <option key={drawer.id} value={drawer.id}>
                      {drawer.code || drawer.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-medium text-ink">Fach</span>
                <select
                  className={inputClassName}
                  disabled={!itemForm.drawer_id || !availableBins.length}
                  onChange={(event) =>
                    setItemForm((current) =>
                      current
                        ? {
                            ...current,
                            bin_id: event.target.value,
                          }
                        : current
                    )
                  }
                  value={itemForm.bin_id}
                >
                  <option value="">Nicht gesetzt</option>
                  {availableBins.map((bin) => (
                    <option key={bin.id} value={bin.id}>
                      Fach {bin.code || bin.id}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <InfoList>
              <InfoListItem label="Lagerort" value={data.storage?.location?.code || data.storage?.location?.name || "Nicht gesetzt"} />
              <InfoListItem label="Regal" value={data.storage?.shelf?.code || "Nicht gesetzt"} />
              <InfoListItem label="Schublade" value={data.storage?.drawer?.code || "Nicht gesetzt"} />
              <InfoListItem label="Fach" value={data.storage?.bin?.code || "Nicht gesetzt"} />
            </InfoList>
          )}
        </SectionCard>
      </div>
      {canEditItem ? (
        <SectionCard
          contentClassName="space-y-4"
          description="Foto hochladen. Schnellwert kommt aus OpenCV, Finalwert aus Count-ML."
          icon={Camera}
          title="KI-Zählvorschlag per Foto"
        >
          <UploadDropzone
            accept="image/*"
            footer="Kamera oder Galerie, maximal 10 MB."
            label="Foto für KI-Zählung auswählen"
            onFile={(file) => {
              setAiFastSuggestion(null);
              setAiFinalSuggestion(null);
              setAiFastError(null);
              setAiFinalError(null);
              setAiApplyError(null);
              itemAiFastMutation.mutate(file);
              itemAiFinalMutation.mutate(file);
            }}
          />
          {itemAiFastMutation.isPending ? <p className="text-sm text-ink/70">Schnellwert wird berechnet...</p> : null}
          {aiFastSuggestion ? (
            <div className="rounded-2xl border border-border/70 bg-surface-strong/55 px-4 py-4">
              <p className="text-sm text-ink/70">Fast (OpenCV)</p>
              <p className="mt-1 text-base font-semibold text-ink">Erkannte Anzahl: {aiFastSuggestion.result_count ?? "-"}</p>
              <p className="mt-1 text-sm text-ink/70">Confidence: {aiFastSuggestion.confidence ?? "-"}</p>
            </div>
          ) : null}
          {aiFastError ? <p className="rounded-2xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">{aiFastError}</p> : null}
          {itemAiFinalMutation.isPending ? <p className="text-sm text-ink/70">Finalwert wird berechnet...</p> : null}
          {aiFinalSuggestion ? (
            <div className="rounded-2xl border border-border/70 bg-surface-strong/55 px-4 py-4">
              <p className="text-sm text-ink/70">Final (Count-ML)</p>
              <p className="mt-1 text-base font-semibold text-ink">Erkannte Anzahl: {aiFinalSuggestion.result_count ?? "-"}</p>
              <p className="mt-1 text-sm text-ink/70">Confidence: {aiFinalSuggestion.confidence ?? "-"}</p>
              <p className="mt-1 text-sm text-ink/70">Model: {aiFinalSuggestion.model_version ?? "-"}</p>
              <p className="mt-1 text-sm text-ink/70">Trained: {aiFinalSuggestion.trained_at ?? "-"}</p>
              <button
                className="mt-4 rounded-2xl bg-accent px-4 py-3 text-sm font-medium text-[color:var(--app-accent-contrast)] disabled:opacity-50"
                disabled={
                  applyAiCountMutation.isPending ||
                  itemAiFinalMutation.isPending ||
                  aiFinalSuggestion.status !== "COMPLETED" ||
                  aiFinalSuggestion.result_count === null ||
                  aiFinalSuggestion.result_count === undefined
                }
                onClick={() => {
                  if (aiFinalSuggestion.id) {
                    applyAiCountMutation.mutate(aiFinalSuggestion.id);
                  }
                }}
                type="button"
              >
                Übernehmen
              </button>
            </div>
          ) : null}
          {aiFinalError ? <p className="rounded-2xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">{aiFinalError}</p> : null}
          {aiApplyError ? <p className="rounded-2xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">{aiApplyError}</p> : null}
        </SectionCard>
      ) : null}
      <ItemHistory entries={historyEntries} isLoading={isHistoryLoading} />
      {isLightboxOpen && primaryImageUrl ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/82 p-4 backdrop-blur-sm" onClick={() => setIsLightboxOpen(false)} role="dialog">
          <div className="flex min-h-[calc(100vh-2rem)] items-center justify-center">
          <div
            className="relative my-6 flex w-full max-w-6xl flex-col rounded-[28px] border border-border bg-surface p-4 shadow-panel"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  className="rounded-full border border-border bg-surface-strong p-2 text-ink"
                  onClick={handlePrevImage}
                  type="button"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  className="rounded-full border border-border bg-surface-strong p-2 text-ink"
                  onClick={handleNextImage}
                  type="button"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="rounded-full border border-border bg-surface-strong p-2 text-ink disabled:opacity-40"
                  disabled={lightboxZoom <= 1}
                  onClick={() => setLightboxZoom((current) => Math.max(1, current - 0.25))}
                  type="button"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  className="rounded-full border border-border bg-surface-strong p-2 text-ink disabled:opacity-40"
                  disabled={lightboxZoom >= 3}
                  onClick={() => setLightboxZoom((current) => Math.min(3, current + 0.25))}
                  type="button"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  className="rounded-full border border-border bg-surface-strong p-2 text-ink"
                  onClick={() => setIsLightboxOpen(false)}
                  type="button"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="relative overflow-hidden rounded-[24px] border border-border/70 bg-surface-strong/70">
              <div className="relative max-h-[72vh] w-full overflow-auto">
                <div className="relative min-h-[58vh] w-full" style={{ transform: `scale(${lightboxZoom})`, transformOrigin: "center center" }}>
                  <Image
                    alt={primaryImage?.original_name ?? data.name}
                    className="object-contain"
                    fill
                    sizes="90vw"
                    src={primaryImageUrl}
                    unoptimized
                  />
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      ) : null}
      <AnchoredErrorNotice message={errorMessage} />
    </div>
  );
}
