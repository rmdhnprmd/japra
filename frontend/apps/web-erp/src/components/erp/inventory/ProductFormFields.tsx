"use client";

import type { ProductCategoryDto } from "@japra/api-contract";
import { ProductIdentitySection } from "./ProductIdentitySection";
import { ProductPricingSection } from "./ProductPricingSection";
import type { ProductFormValues } from "./productFormTypes";

interface ProductFormFieldsProps {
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

export function ProductFormFields(props: ProductFormFieldsProps) {
  return (
    <div className="space-y-5">
      <ProductIdentitySection
        idPrefix={props.idPrefix}
        mode={props.mode}
        values={props.values}
        categories={props.categories}
        disabled={props.disabled}
        branchSlot={props.branchSlot}
        imageSlot={props.imageSlot}
        onQuickCreateCategory={props.onQuickCreateCategory}
        onChange={props.onChange}
      />
      <ProductPricingSection
        idPrefix={props.idPrefix}
        mode={props.mode}
        values={props.values}
        disabled={props.disabled}
        branchSlot={props.branchSlot}
        onChange={props.onChange}
      />
    </div>
  );
}
