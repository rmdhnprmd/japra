<?php

declare(strict_types=1);

namespace App\Http\Resources\Finance;

use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\SupplierBill;
use App\Services\Accounting\ApSodRoutingService;

final class ApBillResource
{
    /**
     * @return array<string, mixed>
     */
    public static function indexPayload(string $tenantId, ?Branch $branch, ApSodRoutingService $apRouting): array
    {
        $bills = SupplierBill::query()
            ->with([
                'branch:id,code,name', 'supplier:id,code,name,bank_code,bank_account_number,bank_account_holder',
                'purchaseOrder:id,tenant_id,po_number', 'purchaseOrder.lines',
                'creator:id,full_name', 'creator.roles:id,code', 'verifier:id,full_name',
                'approver:id,full_name', 'payer:id,full_name', 'lines',
            ])
            ->where('tenant_id', $tenantId)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        $batchContext = $apRouting->buildBatchContext($tenantId, $bills);
        $accounts = CashBankAccount::query()
            ->with('account:id,code,name')
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderBy('name')
            ->get();

        return [
            'data' => $bills->map(static fn (SupplierBill $bill): array => self::formatBill(
                $bill,
                $apRouting->resolvePath($tenantId, $bill, $batchContext),
                $apRouting->evaluateThreeWayMatch($bill, $batchContext),
            ))->values()->all(),
            'cash_bank_accounts' => $accounts->map(static fn (CashBankAccount $a): array => self::formatCashBankSummary($a))->values()->all(),
        ];
    }

    /**
     * @param  array<string, mixed>  $path
     * @param  array<string, mixed>  $match
     * @return array<string, mixed>
     */
    public static function formatBill(SupplierBill $bill, array $path, array $match): array
    {
        return [
            'id' => $bill->id,
            'branch_id' => $bill->branch_id,
            'branch_name' => $bill->branch?->name,
            'supplier_id' => $bill->supplier_id,
            'supplier_name' => $bill->supplier?->name,
            'supplier_bank_code' => $bill->supplier?->bank_code,
            'supplier_bank_account_number' => $bill->supplier?->bank_account_number,
            'supplier_bank_account_holder' => $bill->supplier?->bank_account_holder,
            'purchase_order_id' => $bill->purchase_order_id,
            'po_number' => $bill->purchaseOrder?->po_number,
            'bill_number' => $bill->bill_number,
            'vendor_invoice_no' => $bill->vendor_invoice_no,
            'tax_invoice_no' => $bill->tax_invoice_no,
            'is_vat_creditable' => (bool) ($bill->is_vat_creditable ?? true),
            'status' => $bill->status,
            'total_amount' => (float) $bill->total_amount,
            'currency_code' => $bill->currency_code ?? 'IDR',
            'exchange_rate' => (float) ($bill->exchange_rate ?? 1.0),
            'foreign_amount' => (float) ($bill->foreign_amount ?? $bill->total_amount),
            'base_amount' => (float) ($bill->base_amount ?? $bill->total_amount),
            'cost_center_id' => $bill->cost_center_id,
            'department_id' => $bill->department_id,
            'project_id' => $bill->project_id,
            'paid_amount' => (float) $bill->paid_amount,
            'debited_amount' => (float) $bill->debited_amount,
            'pph_tax_category' => $bill->pph_tax_category,
            'pph_tax_rate' => $bill->pph_tax_rate !== null ? (float) $bill->pph_tax_rate : null,
            'pph_withheld_amount' => (float) ($bill->pph_withheld_amount ?? 0.0),
            'net_payable_amount' => $bill->netPayableAmount(),
            'pph_certificate_number' => $bill->pph_certificate_number,
            'remaining_balance' => $bill->openBalance(),
            'due_date' => $bill->due_date?->toDateString(),
            'created_by' => $bill->created_by,
            'created_by_name' => $bill->creator?->full_name,
            'verified_by_name' => $bill->verifier?->full_name,
            'approved_by_name' => $bill->approver?->full_name,
            'paid_by_name' => $bill->payer?->full_name,
            'last_payment_reference' => $bill->last_payment_reference,
            'sod_path' => $path['path_code'],
            'three_way_match' => $match,
            'lines' => $bill->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'description' => $l->description,
                'qty' => (float) $l->qty,
                'unit_price' => (float) $l->unit_price,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }

    /**
     * @param  array<string, mixed>  $path
     * @param  array<string, mixed>  $match
     * @param  array<string, mixed>  $trace
     * @param  list<array<string, mixed>>  $auditTimeline
     * @return array<string, mixed>
     */
    public static function formatDetail(
        SupplierBill $bill,
        array $path,
        array $match,
        array $trace,
        array $auditTimeline = [],
    ): array {
        return array_merge(self::formatBill($bill, $path, $match), [
            'notes' => $bill->notes,
            'attachment_key' => $bill->attachment_key,
            'submitted_at' => $bill->submitted_at?->toIso8601String(),
            'created_at' => $bill->created_at?->toIso8601String(),
            'verified_at' => $bill->verified_at?->toIso8601String(),
            'approved_at' => $bill->approved_at?->toIso8601String(),
            'paid_at' => $bill->paid_at?->toIso8601String(),
            'lines' => $bill->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'purchase_order_line_id' => $l->purchase_order_line_id,
                'product_id' => $l->product_id,
                'description' => $l->description,
                'qty' => (float) $l->qty,
                'unit_price' => (float) $l->unit_price,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
            'trace' => $trace,
            'audit_timeline' => $auditTimeline,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public static function formatCashBankSummary(CashBankAccount $account): array
    {
        return [
            'id' => $account->id,
            'branch_id' => $account->branch_id,
            'name' => $account->name,
            'account_type' => $account->account_type,
            'coa_code' => $account->account?->code,
            'balance' => (float) $account->balance,
        ];
    }
}
