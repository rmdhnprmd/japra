import type { PayrollBatchDto, PayrollBatchItemDto } from "@japra/api-contract";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PayrollBatchItemsTable } from "@/components/erp/hr/payroll/PayrollBatchItemsTable";
import { PayrollBatchRow } from "@/components/erp/hr/payroll/PayrollBatchRow";
import { PayrollDisburseModal } from "@/components/erp/hr/payroll/PayrollDisburseModal";
import { PayrollStatutoryExportsCard } from "@/components/erp/hr/payroll/PayrollStatutoryExportsCard";

function makeItem(overrides: Partial<PayrollBatchItemDto> = {}): PayrollBatchItemDto {
  return {
    id: "item-1",
    employee_id: "emp-1",
    employee_code: "EMP-0001",
    employee_name: "Budi Santoso",
    bank_code: "BCA",
    bank_account_number: "1234567890",
    base_salary: 15000000,
    allowances_amount: 5000000,
    overtime_amount: 0,
    thr_amount: 20000000,
    bonus_amount: 0,
    pph21_mode: "NETT",
    pph21_gross_up_allowance: 0,
    pph21_employer_borne: 4650260,
    gross_salary: 20000000,
    pph21_employee: 4650260,
    pph21_ter_category: "A",
    pph21_ter_rate_percent: 16,
    pph21_taxable_gross: 20000000,
    pph21_annual_reconciliation_adjustment: 0,
    pph21_calculation_method: "PASAL_17_ANNUAL",
    bpjs_kes_employee: 120000,
    bpjs_jht_employee: 400000,
    bpjs_jp_employee: 110000,
    bpjs_kes_employer: 480000,
    bpjs_jkk_employer: 178000,
    bpjs_jkm_employer: 60000,
    bpjs_jht_employer: 740000,
    bpjs_jp_employer: 220000,
    bpjs_employer_total: 1678000,
    shortage_claim_deduction: 0,
    shortage_claim_carry_forward: 0,
    net_take_home_pay: 20000000,
    ...overrides,
  };
}

function makeBatch(overrides: Partial<PayrollBatchDto> = {}): PayrollBatchDto {
  return {
    id: "batch-1",
    branch_id: "branch-1",
    branch_name: "Cabang Jakarta",
    branch_code: "JKT-01",
    run_group_id: "group-1",
    batch_number: "THR-REG-202603-0001",
    period_year_month: "2026-03",
    run_type: "THR",
    thr_holiday_date: "2026-03-20",
    is_year_end_reconciliation: true,
    batch_scope: "REGULAR_STAFF",
    status: "DRAFT",
    redacted: false,
    requires_auditor_oversight: false,
    auditor_challenge_expires_at: null,
    auditor_challenge_consumed_at: null,
    auditor_signed_at: null,
    auditor_decision_reason: null,
    recipient_count: 1,
    total_gross_amount: 20000000,
    total_thr_amount: 20000000,
    total_pph21_amount: 4650260,
    total_bpjs_employee: 630000,
    total_bpjs_employer: 1678000,
    total_shortage_deduction: 0,
    total_net_amount: 20000000,
    created_by: "user-1",
    created_by_name: "HR JKT",
    verified_by_name: null,
    verified_at: null,
    approved_by_name: null,
    approved_at: null,
    disbursed_by_name: null,
    disbursed_at: null,
    approval_item_id: null,
    notes: null,
    created_at: "2026-03-10T00:00:00Z",
    items: [makeItem()],
    payout_batch: null,
    ...overrides,
  };
}

describe("HR Statutory Payroll UI", () => {
  it("renders TER category, rate, Pasal 17 tag, and THR amount in PayrollBatchItemsTable", () => {
    render(<PayrollBatchItemsTable items={[makeItem()]} />);

    expect(screen.getByText("Budi Santoso")).toBeInTheDocument();
    expect(screen.getByText(/TER A \(16%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Pasal 17/)).toBeInTheDocument();
    expect(screen.getByText(/THR:/)).toBeInTheDocument();
  });

  it("renders THR Run and Pasal 17 Dec badges in PayrollBatchRow", () => {
    render(
      <ul>
        <PayrollBatchRow
          batch={makeBatch()}
          capabilities={{ can_draft: true, can_verify: false, can_disburse: false }}
          expanded={false}
          submitting={false}
          onToggle={vi.fn()}
          onSubmitForVerify={vi.fn()}
          onVerify={vi.fn()}
          onOpenDisburse={vi.fn()}
          onOpenRetry={vi.fn()}
        />
      </ul>,
    );

    expect(screen.getByText("THR-REG-202603-0001")).toBeInTheDocument();
    expect(screen.getByText("THR Run")).toBeInTheDocument();
    expect(screen.getByText("Pasal 17 Dec")).toBeInTheDocument();
  });

  it("renders SIPP, e-Dabu, Coretax e-Bupot 21, and 1721-A1 export buttons", () => {
    render(
      <PayrollStatutoryExportsCard onNotice={vi.fn()} onError={vi.fn()} />,
    );

    expect(screen.getByText("SIPP CSV")).toBeInTheDocument();
    expect(screen.getByText("SIPP XLSX")).toBeInTheDocument();
    expect(screen.getByText("e-Dabu CSV")).toBeInTheDocument();
    expect(screen.getByText("e-Dabu XLSX")).toBeInTheDocument();
    expect(screen.getByText("Coretax e-Bupot 21 CSV")).toBeInTheDocument();
    expect(screen.getByText("Coretax XLSX")).toBeInTheDocument();
    expect(screen.getByText("Coretax XML")).toBeInTheDocument();
    expect(screen.getByText("1721-A1 CSV")).toBeInTheDocument();
    expect(screen.getByText("1721-A1 XLSX")).toBeInTheDocument();
    expect(screen.getByText("1721-A1 XML")).toBeInTheDocument();
  });

  it("renders live Xendit / Bank Mass Export channels, payout transfer statuses, Slip PDF button, and Email/WA distribution controls", () => {
    render(
      <ul>
        <PayrollBatchRow
          batch={makeBatch({
            status: "DISBURSED",
            payout_batch: {
              id: "pout-1",
              batch_reference: "POUT-001",
              channel: "BANK_FILE_EXPORT",
              bank_export_format: "BCA_KLIKBISNIS",
              status: "PROCESSING",
              total_recipients: 1,
              total_amount: 12000000,
              items: [
                {
                  id: "pi-1",
                  payroll_batch_item_id: "item-1",
                  recipient_reference_id: "emp-1",
                  channel: "BANK_FILE_EXPORT",
                  bank_code: "BCA",
                  account_number: "1234567890",
                  account_holder_name: "Budi Santoso",
                  amount: 12000000,
                  xendit_disbursement_id: null,
                  external_reference: "pi-1",
                  status: "PENDING",
                  transfer_status: "PENDING",
                  failure_code: null,
                  retry_count: 0,
                  disbursed_at: null,
                },
              ],
            },
            payslip_distributions: [
              {
                id: "pd-1",
                payroll_batch_item_id: "item-1",
                employee_id: "emp-1",
                channel: "EMAIL",
                recipient_masked: "bu***@japra.test",
                status: "SENT",
                attempt_count: 1,
                password_mode: "BIRTH_DATE",
                failure_reason: null,
                sent_at: "2026-03-25T10:00:00Z",
                last_attempt_at: "2026-03-25T10:00:00Z",
              },
            ],
          })}
          capabilities={{ can_draft: true, can_verify: true, can_disburse: true }}
          expanded={true}
          submitting={false}
          onToggle={vi.fn()}
          onSubmitForVerify={vi.fn()}
          onVerify={vi.fn()}
          onOpenDisburse={vi.fn()}
          onOpenRetry={vi.fn()}
          onExportBankFile={vi.fn()}
          onConfirmBankTransfer={vi.fn()}
          onDownloadPayslip={vi.fn()}
          onDistributePayslips={vi.fn()}
        />
      </ul>,
    );

    expect(screen.getByText("Kirim Email")).toBeInTheDocument();
    expect(screen.getByText("Kirim WhatsApp")).toBeInTheDocument();
    expect(screen.getByText("Slip PDF")).toBeInTheDocument();
    expect(screen.getByText("Export Bank File")).toBeInTheDocument();
    expect(screen.getByText("Confirm Bank Transfer")).toBeInTheDocument();
    expect(screen.getByText(/Email: Sent/i)).toBeInTheDocument();

    render(
      <PayrollDisburseModal
        open={true}
        batch={makeBatch({ status: "APPROVED_FOR_DISBURSEMENT" })}
        accounts={[
          {
            id: "acc-1",
            branch_id: "br-1",
            branch_name: "HQ",
            coa_id: "coa-1",
            coa_code: "1102",
            coa_name: "Bank BCA",
            name: "BCA Payroll",
            account_type: "BANK",
            account_number: "54001234",
            balance: 200000000,
            is_active: true,
          },
        ]}
        submitting={false}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText("Live Xendit Payouts")).toBeInTheDocument();
    expect(screen.getByText("Bank Mass Export")).toBeInTheDocument();
  });
});
