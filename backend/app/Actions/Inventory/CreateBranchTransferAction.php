<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\BranchProductStock;
use App\Models\BranchTransfer;
use App\Models\BranchTransferLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Initiates Branch Stock Transfers (INTERNAL_UNIT, INTER_UNIT_REQUISITION Business+, EMERGENCY_RELOCATION + BAP).
 */
final class CreateBranchTransferAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SodRuleEngine $sodEngine,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, transfer: BranchTransfer}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(Tenant $tenant, Branch $originBranch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $destBranch = Branch::query()
            ->where('tenant_id', $tenant->id)
            ->find($data['destination_branch_id']);

        if (! $destBranch instanceof Branch) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'DESTINATION_BRANCH_NOT_FOUND',
                'message' => 'Destination branch was not found in this workspace.',
            ];
        }

        if ($destBranch->id === $originBranch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SAME_BRANCH_TRANSFER_INVALID',
                'message' => 'Origin and destination branches must be different.',
            ];
        }

        $scope = strtoupper((string) ($data['transfer_scope'] ?? 'INTERNAL_UNIT'));
        $isCrossUnit = $originBranch->business_unit_id !== $destBranch->business_unit_id;

        if ($scope === 'INTERNAL_UNIT' && $isCrossUnit) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'CROSS_UNIT_SCOPE_REQUIRED',
                'message' => 'Transfers across different Business Units must use INTER_UNIT_REQUISITION or EMERGENCY_RELOCATION.',
            ];
        }

        if (in_array($scope, ['INTER_UNIT_REQUISITION', 'EMERGENCY_RELOCATION'], true)) {
            if (strtoupper($tenant->subscription_tier) === 'BASIC') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->sodEngine->moduleNotInPlan('Inter-Unit Stock Transfer', $tenant->subscription_tier, 'BUSINESS'),
                ];
            }

            if ($scope === 'EMERGENCY_RELOCATION' && trim((string) ($data['bap_attachment_key'] ?? '')) === '') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'BAP_ATTACHMENT_REQUIRED',
                    'message' => 'Emergency Relocation requires a BAP attachment reference key.',
                ];
            }
        }

        $requiresApproval = $scope !== 'INTERNAL_UNIT' || (bool) ($data['submit_for_approval'] ?? false);
        $failedApproval = null;

        try {
            $transfer = DB::transaction(function () use ($tenant, $originBranch, $destBranch, $actor, $data, $scope, $requiresApproval, $ipAddress, &$failedApproval): BranchTransfer {
                $transfer = BranchTransfer::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'transfer_number' => $this->numberGenerator->next($tenant->id, 'branch_transfers', 'transfer_number', 'TRF'),
                    'transfer_scope' => $scope,
                    'origin_branch_id' => $originBranch->id,
                    'destination_branch_id' => $destBranch->id,
                    'status' => $requiresApproval ? 'PENDING_APPROVAL' : 'DRAFT',
                    'bap_attachment_key' => isset($data['bap_attachment_key']) ? trim((string) $data['bap_attachment_key']) ?: null : null,
                    'notes' => $data['notes'] ?? null,
                    'created_by' => $actor->id,
                ]);

                $productIds = array_values(array_unique(array_column($data['lines'], 'product_id')));
                $stocksByProduct = BranchProductStock::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $originBranch->id)
                    ->whereIn('product_id', $productIds)
                    ->get()
                    ->keyBy('product_id');

                foreach ($data['lines'] as $line) {
                    $stock = $stocksByProduct->get($line['product_id']);
                    $unitCost = $stock instanceof BranchProductStock ? (float) $stock->avg_unit_cost : 0.0;

                    BranchTransferLine::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'branch_transfer_id' => $transfer->id,
                        'product_id' => $line['product_id'],
                        'batch_id' => isset($line['batch_id']) && $line['batch_id'] !== '' ? (string) $line['batch_id'] : null,
                        'bin_id' => isset($line['bin_id']) && $line['bin_id'] !== '' ? (string) $line['bin_id'] : null,
                        'destination_bin_id' => isset($line['destination_bin_id']) && $line['destination_bin_id'] !== '' ? (string) $line['destination_bin_id'] : null,
                        'requested_qty' => number_format((float) $line['requested_qty'], 4, '.', ''),
                        'dispatched_qty' => '0.0000',
                        'received_qty' => '0.0000',
                        'unit_cost_snapshot' => number_format($unitCost, 4, '.', ''),
                        'notes' => $line['notes'] ?? null,
                    ]);
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $originBranch->id,
                    actorId: $actor->id,
                    eventType: 'BRANCH_TRANSFER_CREATED',
                    targetType: 'branch_transfer',
                    targetId: $transfer->id,
                    auditMetadata: [
                        'transfer_number' => $transfer->transfer_number,
                        'transfer_scope' => $scope,
                        'destination_branch_id' => $destBranch->id,
                    ],
                    ipAddress: $ipAddress,
                );

                $loaded = $transfer->load(['originBranch', 'destinationBranch', 'lines.product']);

                if ($requiresApproval) {
                    $estimatedValue = $loaded->lines->sum(
                        static fn (BranchTransferLine $l): float => (float) $l->requested_qty * (float) $l->unit_cost_snapshot,
                    );
                    $approval = $this->approvalWorkflow->submit($tenant, $actor, $originBranch, [
                        'subject_type' => 'BRANCH_TRANSFER',
                        'subject_id' => $loaded->id,
                        'subject_reference' => $loaded->transfer_number,
                        'subject_summary' => sprintf(
                            'Branch Transfer %s (%s -> %s, scope: %s)',
                            $loaded->transfer_number,
                            $originBranch->name,
                            $destBranch->name,
                            $scope,
                        ),
                        'amount' => round($estimatedValue, 2),
                    ], $ipAddress);

                    if (! $approval['ok']) {
                        $failedApproval = $approval;
                        throw new \RuntimeException('__APPROVAL_SUBMISSION_FAILED__');
                    }
                }

                return $loaded;
            });
        } catch (\RuntimeException $e) {
            if ($e->getMessage() === '__APPROVAL_SUBMISSION_FAILED__' && $failedApproval !== null) {
                return $failedApproval;
            }

            throw $e;
        }

        return ['ok' => true, 'transfer' => $transfer->fresh(['originBranch', 'destinationBranch', 'lines.product'])];
    }
}
