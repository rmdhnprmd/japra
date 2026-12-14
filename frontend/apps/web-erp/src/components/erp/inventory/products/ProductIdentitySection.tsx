"use client";

import type { ProductCategoryDto } from "@japra/api-contract";
import { FolderPlus } from "lucide-react";
import {
  ERP_SPLIT_INPUT_CLASS,
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import type { ProductFormValues } from "./productFormTypes";

interface ProductIdentitySectionProps {
  idPrefix: string;
  mode: "create" | "edit";
  values: ProductFormValues;
  categories: ProductCategoryDto[];
  disabled?: boolean;
  sectionClassName?: string;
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
  sectionClassName,
  branchSlot,
  imageSlot,
  onQuickCreateCategory,
  onChange,
}: ProductIdentitySectionProps) {
  const isEdit = mode === "edit";

  return (
    <ErpSplitFormSection
      title="Product Identity"
      description="SKU, catalog name, category, barcode, and optional visual photo."
      className={sectionClassName}
    >
      <div className="space-y-5">
        {imageSlot}

        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          {mode === "create" ? branchSlot : null}

          <ErpFormField
            htmlFor={`${idPrefix}-sku`}
            label="SKU"
            required={!isEdit}
            labelAction={
              isEdit ? (
                <span className="text-[11px] font-medium text-muted">Locked</span>
              ) : undefined
            }
          >
            <ErpInput
              id={`${idPrefix}-sku`}
              name="sku"
              autoComplete="off"
              required={!isEdit}
              mono
              noMargin
              disabled={disabled || isEdit}
              maxLength={80}
              placeholder="e.g., SKU-COFFEE-01"
              value={values.sku}
              onChange={(e) => onChange({ sku: e.target.value })}
              className={cn(
                ERP_SPLIT_INPUT_CLASS,
                "uppercase",
                isEdit && "border-line bg-bg/60 text-muted shadow-none",
              )}
            />
          </ErpFormField>

          <ErpFormField htmlFor={`${idPrefix}-name`} label="Product Name" required>
            <ErpInput
              id={`${idPrefix}-name`}
              name="name"
              autoComplete="off"
              required
              noMargin
              disabled={disabled}
              maxLength={200}
              placeholder="e.g., Kopi Susu Gula Aren"
              value={values.name}
              onChange={(e) => onChange({ name: e.target.value })}
              className={ERP_SPLIT_INPUT_CLASS}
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
                  className="gap-1 px-1.5 text-[11px] font-medium text-accent hover:bg-accent/10 hover:text-accent"
                >
                  <FolderPlus className="size-3" aria-hidden />
                  <span>Manage</span>
                </ErpButton>
              ) : undefined
            }
          >
            <ErpSelect
              id={`${idPrefix}-category`}
              name="category_id"
              noMargin
              disabled={disabled}
              value={values.categoryId}
              onChange={(e) => onChange({ categoryId: e.target.value })}
              className={ERP_SPLIT_INPUT_CLASS}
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
              noMargin
              disabled={disabled}
              maxLength={100}
              placeholder="EAN-13 / QR / internal barcode"
              value={values.barcode}
              onChange={(e) => onChange({ barcode: e.target.value })}
              className={ERP_SPLIT_INPUT_CLASS}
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
              noMargin
              disabled={disabled}
              maxLength={160}
              placeholder="Displayed beneath product name on POS cards (e.g., Double espresso with palm sugar)"
              value={values.shortDescription}
              onChange={(e) => onChange({ shortDescription: e.target.value })}
              className={cn(ERP_SPLIT_TEXTAREA_CLASS, "resize-none")}
            />
          </ErpFormField>
        </div>
      </div>
    </ErpSplitFormSection>
  );
}
