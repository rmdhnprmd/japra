"use client";

import type { ProductCategoryDto, ProductCategoryIconKey } from "@japra/api-contract";
import { Tags, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import {
  createProductCategory,
  deleteProductCategory,
  extractApiErrorMessage,
  updateProductCategory,
} from "@/lib/workspace/workspaceClient";
import { ProductCategoryForm } from "./ProductCategoryForm";
import { ProductCategoryList } from "./ProductCategoryList";

interface ProductCategoryManagerModalProps {
  open: boolean;
  categories: ProductCategoryDto[];
  onClose: () => void;
  onCategoriesChanged: (categories: ProductCategoryDto[], createdCategory?: ProductCategoryDto) => void;
}

function sortCategories(list: ProductCategoryDto[]): ProductCategoryDto[] {
  return [...list].sort(
    (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
  );
}

export function ProductCategoryManagerModal({
  open,
  categories,
  onClose,
  onCategoriesChanged,
}: ProductCategoryManagerModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [iconKey, setIconKey] = useState<ProductCategoryIconKey>("general");
  const [sortOrder, setSortOrder] = useState("0");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setEditingId(null);
    setName("");
    setIconKey("general");
    setSortOrder("0");
    setError(null);
  }

  function startEdit(cat: ProductCategoryDto) {
    setEditingId(cat.id);
    setName(cat.name);
    setIconKey(cat.icon_key);
    setSortOrder(String(cat.sort_order));
    setConfirmDeleteId(null);
    setError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const parsedOrder = Math.max(0, Number(sortOrder) || 0);
    if (editingId) {
      const res = await updateProductCategory(editingId, {
        name: name.trim(),
        icon_key: iconKey,
        sort_order: parsedOrder,
      });
      setSubmitting(false);
      if (!res.ok || !res.data?.data) {
        setError(extractApiErrorMessage(res.data, "Failed to update category."));
        return;
      }
      onCategoriesChanged(
        sortCategories(categories.map((c) => (c.id === editingId ? res.data!.data : c))),
      );
      resetForm();
      return;
    }

    const res = await createProductCategory({
      name: name.trim(),
      icon_key: iconKey,
      sort_order: parsedOrder,
    });
    setSubmitting(false);
    if (!res.ok || !res.data?.data) {
      setError(extractApiErrorMessage(res.data, "Failed to create category."));
      return;
    }
    const created = res.data.data;
    onCategoriesChanged(sortCategories([...categories, created]), created);
    resetForm();
  }

  async function handleDelete(categoryId: string) {
    setError(null);
    setSubmitting(true);
    const res = await deleteProductCategory(categoryId);
    setSubmitting(false);
    if (!res.ok) {
      setError(extractApiErrorMessage(res.data, "Failed to delete category."));
      return;
    }
    setConfirmDeleteId(null);
    if (editingId === categoryId) resetForm();
    onCategoriesChanged(categories.filter((c) => c.id !== categoryId));
  }

  return (
    <ErpModal
      open={open}
      onClose={onClose}
      panelClassName="w-full max-w-2xl"
      ariaLabel="Manage Product Categories"
    >
      <div className="max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <Tags className="size-4 text-accent" aria-hidden />
            <div>
              <h2 className="font-display text-base font-semibold text-ink">
                Manage Product Categories
              </h2>
              <p className="text-[11px] text-muted">
                Categories organize both ERP catalog filters and POS register tabs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close category manager"
            className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {error ? (
            <div className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-ink">
              {error}
            </div>
          ) : null}

          <ProductCategoryForm
            name={name}
            iconKey={iconKey}
            sortOrder={sortOrder}
            editingId={editingId}
            submitting={submitting}
            onChangeName={setName}
            onChangeIconKey={setIconKey}
            onChangeSortOrder={setSortOrder}
            onCancelEdit={resetForm}
            onSubmit={handleSubmit}
          />

          <ProductCategoryList
            categories={categories}
            confirmDeleteId={confirmDeleteId}
            submitting={submitting}
            onEdit={startEdit}
            onRequestDelete={setConfirmDeleteId}
            onConfirmDelete={handleDelete}
          />
        </div>
      </div>
    </ErpModal>
  );
}
