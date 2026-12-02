"use client";

import type { ProductDto, StockOpnameDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  fetchInventoryProducts,
  fetchStockOpnames,
  recordOpnameLines,
  startStockOpname,
  submitStockOpname,
} from "@/lib/workspace/workspaceClient";
import { InventorySubNav } from "../InventorySubNav";
import { OpnameWorkspace } from "./OpnameWorkspace";

export function OpnamesWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [opnames, setOpnames] = useState<StockOpnameDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const canMutate = canOperationalMutate(context, "inventory.stock_opname");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [opRes, prodRes] = await Promise.all([
        fetchStockOpnames(branchParam),
        fetchInventoryProducts({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (opRes.ok && opRes.data) setOpnames(opRes.data.data);
      else handleApiError(opRes.data, "Failed to load stock opnames.");
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleStart(notes: string): Promise<boolean> {
    return runMutation(
      () => startStockOpname({ branch_id: branchParam, notes: notes || undefined }),
      {
        errorFallback: "Failed to start stock opname.",
        onSuccess: async () => {
          feedback.setNotice("Stock Opname session started.");
          await reload();
        },
      },
    );
  }

  async function handleRecordLine(
    opnameId: string,
    productId: string,
    countedQty: number,
  ): Promise<boolean> {
    return runMutation(
      () => recordOpnameLines(opnameId, [{ product_id: productId, counted_qty: countedQty }]),
      {
        errorFallback: "Failed to record opname count.",
        onSuccess: async () => {
          feedback.setNotice("Physical count recorded with timestamped snapshot.");
          await reload();
        },
      },
    );
  }

  async function handleSubmit(opnameId: string) {
    await runMutation(() => submitStockOpname(opnameId), {
      errorFallback: "Failed to submit opname.",
      onSuccess: async () => {
        feedback.setNotice("Stock Opname submitted to Approval Inbox.");
        await reload();
      },
    });
  }

  return (
    <ErpListWorkspaceShell
      title="Stock Opname"
      description="Timestamped per-SKU physical count snapshots routed to Approval Inbox before posting GL adjustments."
      subNav={<InventorySubNav />}
      feedback={feedback}
      loading={loading}
      loadingMessage="Loading opname sessions..."
    >
      <OpnameWorkspace
        opnames={opnames}
        products={products}
        canMutate={canMutate}
        submitting={submitting}
        onStart={handleStart}
        onRecordLine={handleRecordLine}
        onSubmit={handleSubmit}
      />
    </ErpListWorkspaceShell>
  );
}
