"use client";

import type { ProductCategoryDto, ProductCategoryIconKey } from "@japra/api-contract";
import { notify } from "@japra/ui/toast";
import { useMemo, useState, type FormEvent } from "react";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import {
  createProductCategory,
  deleteProductCategory,
  updateProductCategory,
} from "@/lib/workspace/workspaceClient";

function sortCategories(list: ProductCategoryDto[]): ProductCategoryDto[] {
  return [...list].sort(
    (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
  );
}

interface UseProductCategoryManagerOptions {
  categories: ProductCategoryDto[];
  onCategoriesChanged: (
    categories: ProductCategoryDto[],
    createdCategory?: ProductCategoryDto,
  ) => void;
}

/**
 * Manages CRUD state, filtering, dirty tracking, and mutations for the
 * Product Category Manager modal.
 */
export function useProductCategoryManager({
  categories,
  onCategoriesChanged,
}: UseProductCategoryManagerOptions) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [iconKey, setIconKey] = useState<ProductCategoryIconKey>("general");
  const [sortOrder, setSortOrder] = useState("0");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const {
    submitting,
    errorMessage: error,
    setErrorMessage: setError,
    runMutation,
  } = useErpMutation(undefined, { errorTarget: "local" });

  const editingCategory = useMemo(
    () => (editingId ? categories.find((c) => c.id === editingId) ?? null : null),
    [categories, editingId],
  );

  const filteredCategories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(query));
  }, [categories, searchQuery]);

  const parsedOrder = Math.max(0, Math.min(9999, Number(sortOrder) || 0));

  const isDirty = editingCategory
    ? name.trim() !== editingCategory.name ||
      iconKey !== editingCategory.icon_key ||
      parsedOrder !== editingCategory.sort_order
    : name.trim().length > 0;

  const canSubmit = Boolean(name.trim()) && (!editingCategory || isDirty);

  function resetForm() {
    setEditingId(null);
    setName("");
    setIconKey("general");
    setSortOrder("0");
    setError(null);
  }

  function resetAll() {
    resetForm();
    setConfirmDeleteId(null);
    setSearchQuery("");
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
    if (!canSubmit || submitting) return;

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
          notify.success(`Category "${created.name}" created.`);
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

  return {
    editingId,
    editingCategory,
    name,
    iconKey,
    sortOrder,
    parsedOrder,
    confirmDeleteId,
    searchQuery,
    filteredCategories,
    isDirty,
    canSubmit,
    submitting,
    error,
    setName,
    setIconKey,
    setSortOrder,
    setConfirmDeleteId,
    setSearchQuery,
    resetForm,
    resetAll,
    startEdit,
    handleSubmit,
    handleDelete,
  };
}
