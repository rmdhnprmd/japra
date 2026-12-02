<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\PosOrder;
use App\Models\PosRefund;
use App\Models\PosVoid;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pos\PosRefundApprovalService;
use App\Services\Pos\PosRefundSubmissionService;
use App\Services\Pos\PosSameShiftVoidService;

/**
 * Handles Same-Shift POS Void (BM 6-digit PIN + offline/shift quota + immutable pos_voids + reversal GL)
 * and Cross-Shift Refund (Online Only + Tier 2 TA Approval Inbox + per-line stock condition).
 */
final class PosVoidAndRefundAction
{
    public function __construct(
        private readonly PosSameShiftVoidService $sameShiftVoid,
        private readonly PosRefundSubmissionService $refundSubmission,
        private readonly PosRefundApprovalService $refundApproval,
    ) {}

    /**
     * Same-shift void with Branch Manager 6-digit Step-Up PIN and Cover-Shift SoD self-void guard.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, void: PosVoid}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function voidSameShiftOrder(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosOrder $order,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->sameShiftVoid->voidOrder($tenant, $branch, $actor, $order, $data, $ipAddress);
    }

    /**
     * Submits an Online-Only Cross-Shift Refund (RFD-{BranchCode}-{Seq}) to Tier 2 Tenant Admin Approval Inbox.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, refund: PosRefund, approval_item_id: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submitCrossShiftRefund(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosOrder $order,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->refundSubmission->submit($tenant, $branch, $actor, $order, $data, $ipAddress);
    }

    public function applyApprovedRefund(ApprovalItem $item, string $outcome, User $taActor): void
    {
        $this->refundApproval->applyOutcome($item, $outcome, $taActor);
    }
}
