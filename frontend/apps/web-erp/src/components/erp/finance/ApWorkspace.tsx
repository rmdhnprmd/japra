"use client";

import type { ApBillDto, CashBankAccountDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ApBillsList } from "@/components/erp/finance/ApBillsList";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { hasWorkspacePermission, resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import {
  escalateVerifyBill,
  fetchApBills,
  payApBill,
  requestApEmergencySettlement,
  verifyBillThreeWay,
} from "@/lib/workspace/workspaceClient";

export function ApWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [bills, setBills] = useState<ApBillDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);

  const branchParam = resolveBranchParam(selectedScope);
  const canVerify = hasWorkspacePermission(context, "purchasing.verify_3way");
  const canPay = hasWorkspacePermission(
    context,
    "purchasing.pay_bill",
    "finance.pay_disbursement",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchApBills(branchParam);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setBills(res.data.data);
        setAccounts(res.data.cash_bank_accounts);
      } else {
        handleApiError(res.data, "Failed to load AP bills.");
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleVerify(billId: string) {
    await runMutation(() => verifyBillThreeWay(billId), {
      errorFallback: "3-Way Match verification failed.",
      onSuccess: async (res) => {
        feedback.setNotice(
          `3-Way Match verified (${res.data?.sod_path}) & AP accrual posted to GL.`,
        );
        await reload();
      },
    });
  }

  async function handleEscalateVerify(billId: string) {
    await runMutation(() => escalateVerifyBill(billId), {
      errorFallback: "Failed to escalate bill verification.",
      onSuccess: async () => {
        feedback.setNotice("Supplier Bill escalated to Tenant Admin Approval Inbox (Path 4).");
        await reload();
      },
    });
  }

  async function handlePay(
    billId: string,
    payload: { amount?: number; cash_bank_account_id: string; transfer_reference: string },
  ) {
    return runMutation(() => payApBill(billId, payload), {
      errorFallback: "Failed to pay AP bill.",
      onSuccess: async () => {
        feedback.setNotice("AP payment recorded & Cash/Bank journal posted (2101 -> Cash/Bank).");
        await reload();
      },
    });
  }

  async function handleRequestEmergencySettlement(bill: ApBillDto) {
    await runMutation(
      () => requestApEmergencySettlement(bill.id, { amount: bill.remaining_balance }),
      {
        errorFallback: "Failed to escalate AP emergency settlement.",
        onSuccess: async () => {
          feedback.setNotice(
            "Submitted to Tenant Admin Approval Inbox for Executive Emergency Settlement.",
          );
          await reload();
        },
      },
    );
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Accounts Payable & 3-Way Match"
        title="AP Verification & 4-Path SoD Disbursement"
        description="Verify PO vs GRN vs Supplier Bill (2105 -> 2101), settle AP across 4 SoD paths, or route to TA Executive Emergency Settlement."
      />
      <FinanceSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {loading ? (
        <ErpStatusBox message="Loading Supplier Bills..." />
      ) : (
        <ApBillsList
          bills={bills}
          accounts={accounts}
          currentUserId={context?.user.id}
          canVerify={canVerify}
          canPay={canPay}
          submitting={submitting}
          onVerify={handleVerify}
          onEscalateVerify={handleEscalateVerify}
          onPay={handlePay}
          onRequestEmergencySettlement={handleRequestEmergencySettlement}
        />
      )}
    </div>
  );
}
