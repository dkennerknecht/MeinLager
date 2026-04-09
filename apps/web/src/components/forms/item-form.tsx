"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/ui/i18n-provider";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AnchoredErrorNotice } from "@/components/ui/anchored-error-notice";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { useManufacturerSuggestions } from "@/features/items/hooks";
import { ITEM_IMAGE_MAX_COUNT, ITEM_IMAGE_MAX_FILE_SIZE_MB, validateItemImageFiles } from "@/features/items/upload-validation";

type ItemFormValues = {
  name: string;
  manufacturer?: string;
  description?: string;
  category_id?: string;
  item_type_id?: string;
  unit?: string;
  minimum_stock?: number;
  initial_stock?: number;
  location_id?: string;
  shelf_id?: string;
  drawer_id?: string;
  bin_id?: string;
  images?: File[];
};

type ItemFormProps = {
  categories?: Array<{ id: string; name: string }>;
  itemTypes?: Array<{ id: string; name: string }>;
  units?: Array<{ value: string; canonical_value?: string }>;
  locations?: Array<{
    id: string;
    name: string;
    code?: string | null;
    shelves?: Array<{
      id: string;
      code: string;
      label?: string | null;
      drawers?: Array<{
        id: string;
        code?: string | null;
        label?: string | null;
        bins?: Array<{ id: string; code?: string | null }>;
      }>;
    }>;
  }>;
  defaultValues?: Partial<ItemFormValues>;
  onSubmit?: (values: ItemFormValues) => void | Promise<void>;
  pending?: boolean;
  errorMessage?: string | null;
  submitLabel?: string;
};

const selectClassName = "w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink outline-hidden";

export function ItemForm({
  categories = [],
  itemTypes = [],
  units = [],
  locations = [],
  defaultValues,
  onSubmit,
  pending = false,
  errorMessage,
  submitLabel = "Artikel speichern"
}: ItemFormProps) {
  const { t } = useI18n();
  const unitOptions = units.length ? units : [{ value: "pcs", canonical_value: "pcs" }];
  const [manufacturerQuery, setManufacturerQuery] = useState(defaultValues?.manufacturer ?? "");
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imageErrorMessage, setImageErrorMessage] = useState<string | null>(null);
  const { register, handleSubmit, setValue, watch } = useForm<ItemFormValues>({
    defaultValues: { unit: "pcs", ...defaultValues }
  });
  const selectedLocationId = watch("location_id") ?? "";
  const selectedShelfId = watch("shelf_id") ?? "";
  const selectedDrawerId = watch("drawer_id") ?? "";
  const availableShelves = selectedLocationId ? locations.find((location) => location.id === selectedLocationId)?.shelves ?? [] : [];
  const availableDrawers = selectedShelfId ? availableShelves.find((shelf) => shelf.id === selectedShelfId)?.drawers ?? [] : [];
  const availableBins = selectedDrawerId ? availableDrawers.find((drawer) => drawer.id === selectedDrawerId)?.bins ?? [] : [];
  const manufacturerSuggestions = useManufacturerSuggestions(manufacturerQuery);
  const visibleManufacturerSuggestions = manufacturerQuery.trim().length
    ? (manufacturerSuggestions.data ?? []).filter((suggestion) => suggestion.value.toLowerCase() !== manufacturerQuery.trim().toLowerCase())
    : [];
  const manufacturerRegistration = register("manufacturer");

  return (
    <Card>
      <form className="space-y-4" onSubmit={handleSubmit((values) => onSubmit?.({ ...values, images: imageFiles }))}>
        <Input placeholder={t("itemForm.name")} {...register("name", { required: true })} />
        <div className="relative">
          <Input
            placeholder={t("itemForm.manufacturer")}
            {...manufacturerRegistration}
            onChange={(event) => {
              manufacturerRegistration.onChange(event);
              setManufacturerQuery(event.target.value);
            }}
          />
          {visibleManufacturerSuggestions.length ? (
            <div className="absolute left-0 right-0 top-[calc(100%+0.4rem)] z-20 overflow-hidden rounded-2xl border border-border bg-surface shadow-panel">
              {visibleManufacturerSuggestions.map((suggestion) => (
                <button
                  className="block w-full px-4 py-3 text-left text-sm font-medium text-ink transition hover:bg-surface-strong"
                  key={suggestion.value}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setValue("manufacturer", suggestion.value, { shouldDirty: true, shouldValidate: true });
                    setManufacturerQuery(suggestion.value);
                  }}
                  type="button"
                >
                  {suggestion.value}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <Input placeholder={t("itemForm.description")} {...register("description")} />
        <select aria-label="Kategorie" className={selectClassName} {...register("category_id")}>
          <option value="">{t("itemForm.categorySelect")}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <select aria-label="Typ" className={selectClassName} {...register("item_type_id")}>
          <option value="">{t("itemForm.typeSelect")}</option>
          {itemTypes.map((itemType) => (
            <option key={itemType.id} value={itemType.id}>
              {itemType.name}
            </option>
          ))}
        </select>
        <select aria-label="Einheit" className={selectClassName} {...register("unit", { required: true })}>
          {unitOptions.map((unit) => (
            <option key={unit.canonical_value ?? unit.value} value={unit.canonical_value ?? unit.value}>
              {unit.canonical_value ?? unit.value}
            </option>
          ))}
        </select>
        <Input placeholder={t("itemForm.minimumStock")} type="number" step="0.001" {...register("minimum_stock", { valueAsNumber: true })} />
        <Input placeholder="Startbestand" type="number" step="1" {...register("initial_stock", { valueAsNumber: true })} />
        <div className="grid gap-3 md:grid-cols-2">
          <select
            aria-label="Lagerort"
            className={selectClassName}
            {...register("location_id", {
              onChange: () => {
                setValue("shelf_id", "");
                setValue("drawer_id", "");
                setValue("bin_id", "");
              }
            })}
          >
            <option value="">Kein Lagerort</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.code ? `${location.code} · ${location.name}` : location.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Regal"
            className={selectClassName}
            disabled={!selectedLocationId}
            {...register("shelf_id", {
              onChange: () => {
                setValue("drawer_id", "");
                setValue("bin_id", "");
              }
            })}
          >
            <option value="">Kein Regal</option>
            {availableShelves.map((shelf) => (
              <option key={shelf.id} value={shelf.id}>
                {shelf.label ? `${shelf.code} · ${shelf.label}` : shelf.code}
              </option>
            ))}
          </select>
          <select
            aria-label="Schublade"
            className={selectClassName}
            disabled={!selectedShelfId}
            {...register("drawer_id", {
              onChange: () => {
                setValue("bin_id", "");
              }
            })}
          >
            <option value="">Keine Schublade</option>
            {availableDrawers.map((drawer) => (
              <option key={drawer.id} value={drawer.id}>
                {drawer.code}
              </option>
            ))}
          </select>
          <select aria-label="Fach" className={selectClassName} disabled={!selectedDrawerId || !availableBins.length} {...register("bin_id")}>
            <option value="">Kein Fach</option>
            {availableBins.map((bin) => (
              <option key={bin.id} value={bin.id}>
                Fach {bin.code}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-3">
          <UploadDropzone
            accept="image/jpeg,image/png,image/webp,image/avif"
            footer={`JPG, PNG, WebP oder AVIF, bis ${ITEM_IMAGE_MAX_FILE_SIZE_MB} MB pro Datei, maximal ${ITEM_IMAGE_MAX_COUNT} Bilder`}
            label="Bilder hinzufügen"
            multiple
            onFiles={(files) => {
              const validationError = validateItemImageFiles(files, imageFiles.length);
              if (validationError) {
                setImageErrorMessage(validationError);
                return;
              }
              setImageErrorMessage(null);
              setImageFiles((current) => [...current, ...files]);
            }}
          />
          {imageFiles.length ? (
            <div className="rounded-2xl border border-border bg-surface-strong px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-ink">{imageFiles.length} Bild(er) ausgewählt</p>
                <button
                  className="rounded-xl border border-border px-3 py-1.5 text-xs font-semibold text-ink/72 transition hover:border-danger/45 hover:text-danger"
                  onClick={() => {
                    setImageFiles([]);
                    setImageErrorMessage(null);
                  }}
                  type="button"
                >
                  Auswahl leeren
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {imageFiles.map((file, index) => (
                  <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs text-ink/70" key={`${file.name}-${index}`}>
                    {file.name}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        {imageErrorMessage ? <p className="text-sm text-red-600">{imageErrorMessage}</p> : null}
        <AnchoredErrorNotice message={errorMessage} />
        <Button disabled={pending} type="submit">
          {pending ? "Speichert..." : submitLabel || t("itemForm.submit")}
        </Button>
      </form>
    </Card>
  );
}
