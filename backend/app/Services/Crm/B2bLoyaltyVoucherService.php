<?php

declare(strict_types=1);

namespace App\Services\Crm;

use App\Actions\Crm\ManageLoyaltyAccountAction;
use App\Actions\Crm\ManageVoucherAction;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Integrates CRM Vouchers and Loyalty Points (PSAK 72 Deferred Liability)
 * with B2B Sales Invoice creation/issuance and AR Receipt settlement (`MOD-02`).
 */
final class B2bLoyaltyVoucherService
{
    public function __construct(
        private readonly CrmEntitlementGuard $crmEntitlement,
        private readonly ManageVoucherAction $voucherAction,
        private readonly ManageLoyaltyAccountAction $loyaltyAction,
    ) {}

    /**
     * Validates optional voucher_code and redeemed_points during Sales Invoice creation.
     *
     * @return array{
     *   ok: true,
     *   voucher_code: ?string,
     *   voucher_discount_amount: float,
     *   redeemed_points: int,
     *   loyalty_redeem_amount: float
     * }|array{ok: false, status: int, error: string, message: string}
     */
    public function validateForInvoice(
        Tenant $tenant,
        Customer $customer,
        float $subtotal,
        float $grandTotal,
        ?string $rawVoucherCode,
        int $redeemedPoints,
    ): array {
        $voucherCode = $rawVoucherCode !== null && trim($rawVoucherCode) !== ''
            ? strtoupper(trim($rawVoucherCode))
            : null;
        $voucherDiscount = 0.0;
        $loyaltyRedeemAmount = 0.0;

        if ($voucherCode === null && $redeemedPoints <= 0) {
            return [
                'ok' => true,
                'voucher_code' => null,
                'voucher_discount_amount' => 0.0,
                'redeemed_points' => 0,
                'loyalty_redeem_amount' => 0.0,
            ];
        }

        if ($this->crmEntitlement->check($tenant) !== null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'CRM_NOT_ENTITLED',
                'message' => 'CRM vouchers and loyalty points require an active CRM entitlement.',
            ];
        }

        if ($voucherCode !== null) {
            $vCheck = $this->voucherAction->validateVoucher($tenant, $voucherCode, $subtotal, $customer->id);
            if (! $vCheck['ok']) {
                return $vCheck;
            }
            $voucherDiscount = min($grandTotal, (float) $vCheck['discount_amount']);
        }

        $remainingAfterVoucher = max(0.0, round($grandTotal - $voucherDiscount, 4));
        if ($redeemedPoints > 0) {
            $preview = $this->loyaltyAction->previewRedemption($tenant->id, $customer->id, $redeemedPoints);
            if (! $preview['ok']) {
                return $preview;
            }
            $loyaltyRedeemAmount = min($remainingAfterVoucher, (float) $preview['monetary_value']);
        }

        return [
            'ok' => true,
            'voucher_code' => $voucherCode,
            'voucher_discount_amount' => round($voucherDiscount, 4),
            'redeemed_points' => $redeemedPoints,
            'loyalty_redeem_amount' => round($loyaltyRedeemAmount, 4),
        ];
    }

    /**
     * Atomically and idempotently redeems voucher & loyalty points when a Sales Invoice is issued.
     */
    public function applyOnInvoiceIssuance(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        float $grossSubtotal,
        float $taxShortfall = 0.0,
    ): void {
        if ($this->crmEntitlement->check($tenant) !== null) {
            return;
        }

        if ($invoice->voucher_code !== null && trim($invoice->voucher_code) !== '') {
            $this->voucherAction->redeem($tenant, $actor, [
                'code' => $invoice->voucher_code,
                'order_amount' => $grossSubtotal,
                'customer_id' => $invoice->customer_id,
                'branch_id' => $branch->id,
                'source_type' => 'SALES_INVOICE',
                'source_id' => $invoice->id,
            ]);
        }

        if ((int) ($invoice->loyalty_points_redeemed ?? 0) > 0) {
            $this->loyaltyAction->mutatePoints($tenant, $actor, [
                'customer_id' => $invoice->customer_id,
                'branch_id' => $branch->id,
                'entry_type' => 'REDEEM',
                'points' => (int) $invoice->loyalty_points_redeemed,
                'source_type' => 'SALES_INVOICE',
                'source_id' => $invoice->id,
                'notes' => "B2B Sales Invoice redeem {$invoice->invoice_number}",
                'tax_shortfall' => $taxShortfall,
            ]);
        }
    }

    /**
     * Automatically awards loyalty points (idempotently) when a B2B Sales Invoice reaches PAID status.
     */
    public function earnOnInvoicePaid(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
    ): int {
        if ($invoice->status !== 'PAID' || $this->crmEntitlement->check($tenant) !== null) {
            return 0;
        }

        $hasProgram = in_array('CRM', (array) ($branch->active_modules ?? []), true)
            || DB::table('crm_loyalty_tiers')->where('tenant_id', $tenant->id)->where('is_active', true)->exists()
            || DB::table('crm_loyalty_accounts')->where('tenant_id', $tenant->id)->where('customer_id', $invoice->customer_id)->exists();

        if (! $hasProgram) {
            return 0;
        }

        $eligibleAmount = round((float) ($invoice->base_amount > 0 ? $invoice->base_amount : $invoice->total_amount), 4);
        if ($eligibleAmount <= 0.0) {
            return 0;
        }

        $res = $this->loyaltyAction->mutatePoints($tenant, $actor, [
            'customer_id' => $invoice->customer_id,
            'branch_id' => $branch->id,
            'entry_type' => 'EARN',
            'order_amount' => $eligibleAmount,
            'source_type' => 'SALES_INVOICE',
            'source_id' => $invoice->id,
            'notes' => "B2B Sales Invoice paid {$invoice->invoice_number}",
        ]);

        if (! $res['ok']) {
            return 0;
        }

        $earned = max(0, (int) ($res['ledger_entry']['points_delta'] ?? 0));
        if ($earned > 0 && (int) ($invoice->loyalty_points_earned ?? 0) !== $earned) {
            $invoice->forceFill(['loyalty_points_earned' => $earned])->save();
        }

        return $earned;
    }
}
