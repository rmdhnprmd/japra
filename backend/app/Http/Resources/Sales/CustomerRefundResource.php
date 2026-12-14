<?php

declare(strict_types=1);

namespace App\Http\Resources\Sales;

use App\Models\ApprovalItem;
use App\Models\CustomerRefund;

/**
 * Serializes CustomerRefund models into API response payloads.
 */
final class CustomerRefundResource
{
    /** @return array<string, mixed> */
    public function refundRequestedPayload(CustomerRefund $refund, ApprovalItem $approvalItem): array
    {
        return [
            'data' => [
                'id' => $refund->id,
                'refund_number' => $refund->refund_number,
                'branch_id' => $refund->branch_id,
                'customer_id' => $refund->customer_id,
                'cash_bank_account_id' => $refund->cash_bank_account_id,
                'cash_bank_account_name' => $refund->cashBankAccount?->name,
                'amount' => (float) $refund->amount,
                'refund_date' => $refund->refund_date?->toDateString(),
                'transfer_reference' => $refund->transfer_reference,
                'has_payment_proof' => is_string($refund->payment_proof_attachment_key) && $refund->payment_proof_attachment_key !== '',
                'reason' => $refund->reason,
                'notes' => $refund->notes,
                'status' => $refund->status,
                'approval_item_id' => $approvalItem->id,
                'requested_by_name' => $refund->requester?->full_name,
                'created_at' => $refund->created_at?->toIso8601String(),
            ],
            'approval_item_id' => $approvalItem->id,
            'status' => $refund->status,
        ];
    }
}
