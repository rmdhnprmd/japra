"use client";

import { Pencil, RotateCcw } from "lucide-react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpLockedCodeBadge } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { InventorySubNav } from "../InventorySubNav";
import { ProductArchiveModal } from "./ProductArchiveModal";
import { ProductDetailBranchStockSection } from "./ProductDetailBranchStockSection";
import { ProductDetailMovementsSection } from "./ProductDetailMovementsSection";
import { ProductDetailOverviewSection } from "./ProductDetailOverviewSection";
import { ProductDetailSidebar } from "./ProductDetailSidebar";
import { ProductEditDrawer } from "./ProductEditDrawer";
import { useProductDetail } from "./useProductDetail";

export function ProductDetailWorkspace({ productId }: { productId: string }) {
  const vm = useProductDetail(productId);
  const { product, feedback } = vm;
  const isArchived = Boolean(product?.deleted_at);

  return (
    <>
      <ErpSplitDetailShell
        backHref="/inventory/products"
        backLabel="Back to Products"
        icon="inventory"
        subNav={<InventorySubNav />}
        title={product ? product.name : "Product Details"}
        statusBadge={
          product ? (
            isArchived ? (
              <div className="flex items-center gap-2">
                <ErpLockedCodeBadge code={product.sku} />
                <ErpStatusBadge tone="neutral" className="px-2 font-normal text-muted">
                  Archived
                </ErpStatusBadge>
              </div>
            ) : (
              <ErpLockedCodeBadge code={product.sku} />
            )
          ) : undefined
        }
        subtitle={
          product
            ? (product.category_name ?? "Uncategorized Product")
            : undefined
        }
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested product could not be found or is outside your current branch scope."
        notice={feedback.notice}
        onDismissNotice={feedback.clearFeedback}
        errorMessage={feedback.errorMessage}
        onDismissError={feedback.clearFeedback}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          product && vm.canMutate ? (
            isArchived ? (
              <ErpButton
                type="button"
                variant="primary"
                size="sm"
                rounded="lg"
                className="gap-1.5"
                disabled={vm.restoring}
                onClick={() => void vm.handleRestoreProduct()}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                <span>{vm.restoring ? "Restoring..." : "Restore Product"}</span>
              </ErpButton>
            ) : (
              <ErpButton
                type="button"
                variant="primary"
                size="sm"
                rounded="lg"
                className="gap-1.5"
                onClick={() => vm.editTarget.openWith(product)}
              >
                <Pencil className="size-3.5" aria-hidden />
                <span>Edit Product</span>
              </ErpButton>
            )
          ) : null
        }
        mainCanvas={
          product ? (
            <ErpSplitFormCanvas>
              <ProductDetailOverviewSection product={product} />
              <ProductDetailBranchStockSection product={product} />
              <ProductDetailMovementsSection
                movements={vm.movements}
                loading={vm.movementsLoading}
                pagination={vm.movementsPagination}
                onPageChange={vm.setMovementsPage}
                onPerPageChange={vm.setMovementsPerPage}
              />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          product ? (
            <ProductDetailSidebar
              product={product}
              canMutate={vm.canMutate}
              onEdit={() => vm.editTarget.openWith(product)}
              onArchive={() => {
                vm.clearArchiveError();
                vm.archiveTarget.openWith(product);
              }}
              onRestore={() => void vm.handleRestoreProduct()}
              restoring={vm.restoring}
            />
          ) : null
        }
      />

      <ProductEditDrawer
        open={vm.editTarget.open}
        product={vm.editTarget.target}
        categories={vm.categories}
        onClose={vm.editTarget.close}
        onExited={vm.editTarget.clear}
        onSaved={vm.handleProductSaved}
      />

      <ProductArchiveModal
        open={vm.archiveTarget.open}
        product={vm.archiveTarget.target}
        submitting={vm.archiving}
        errorMessage={vm.archiveError}
        onClose={vm.archiveTarget.close}
        onExited={() => {
          vm.archiveTarget.clear();
          vm.clearArchiveError();
        }}
        onConfirm={async (id) => {
          const ok = await vm.handleArchiveProduct(id);
          if (ok) vm.archiveTarget.close();
          return ok;
        }}
      />
    </>
  );
}
