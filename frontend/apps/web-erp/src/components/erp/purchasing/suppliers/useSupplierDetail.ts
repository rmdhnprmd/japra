"use client";

import type {
  SupplierCreditLedgerDto,
  SupplierDetailDto,
} from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  canOperationalMutate,
  resolveBranchParam,
} from "@/components/erp/shared/utils/erpPermissions";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  applySupplierCreditToBill,
  deleteSupplier,
  fetchSupplierCreditLedger,
  fetchSupplierDetail,
  restoreSupplier,
  updateSupplier,
  type UpdateSupplierPayload,
} from "@/lib/workspace/workspaceClient";

export function useSupplierDetail(supplierId: string) {
  const router = useRouter();
  const { selectedScope } = useWorkspaceContext();
  const branchParam = resolveBranchParam(selectedScope);

  const detail = useErpDocumentDetail<SupplierDetailDto>({
    documentId: supplierId,
    fetcher: fetchSupplierDetail,
    errorFallback: "Failed to load supplier details.",
  });

  const editTarget = useOverlayTarget<SupplierDetailDto>();
  const deleteTarget = useOverlayTarget<SupplierDetailDto>();
  const [creditLedger, setCreditLedger] =
    useState<SupplierCreditLedgerDto | null>(null);
  const [applyCreditOpen, setApplyCreditOpen] = useState(false);

  const canMutate = canOperationalMutate(detail.context, "purchasing.create_po");
  const canApplyCredit =
    canOperationalMutate(detail.context, "purchasing.pay_bill") ||
    canOperationalMutate(detail.context, "finance.pay_disbursement") ||
    canOperationalMutate(detail.context, "approvals.approve_level1");
  const supplier = detail.data;

  const loadCreditLedger = useCallback(async () => {
    const res = await fetchSupplierCreditLedger(supplierId, branchParam);
    if (res.ok && res.data) {
      setCreditLedger(res.data.data);
    }
  }, [supplierId, branchParam]);

  useEffect(() => {
    let active = true;
    async function load() {
      const res = await fetchSupplierCreditLedger(supplierId, branchParam);
      if (active && res.ok && res.data) {
        setCreditLedger(res.data.data);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [supplierId, branchParam]);

  async function reloadAll() {
    await Promise.all([detail.reload(), loadCreditLedger()]);
  }

  async function handleUpdateSupplier(
    targetId: string,
    payload: UpdateSupplierPayload,
  ): Promise<boolean> {
    return detail.runMutation(
      () =>
        updateSupplier(targetId, {
          ...payload,
          branch_id: branchParam,
        }),
      {
        errorFallback: "Failed to update supplier.",
        onSuccess: async (res) => {
          detail.feedback.setNotice(
            res.data?.bank_change_submitted
              ? "Supplier updated. Bank account change submitted to Approval Inbox."
              : "Supplier profile updated.",
          );
          editTarget.close();
          await reloadAll();
        },
      },
    );
  }

  async function handleDeleteSupplier(targetId: string): Promise<boolean> {
    return detail.runMutation(() => deleteSupplier(targetId, branchParam), {
      errorFallback: "Failed to delete supplier.",
      successNotice: "Supplier deleted.",
      onSuccess: async () => {
        deleteTarget.close();
        router.push("/purchasing/suppliers");
      },
    });
  }

  async function handleRestoreSupplier(targetId: string): Promise<boolean> {
    return detail.runMutation(() => restoreSupplier(targetId, branchParam), {
      errorFallback: "Failed to restore supplier.",
      successNotice: "Supplier restored to active directory.",
      onSuccess: async () => {
        await reloadAll();
      },
    });
  }

  async function handleApplyCredit(payload: {
    billId: string;
    branchId?: string;
    amount: number;
    applicationDate?: string;
    notes?: string;
  }): Promise<boolean> {
    return detail.runMutation(
      () =>
        applySupplierCreditToBill(payload.billId, {
          branch_id: payload.branchId ?? branchParam,
          amount: payload.amount,
          application_date: payload.applicationDate,
          notes: payload.notes,
        }),
      {
        errorFallback: "Failed to apply supplier credit to bill.",
        onSuccess: async (res) => {
          const appNo = res.data?.application_number ?? "Credit";
          detail.feedback.setNotice(
            `${appNo}: Applied ${formatIdr(payload.amount)} supplier credit (1125 -> 2101).`,
          );
          setApplyCreditOpen(false);
          await reloadAll();
        },
      },
    );
  }

  return {
    ...detail,
    reload: reloadAll,
    supplier,
    creditLedger,
    canMutate,
    canApplyCredit,
    editTarget,
    deleteTarget,
    applyCreditOpen,
    setApplyCreditOpen,
    handleUpdateSupplier,
    handleDeleteSupplier,
    handleRestoreSupplier,
    handleApplyCredit,
  };
}
