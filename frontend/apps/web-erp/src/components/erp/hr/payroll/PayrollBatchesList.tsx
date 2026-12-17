"use client";

import type {
  BankExportFormat,
  PayrollBatchDto,
  PayslipPasswordMode,
} from "@japra/api-contract";
import { ErpLedgerGroup, ErpLedgerPanel } from "@/components/erp/shared/ui/ErpLedgerPanel";
import { formatIdr } from "@/lib/workspace/formatters";
import { PayrollBatchRow } from "./PayrollBatchRow";
import type { PayrollPeriodGroup, PayrollRoleCapabilities } from "./payrollUtils";

interface PayrollBatchesListProps {
  groups: PayrollPeriodGroup[];
  capabilities: PayrollRoleCapabilities;
  submitting: boolean;
  isExpanded: (batchId: string) => boolean;
  onToggleExpand: (batchId: string) => void;
  onSubmitForVerify: (batchId: string) => Promise<void>;
  onVerify: (batchId: string) => Promise<void>;
  onOpenDisburse: (batch: PayrollBatchDto) => void;
  onOpenRetry: (batch: PayrollBatchDto) => void;
  onExportBankFile: (batchId: string, format: BankExportFormat) => Promise<void>;
  onConfirmBankTransfer: (batchId: string, reference?: string) => Promise<void>;
  onDownloadPayslip: (batchId: string, item: PayrollBatchDto["items"][number]) => Promise<void>;
  onDistributePayslips: (
    batchId: string,
    payload: {
      channels: Array<"EMAIL" | "WHATSAPP">;
      force_resend?: boolean;
      password_mode?: PayslipPasswordMode;
    },
  ) => Promise<void>;
}

/**
 * Hairline-divided payroll register grouped by cycle period (`YYYY-MM`).
 */
export function PayrollBatchesList({
  groups,
  capabilities,
  submitting,
  isExpanded,
  onToggleExpand,
  onSubmitForVerify,
  onVerify,
  onOpenDisburse,
  onOpenRetry,
  onExportBankFile,
  onConfirmBankTransfer,
  onDownloadPayslip,
  onDistributePayslips,
}: PayrollBatchesListProps) {
  return (
    <ErpLedgerPanel>
      {groups.map((group) => (
        <ErpLedgerGroup
          key={group.period}
          id={`payroll-period-${group.period}`}
          label={group.label}
          count={group.batches.length}
          total={group.allRedacted ? "Redacted" : formatIdr(group.visibleNetTotal)}
        >
          {group.batches.map((batch) => (
            <PayrollBatchRow
              key={batch.id}
              batch={batch}
              capabilities={capabilities}
              expanded={isExpanded(batch.id)}
              submitting={submitting}
              onToggle={onToggleExpand}
              onSubmitForVerify={onSubmitForVerify}
              onVerify={onVerify}
              onOpenDisburse={onOpenDisburse}
              onOpenRetry={onOpenRetry}
              onExportBankFile={onExportBankFile}
              onConfirmBankTransfer={onConfirmBankTransfer}
              onDownloadPayslip={onDownloadPayslip}
              onDistributePayslips={onDistributePayslips}
            />
          ))}
        </ErpLedgerGroup>
      ))}
    </ErpLedgerPanel>
  );
}
