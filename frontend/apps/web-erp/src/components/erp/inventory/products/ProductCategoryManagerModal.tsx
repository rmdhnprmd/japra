"use client";

import type { ProductCategoryDto } from "@japra/api-contract";
import { Check, Plus, Tags } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpModalFrame";
import { ProductCategoryForm } from "./ProductCategoryForm";
import { ProductCategoryList } from "./ProductCategoryList";
import { useProductCategoryManager } from "./useProductCategoryManager";

const FORM_ID = "product-category-manager-form";

interface ProductCategoryManagerModalProps {
  open: boolean;
  categories: ProductCategoryDto[];
  onClose: () => void;
  onCategoriesChanged: (
    categories: ProductCategoryDto[],
    createdCategory?: ProductCategoryDto,
  ) => void;
}

/**
 * Quiet-luxury split-pane modal for managing product categories across ERP
 * catalog filters and POS register tabs.
 */
export function ProductCategoryManagerModal({
  open,
  categories,
  onClose,
  onCategoriesChanged,
}: ProductCategoryManagerModalProps) {
  const manager = useProductCategoryManager({
    categories,
    onCategoriesChanged,
  });

  const footerLeading = manager.editingCategory ? (
    <span className="inline-flex items-center gap-2">
      <span className="size-1.5 rounded-full bg-accent" aria-hidden />
      <span className="font-medium text-ink">
        Editing &ldquo;{manager.editingCategory.name}&rdquo;
      </span>
      <button
        type="button"
        disabled={manager.submitting}
        onClick={manager.resetForm}
        className="cursor-pointer font-medium text-muted underline underline-offset-4 transition hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        Cancel edit
      </button>
    </span>
  ) : (
    <span>New category · appears in ERP filters and POS tabs</span>
  );

  const footerActions = (
    <>
      <ErpButton
        type="button"
        variant="secondary"
        size="md"
        rounded="xl"
        onClick={onClose}
        disabled={manager.submitting}
        className="bg-surface px-4"
      >
        Close
      </ErpButton>
      <ErpButton
        type="submit"
        form={FORM_ID}
        variant="primary"
        size="md"
        rounded="xl"
        disabled={manager.submitting || !manager.canSubmit}
        className="gap-1.5 px-4"
      >
        {manager.editingId ? (
          <Check className="size-3.5" aria-hidden />
        ) : (
          <Plus className="size-3.5" aria-hidden />
        )}
        <span>
          {manager.submitting
            ? "Saving..."
            : manager.editingId
              ? "Save Changes"
              : "Add Category"}
        </span>
      </ErpButton>
    </>
  );

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={manager.resetAll}
      title={
        <span className="inline-flex items-center gap-2">
          <Tags className="size-4 text-accent" aria-hidden />
          <span>Product Categories</span>
        </span>
      }
      titleId="product-category-manager-title"
      titleBadge={
        <span className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-muted tabular-nums">
          {categories.length}
        </span>
      }
      subtitle="Organize catalog filters and POS register tabs."
      closeDisabled={manager.submitting}
      panelClassName="w-full max-w-4xl"
      errorMessage={manager.error}
      footerLeading={footerLeading}
      footerActions={footerActions}
    >
      <div className="grid min-h-[420px] lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:divide-x lg:divide-line">
        <ProductCategoryList
          categories={manager.filteredCategories}
          totalCount={categories.length}
          editingId={manager.editingId}
          confirmDeleteId={manager.confirmDeleteId}
          searchQuery={manager.searchQuery}
          submitting={manager.submitting}
          onChangeSearch={manager.setSearchQuery}
          onNewCategory={manager.resetForm}
          onEdit={manager.startEdit}
          onRequestDelete={manager.setConfirmDeleteId}
          onConfirmDelete={manager.handleDelete}
        />

        <ProductCategoryForm
          formId={FORM_ID}
          name={manager.name}
          iconKey={manager.iconKey}
          sortOrder={manager.sortOrder}
          parsedOrder={manager.parsedOrder}
          editingId={manager.editingId}
          submitting={manager.submitting}
          onChangeName={manager.setName}
          onChangeIconKey={manager.setIconKey}
          onChangeSortOrder={manager.setSortOrder}
          onSubmit={manager.handleSubmit}
        />
      </div>
    </ErpSheetModal>
  );
}
