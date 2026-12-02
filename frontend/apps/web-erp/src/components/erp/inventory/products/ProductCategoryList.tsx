"use client";

import type { ProductCategoryDto } from "@japra/api-contract";
import { CategoryPresetIcon, getCategoryPreset } from "@japra/ui/product";
import { Pencil, Trash2 } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface ProductCategoryListProps {
  categories: ProductCategoryDto[];
  confirmDeleteId: string | null;
  submitting: boolean;
  onEdit: (category: ProductCategoryDto) => void;
  onRequestDelete: (categoryId: string | null) => void;
  onConfirmDelete: (categoryId: string) => void;
}

export function ProductCategoryList({
  categories,
  confirmDeleteId,
  submitting,
  onEdit,
  onRequestDelete,
  onConfirmDelete,
}: ProductCategoryListProps) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold text-ink">
        Existing Categories ({categories.length})
      </h3>
      {categories.length === 0 ? (
        <ErpStatusBox
          variant="dashed"
          message="No categories created yet. Add one above for Beverages, Food, or Retail."
        />
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {categories.map((cat) => {
            const preset = getCategoryPreset(cat.icon_key);
            const isConfirming = confirmDeleteId === cat.id;
            return (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-3 bg-surface px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundImage: preset.gradient }}
                  >
                    <CategoryPresetIcon iconKey={cat.icon_key} className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{cat.name}</p>
                    <p className="font-mono text-[10.5px] text-muted">
                      Order {cat.sort_order} · {cat.products_count ?? 0} product(s)
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {isConfirming ? (
                    <>
                      <ErpButton
                        variant="danger"
                        size="sm"
                        disabled={submitting}
                        onClick={() => onConfirmDelete(cat.id)}
                        className="px-2.5 py-1 text-[11px]"
                      >
                        Confirm Delete
                      </ErpButton>
                      <ErpButton
                        variant="secondary"
                        size="sm"
                        disabled={submitting}
                        onClick={() => onRequestDelete(null)}
                        className="border-line bg-transparent px-2 py-1 text-[11px] text-muted"
                      >
                        Cancel
                      </ErpButton>
                    </>
                  ) : (
                    <>
                      <ErpButton
                        variant="secondary"
                        size="sm"
                        disabled={submitting}
                        onClick={() => onEdit(cat)}
                        aria-label={`Edit ${cat.name}`}
                        className="gap-1 border-line bg-transparent px-2.5 py-1 text-[11px]"
                      >
                        <Pencil className="size-3" aria-hidden />
                        <span>Edit</span>
                      </ErpButton>
                      <ErpButton
                        variant="secondary"
                        size="sm"
                        disabled={submitting}
                        onClick={() => onRequestDelete(cat.id)}
                        aria-label={`Delete ${cat.name}`}
                        className="gap-1 border-line bg-transparent px-2 py-1 text-[11px] text-muted hover:border-danger-border hover:bg-danger-soft hover:text-danger-ink"
                      >
                        <Trash2 className="size-3" aria-hidden />
                      </ErpButton>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
