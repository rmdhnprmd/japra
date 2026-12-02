"use client";

import type { ProductCategoryDto, ProductCategoryIconKey } from "@japra/api-contract";
import { Tags } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErpModalError, ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import {
  createProductCategory,
  deleteProductCategory,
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
  const {
    submitting,
    errorMessage: error,
    setErrorMessage: setError,
    runMutation,
  } = useErpMutation(undefined, { errorTarget: "local" });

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
    const parsedOrder = Math.max(0, Number(sortOrder) || 0);
    if (editingId) {
      await runMutation(
        () =>
          updateProductCategory(editingId, {
            name: name.trim(),
            icon_key: iconKey,
            sort_order: parsedOrder,
          }),
        {
          errorFallback: "Failed to update category.",
          onSuccess: (res) => {
            if (!res.data?.data) return;
            const updated = res.data.data;
            onCategoriesChanged(
              sortCategories(categories.map((c) => (c.id === editingId ? updated : c))),
            );
            resetForm();
          },
        },
      );
      return;
    }

    await runMutation(
      () =>
        createProductCategory({
          name: name.trim(),
          icon_key: iconKey,
          sort_order: parsedOrder,
        }),
      {
        errorFallback: "Failed to create category.",
        onSuccess: (res) => {
          if (!res.data?.data) return;
          const created = res.data.data;
          onCategoriesChanged(sortCategories([...categories, created]), created);
          resetForm();
        },
      },
    );
  }

  async function handleDelete(categoryId: string) {
    await runMutation(() => deleteProductCategory(categoryId), {
      errorFallback: "Failed to delete category.",
      onSuccess: () => {
        setConfirmDeleteId(null);
        if (editingId === categoryId) resetForm();
        onCategoriesChanged(categories.filter((c) => c.id !== categoryId));
      },
    });
  }

  return (
    <ErpModal
      open={open}
      onClose={onClose}
      panelClassName="w-full max-w-2xl"
      ariaLabel="Manage Product Categories"
    >
      <ErpModalFrame
        title={
          <span className="flex items-center gap-2">
            <Tags className="size-4 text-accent" aria-hidden />
            <span>Manage Product Categories</span>
          </span>
        }
        subtitle="Categories organize both ERP catalog filters and POS register tabs."
        onClose={onClose}
        closeDisabled={submitting}
        closeIconOnly
        closeLabel="Close category manager"
        align="center"
      >
        <div className="mt-4 space-y-4">
          <ErpModalError message={error} />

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
      </ErpModalFrame>
    </ErpModal>
  );
}
