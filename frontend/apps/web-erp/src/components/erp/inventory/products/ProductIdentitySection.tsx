"use client";

import type { ProductCategoryDto } from "@japra/api-contract";
import { FolderPlus, Package } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ProductFormValues } from "./productFormTypes";

interface ProductIdentitySectionProps {
  idPrefix: string;
  mode: "create" | "edit";
  values: ProductFormValues;
  categories: ProductCategoryDto[];
  disabled?: boolean;
  branchSlot?: React.ReactNode;
  imageSlot?: React.ReactNode;
  onQuickCreateCategory?: () => void;
  onChange: (patch: Partial<ProductFormValues>) => void;
}

export function ProductIdentitySection({
  idPrefix,
  mode,
  values,
  categories,
  disabled = false,
  branchSlot,
  imageSlot,
  onQuickCreateCategory,
  onChange,
}: ProductIdentitySectionProps) {
  return (
    <ErpFormSectionCard
      icon={Package}
      title="Product Identity & Category"
      description="Set SKU, name, category, short description, and optional photo for POS cards."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {mode === "create" ? branchSlot : null}

        <ErpFormField htmlFor={`${idPrefix}-sku`} label="SKU" required>
          <ErpInput
            id={`${idPrefix}-sku`}
            name="sku"
            autoComplete="off"
            required
            mono
            disabled={disabled || mode === "edit"}
            maxLength={80}
            placeholder="e.g., SKU-COFFEE-01"
            value={values.sku}
            onChange={(e) => onChange({ sku: e.target.value })}
            className="uppercase"
          />
        </ErpFormField>

        <ErpFormField htmlFor={`${idPrefix}-name`} label="Product Name" required>
          <ErpInput
            id={`${idPrefix}-name`}
            name="name"
            autoComplete="off"
            required
            disabled={disabled}
            maxLength={200}
            placeholder="e.g., Kopi Susu Gula Aren"
            value={values.name}
            onChange={(e) => onChange({ name: e.target.value })}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-category`}
          label="Category (Optional)"
          labelAction={
            onQuickCreateCategory ? (
              <ErpButton
                variant="ghost"
                size="xs"
                disabled={disabled}
                onClick={onQuickCreateCategory}
                className="gap-1 px-1.5 font-semibold text-accent hover:bg-accent/10 hover:text-accent"
              >
                <FolderPlus className="size-3" aria-hidden />
                <span>+ New Category</span>
              </ErpButton>
            ) : undefined
          }
        >
          <ErpSelect
            id={`${idPrefix}-category`}
            name="category_id"
            disabled={disabled}
            value={values.categoryId}
            onChange={(e) => onChange({ categoryId: e.target.value })}
          >
            <option value="">Uncategorized</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor={`${idPrefix}-barcode`} label="Barcode (Optional)">
          <ErpInput
            id={`${idPrefix}-barcode`}
            name="barcode"
            autoComplete="off"
            mono
            disabled={disabled}
            maxLength={100}
            placeholder="EAN-13 / QR / internal barcode"
            value={values.barcode}
            onChange={(e) => onChange({ barcode: e.target.value })}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-desc`}
          label="Short Description (Optional)"
          className="sm:col-span-2"
          labelAction={
            <span className="font-mono text-[10.5px] text-muted">
              {values.shortDescription.length}/160
            </span>
          }
        >
          <ErpTextarea
            id={`${idPrefix}-desc`}
            name="short_description"
            rows={2}
            disabled={disabled}
            maxLength={160}
            placeholder="Displayed beneath product name on POS cards (e.g., Double espresso with palm sugar)"
            value={values.shortDescription}
            onChange={(e) => onChange({ shortDescription: e.target.value })}
            className="resize-none"
          />
        </ErpFormField>

        {imageSlot ? <div className="sm:col-span-2">{imageSlot}</div> : null}
      </div>
    </ErpFormSectionCard>
  );
}
