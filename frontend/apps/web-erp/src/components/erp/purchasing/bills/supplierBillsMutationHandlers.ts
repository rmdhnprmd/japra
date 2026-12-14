import type { SupplierBillDto } from "@japra/api-contract";
import type { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import {
  cancelSupplierBill,
  submitSupplierBill,
  updateSupplierBill,
  type UpdateSupplierBillPayload,
} from "@/lib/workspace/workspaceClient";

export interface SupplierBillWorkspaceMutationDeps {
  runMutation: ReturnType<typeof useErpMutation>["runMutation"];
  reload: () => Promise<void>;
  closeEdit: () => void;
  closeCancel: () => void;
  closeSubmit: () => void;
  getSubmitTarget: () => SupplierBillDto | null;
}

/**
 * Builds Supplier Bills list workspace mutation handlers separated from query/filter state.
 */
export function createSupplierBillWorkspaceMutations({
  runMutation,
  reload,
  closeEdit,
  closeCancel,
  closeSubmit,
  getSubmitTarget,
}: SupplierBillWorkspaceMutationDeps) {
  async function handleUpdate(
    billId: string,
    payload: UpdateSupplierBillPayload,
  ): Promise<boolean> {
    return runMutation(() => updateSupplierBill(billId, payload), {
      errorFallback: "Failed to update draft Supplier Bill.",
      successNotice: "Draft Supplier Bill updated.",
      onSuccess: async () => {
        closeEdit();
        await reload();
      },
    });
  }

  async function handleCancel(billId: string): Promise<boolean> {
    return runMutation(() => cancelSupplierBill(billId), {
      errorFallback: "Failed to cancel draft Supplier Bill.",
      successNotice: "Draft Supplier Bill cancelled.",
      onSuccess: async () => {
        closeCancel();
        await reload();
      },
    });
  }

  async function handleConfirmSubmit() {
    const bill = getSubmitTarget();
    if (!bill) return;
    await runMutation(() => submitSupplierBill(bill.id), {
      errorFallback: "Failed to submit bill for verification.",
      successNotice: "Supplier Bill handed off to Finance for 3-Way Match Verification.",
      onSuccess: async () => {
        closeSubmit();
        await reload();
      },
    });
  }

  return {
    handleUpdate,
    handleCancel,
    handleConfirmSubmit,
  };
}
