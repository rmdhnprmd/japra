<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\Branch;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Shared\Documents\DocumentReminderTarget;
use App\Services\Shared\Documents\DocumentReminderTargetResult;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves actionable reminder targets for Sales Order stages (SO, Delivery, Invoice).
 */
final class SalesOrderReminderTargetResolver
{
    public function __construct(
        private readonly SalesStageResponsibilityResolver $stageResolver,
    ) {}

    /**
     * Resolve reminder target and responsible role for a Sales Order stage.
     */
    public function resolve(
        Tenant $tenant,
        User $actor,
        ?Branch $branch,
        string $soId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $so = SalesOrder::query()
            ->with([
                'lines:id,sales_order_id,ordered_qty,delivered_qty',
                'deliveryOrders:id,sales_order_id,status',
                'salesInvoices:id,sales_order_id,status,total_amount',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->find($soId);

        if (! $so instanceof SalesOrder) {
            return DocumentReminderTargetResult::failure(
                Response::HTTP_NOT_FOUND,
                'DOCUMENT_NOT_FOUND',
                'Sales Order was not found.',
            );
        }

        if (! in_array($stageKey, ['so', 'delivery', 'invoice'], true)) {
            return DocumentReminderTargetResult::failure(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'INVALID_STAGE_KEY',
                'Invalid stage key for Sales Order reminder.',
            );
        }

        $responsibility = match ($stageKey) {
            'so' => $this->stageResolver->resolveSoStage(
                $tenant,
                $so,
                $actor,
                $this->stageResolver->loadActiveApprovals($tenant->id, [$so->id]),
            ),
            'delivery' => $this->stageResolver->resolveDeliveryStage(
                $tenant,
                $so,
                $this->computeDeliveryStageStatus($so),
                $actor,
            ),
            'invoice' => $this->stageResolver->resolveInvoiceStage(
                $tenant,
                $so,
                $this->computeInvoiceStageStatus($so),
                $actor,
            ),
        };

        if ($responsibility === null) {
            $message = match ($stageKey) {
                'so' => 'This Sales Order stage is no longer awaiting action.',
                'delivery' => 'Warehouse dispatch is not currently awaiting action for this Sales Order.',
                'invoice' => 'Invoicing is not currently awaiting action for this Sales Order.',
            };

            return DocumentReminderTargetResult::failure(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'STAGE_NOT_ACTIONABLE',
                $message,
            );
        }

        return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
            documentType: 'SALES_ORDER',
            documentId: $so->id,
            documentNumber: $so->so_number,
            stageKey: $stageKey,
            actionLabel: $responsibility->actionLabel,
            branchId: $so->branch_id,
            actionUrl: '/sales/orders/'.$so->id,
            responsibility: $responsibility,
        ));
    }

    private function computeDeliveryStageStatus(SalesOrder $so): string
    {
        $postedDos = $so->deliveryOrders->filter(static fn ($d): bool => $d->status !== 'CANCELLED');
        $orderedQty = (float) $so->lines->sum('ordered_qty');
        $deliveredQty = (float) $so->lines->sum('delivered_qty');
        $remainingQty = max(0.0, round($orderedQty - $deliveredQty, 4));
        $isFullyDelivered = ($orderedQty > 0 && $remainingQty <= 0.0001)
            || (in_array($so->status, ['DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID'], true) && $postedDos->isNotEmpty());

        if ($postedDos->isNotEmpty() && $isFullyDelivered) {
            return 'completed';
        }

        if ($postedDos->isNotEmpty() || $deliveredQty > 0) {
            return 'partial';
        }

        return 'pending';
    }

    private function computeInvoiceStageStatus(SalesOrder $so): string
    {
        $activeInvoices = $so->salesInvoices->filter(
            static fn ($inv): bool => ! in_array($inv->status, ['VOIDED', 'CANCELLED'], true),
        );
        $issuedInvoices = $activeInvoices->filter(
            static fn ($inv): bool => in_array($inv->status, ['ISSUED', 'PARTIALLY_PAID', 'PAID'], true),
        );

        if ($activeInvoices->isEmpty()) {
            return 'pending';
        }

        if ($issuedInvoices->isEmpty()) {
            return 'active';
        }

        $issuedTotal = (float) $issuedInvoices->sum('total_amount');
        if (($issuedTotal + 0.01) < (float) $so->total_amount && ! in_array($so->status, ['INVOICED', 'PARTIALLY_PAID', 'PAID'], true)) {
            return 'partial';
        }

        return 'completed';
    }
}
