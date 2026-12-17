<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\BranchTransfer;
use App\Models\Tenant;
use App\Models\User;
use Symfony\Component\HttpFoundation\Response;

/**
 * Generates a Draft Branch Transfer from a surplus source branch to a low-stock destination branch.
 */
final class CreateDraftTransferFromReorderAction
{
    public function __construct(
        private readonly CreateBranchTransferAction $createTransfer,
    ) {}

    /**
     * @param  array{
     *   source_branch_id: string,
     *   notes?: ?string,
     *   items: list<array{product_id: string, qty: float|int|string}>
     * }  $data
     * @return array{ok: true, transfer: BranchTransfer}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(Tenant $tenant, Branch $destinationBranch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $sourceBranch = Branch::query()
            ->where('tenant_id', $tenant->id)
            ->find($data['source_branch_id']);

        if (! $sourceBranch instanceof Branch) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'SOURCE_BRANCH_NOT_FOUND',
                'message' => 'Source branch was not found in this workspace.',
            ];
        }

        if ($sourceBranch->id === $destinationBranch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SAME_BRANCH_TRANSFER_INVALID',
                'message' => 'Source and destination branches must be different.',
            ];
        }

        $isCrossUnit = $sourceBranch->business_unit_id !== $destinationBranch->business_unit_id;
        $scope = $isCrossUnit ? 'INTER_UNIT_REQUISITION' : 'INTERNAL_UNIT';

        $lines = array_map(static fn (array $item): array => [
            'product_id' => (string) $item['product_id'],
            'requested_qty' => round((float) $item['qty'], 4),
            'notes' => 'Replenishment request from '.$destinationBranch->name,
        ], $data['items']);

        return $this->createTransfer->execute($tenant, $sourceBranch, $actor, [
            'destination_branch_id' => $destinationBranch->id,
            'transfer_scope' => $scope,
            'submit_for_approval' => false,
            'notes' => $data['notes'] ?? 'Generated from Inventory Reorder Workbench for '.$destinationBranch->name,
            'lines' => $lines,
        ], $ipAddress);
    }
}
