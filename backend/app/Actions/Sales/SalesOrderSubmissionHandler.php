<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Sales\SalesDocumentSupportService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles B2B Sales Order submission: credit-limit gating, stock reservation, and confirmation/approval routing.
 */
final class SalesOrderSubmissionHandler
{
    public function __construct(
        private readonly SalesDocumentSupportService $support,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SalesOrderSupport $orderSupport,
        private readonly SalesOrderStockCoordinator $stockCoordinator,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, order: SalesOrder, approval_item_id: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string, details?: array<string, mixed>}
     */
    public function submit(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesOrder $so,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        if ($so->status !== 'DRAFT') {
            return $this->orderSupport->errorResult('SO_NOT_SUBMITTABLE', 'Only DRAFT Sales Orders can be submitted.');
        }

        $escalateCreditOverride = (bool) ($data['escalate_credit_override'] ?? false);
        $submissionNotes = isset($data['notes']) && is_string($data['notes']) ? trim($data['notes']) : null;
        if ($submissionNotes === '') {
            $submissionNotes = null;
        }

        try {
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $so, $escalateCreditOverride, $submissionNotes, $ipAddress): array {
                $lockedSo = $this->orderSupport->lockOrder($tenant->id, $so->id, ['customer', 'lines']);
                if (! $lockedSo instanceof SalesOrder || $lockedSo->status !== 'DRAFT') {
                    return $this->orderSupport->errorResult('SO_NOT_SUBMITTABLE', 'Only DRAFT Sales Orders can be submitted.');
                }

                $orderTotal = (float) $lockedSo->total_amount;
                $lockedCustomer = $lockedSo->customer_id !== null
                    ? Customer::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($lockedSo->customer_id)
                    : null;

                if (! $lockedCustomer instanceof Customer) {
                    return $this->orderSupport->errorResult(
                        'CUSTOMER_DELETED',
                        'Cannot submit Sales Order because the associated customer has been deleted.',
                    );
                }

                $creditCheck = $this->evaluateCreditExposure($tenant, $lockedSo, $lockedCustomer, $orderTotal, $escalateCreditOverride);
                if (! $creditCheck['ok']) {
                    return $creditCheck['failure'];
                }

                $requiresApproval = $lockedSo->payment_terms_type === 'CREDIT'
                    || $lockedSo->has_special_discount
                    || $escalateCreditOverride;

                $this->stockCoordinator->reserveCommittedStock($tenant->id, $branch->id, $lockedSo);

                $now = now();
                $creatorUpdates = DigitalSignaturePolicy::creatorSignatureStampUpdates(
                    actor: $actor,
                    createdBy: $lockedSo->created_by,
                    existingSignature: $lockedSo->creator_signature,
                    signedAt: $now,
                );

                if (! $requiresApproval) {
                    return $this->confirmCashOrder($tenant, $branch, $actor, $lockedSo, $now, $creatorUpdates, $submissionNotes, $ipAddress);
                }

                return $this->routeForApproval(
                    $tenant,
                    $branch,
                    $actor,
                    $lockedSo,
                    $lockedCustomer,
                    $orderTotal,
                    $escalateCreditOverride,
                    $creditCheck['context'],
                    $submissionNotes,
                    $creatorUpdates,
                    $ipAddress,
                );
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\DomainException $e) {
            return $this->orderSupport->errorResult('INSUFFICIENT_AVAILABLE_STOCK', $e->getMessage());
        }

        return $result;
    }

    /**
     * @return array{ok: true, context: ?array<string, mixed>}|array{ok: false, failure: array<string, mixed>}
     */
    private function evaluateCreditExposure(
        Tenant $tenant,
        SalesOrder $lockedSo,
        Customer $lockedCustomer,
        float $orderTotal,
        bool $escalateCreditOverride,
    ): array {
        if ($lockedSo->payment_terms_type !== 'CREDIT') {
            return ['ok' => true, 'context' => null];
        }

        $openAr = $this->support->openArExposure($tenant->id, $lockedCustomer->id);
        $creditLimit = (float) $lockedCustomer->credit_limit;
        $projectedExposure = round($openAr + $orderTotal, 4);
        $creditExceeded = $projectedExposure > ($creditLimit + 0.0001);

        if ($creditExceeded && ! $escalateCreditOverride) {
            return [
                'ok' => false,
                'failure' => [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'CREDIT_LIMIT_EXCEEDED',
                    'message' => sprintf(
                        'Projected AR exposure (Rp %s) exceeds customer credit limit (Rp %s).',
                        number_format($projectedExposure, 0, ',', '.'),
                        number_format($creditLimit, 0, ',', '.'),
                    ),
                    'details' => [
                        'credit_limit' => $creditLimit,
                        'open_ar' => $openAr,
                        'order_total' => $orderTotal,
                        'available_credit' => max(0.0, round($creditLimit - $openAr, 4)),
                    ],
                ],
            ];
        }

        return [
            'ok' => true,
            'context' => [
                'credit_limit' => $creditLimit,
                'open_ar' => $openAr,
                'order_total' => $orderTotal,
                'projected_exposure' => $projectedExposure,
                'available_credit' => max(0.0, round($creditLimit - $openAr, 4)),
                'excess_amount' => $creditExceeded ? round($projectedExposure - $creditLimit, 4) : 0.0,
                'credit_limit_exceeded' => $creditExceeded,
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $creatorUpdates
     * @return array{ok: true, order: SalesOrder, approval_item_id: null}
     */
    private function confirmCashOrder(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesOrder $lockedSo,
        Carbon $now,
        array $creatorUpdates,
        ?string $submissionNotes,
        ?string $ipAddress,
    ): array {
        $lockedSo->forceFill([
            'status' => 'CONFIRMED',
            'submitted_at' => $now,
            'confirmed_at' => $now,
            ...DigitalSignaturePolicy::clearedApproverAttributes(),
            ...$creatorUpdates,
        ])->save();

        $auditMeta = ['so_number' => $lockedSo->so_number, 'mode' => 'SELF_CONFIRM_CASH'];
        if ($submissionNotes !== null) {
            $auditMeta['submission_notes'] = $submissionNotes;
        }

        $this->orderSupport->logEvent(
            $tenant->id,
            $branch->id,
            $actor->id,
            'SALES_ORDER_CONFIRMED',
            $lockedSo,
            $auditMeta,
            $ipAddress,
        );

        return ['ok' => true, 'order' => $this->orderSupport->loadRelations($lockedSo, true), 'approval_item_id' => null];
    }

    /**
     * @param  ?array<string, mixed>  $creditContext
     * @param  array<string, mixed>  $creatorUpdates
     * @return array{ok: true, order: SalesOrder, approval_item_id: string}
     */
    private function routeForApproval(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesOrder $lockedSo,
        Customer $lockedCustomer,
        float $orderTotal,
        bool $escalateCreditOverride,
        ?array $creditContext,
        ?string $submissionNotes,
        array $creatorUpdates,
        ?string $ipAddress,
    ): array {
        $creditLimitExceeded = (bool) ($creditContext['credit_limit_exceeded'] ?? false);
        $isCreditOverride = $escalateCreditOverride && ($lockedSo->payment_terms_type === 'CREDIT' || $creditLimitExceeded);

        $actionPayload = [];
        if ($escalateCreditOverride) {
            $actionPayload['escalate_credit_override'] = true;
        }
        if ($isCreditOverride) {
            $actionPayload['credit_override'] = true;
            if ($creditContext !== null) {
                $actionPayload['credit_exposure'] = $creditContext;
            }
        }
        if ($submissionNotes !== null) {
            $actionPayload['submission_notes'] = $submissionNotes;
        }

        $summaryParts = [sprintf('Sales Order %s (%s) — %s', $lockedSo->so_number, $lockedSo->payment_terms_type, $lockedCustomer->name)];
        if ($isCreditOverride) {
            $summaryParts[] = $creditLimitExceeded && $creditContext !== null
                ? sprintf('[CREDIT OVERRIDE: Projected AR Rp %s / Limit Rp %s]', number_format($creditContext['projected_exposure'], 0, ',', '.'), number_format($creditContext['credit_limit'], 0, ',', '.'))
                : '[CREDIT OVERRIDE]';
        }
        if ($submissionNotes !== null) {
            $summaryParts[] = sprintf('Notes: %s', $submissionNotes);
        }

        $approvalInput = [
            'subject_type' => 'SO',
            'subject_id' => $lockedSo->id,
            'subject_reference' => $lockedSo->so_number,
            'subject_summary' => implode(' | ', $summaryParts),
            'amount' => $orderTotal,
            'has_anomaly_flag' => $isCreditOverride && $creditLimitExceeded,
        ];
        if ($actionPayload !== []) {
            $approvalInput['action_payload'] = $actionPayload;
        }

        $approvalRes = $this->approvalWorkflow->submit($tenant, $actor, $branch, $approvalInput, $ipAddress);
        if (! $approvalRes['ok']) {
            throw new DomainBlockException($approvalRes['block'], $approvalRes['status']);
        }

        /** @var ApprovalItem $approvalItem */
        $approvalItem = $approvalRes['item'];

        $lockedSo->forceFill([
            'status' => 'PENDING_APPROVAL',
            'submitted_at' => now(),
            ...$creatorUpdates,
        ])->save();

        return [
            'ok' => true,
            'order' => $this->orderSupport->loadRelations($lockedSo, true),
            'approval_item_id' => $approvalItem->id,
        ];
    }
}
