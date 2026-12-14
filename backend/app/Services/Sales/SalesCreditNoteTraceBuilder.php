<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\ApprovalItem;
use App\Models\CreditNote;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;

/**
 * Builds the 3-to-4-step document lifecycle trace payload for a Sales Credit Note.
 */
final class SalesCreditNoteTraceBuilder
{
    public function __construct(
        private readonly SalesDocumentTraceSupport $support,
    ) {}

    /** @return array<string, mixed> */
    public function build(CreditNote $cn, ?User $actor = null, ?Tenant $tenant = null): array
    {
        $resolvedActor = $this->support->resolveActorUser($actor);

        $cn->loadMissing([
            'creator:id,full_name,avatar_data_url',
            'approver:id,full_name,avatar_data_url',
            'returnReceiver:id,full_name,avatar_data_url',
            'poster:id,full_name,avatar_data_url',
            'lines:id,credit_note_id,return_condition,qty',
            'salesInvoice:id,invoice_number,status,total_amount,created_at',
        ]);

        $tenant = $this->support->resolveTraceTenant($tenant, $cn->tenant_id, $cn->exists);
        $activeApprovals = $this->support->loadActiveApprovals($tenant, [$cn->id]);
        $resolver = $this->support->stageResolver();

        $needsPhysicalReceipt = $resolver !== null
            ? $resolver->needsPhysicalReceipt($cn)
            : $cn->lines->contains(static fn ($line): bool => in_array((string) $line->return_condition, ['AVAILABLE', 'DAMAGED_QUARANTINE'], true));

        $isTerminalCn = in_array($cn->status, ['REJECTED', 'CANCELLED'], true);
        $terminalCnLabel = $this->support->statusLabel($cn->status);

        $sourceInvoiceStep = $this->buildSourceInvoiceStep($cn, $resolvedActor);
        [$cnApprovalStep, $approvalIsCurrent] = $this->buildApprovalStep($cn, $tenant, $resolvedActor, $activeApprovals);

        $steps = [$sourceInvoiceStep, $cnApprovalStep];
        $currentStageKey = $approvalIsCurrent ? 'cn_approval' : 'cn_posting';

        if ($needsPhysicalReceipt) {
            [$returnStep, $returnActive] = $this->buildReturnReceiptStep($cn, $tenant, $resolvedActor, $isTerminalCn, $terminalCnLabel);
            if ($returnActive) {
                $currentStageKey = 'return_receipt';
            }
            $steps[] = $returnStep;
        }

        $postingReady = ! $isTerminalCn && $cn->status === 'APPROVED' && (! $needsPhysicalReceipt || $cn->return_received_at !== null);
        if ($cn->status === 'POSTED' || $postingReady) {
            $currentStageKey = 'cn_posting';
        }
        $steps[] = $this->buildPostingStep(
            $cn,
            $tenant,
            $resolvedActor,
            $isTerminalCn,
            $terminalCnLabel,
            $postingReady,
            $needsPhysicalReceipt,
            $currentStageKey === 'cn_posting',
        );

        return [
            'flow_key' => 'sales_credit_note',
            'flow_variant' => $needsPhysicalReceipt ? 'standard' : 'price_adjustment',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $cn->id,
            'progress_percent' => $this->support->progressPercent($steps),
            'summary_text' => sprintf(
                '%s · %s · %s',
                $cn->cn_number,
                $this->support->statusLabel($cn->status),
                $this->support->idr((float) $cn->total_amount),
            ),
            'sla' => $this->support->resolveSla($cn->tenant_id, ['CREDIT_NOTE'], $cn->id, $tenant?->default_timezone),
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    private function buildSourceInvoiceStep(CreditNote $cn, ?User $actor): array
    {
        $invoice = $cn->salesInvoice;

        return [
            'key' => 'source_invoice',
            'icon_key' => 'receipt',
            'label' => 'Source Invoice',
            'status' => 'completed',
            'status_label' => $invoice instanceof SalesInvoice ? $this->support->statusLabel($invoice->status) : 'Linked',
            'timestamp' => $invoice?->created_at?->toIso8601String(),
            'actor_name' => null,
            'metric_text' => $invoice instanceof SalesInvoice ? $this->support->idr((float) $invoice->total_amount) : null,
            'explainer_text' => $invoice instanceof SalesInvoice
                ? sprintf('Credit Note %s references Sales Invoice %s.', $cn->cn_number, $invoice->invoice_number)
                : sprintf('Credit Note %s is linked to a source Sales Invoice.', $cn->cn_number),
            'is_current_stage' => false,
            'documents' => $invoice instanceof SalesInvoice ? [[
                'id' => $invoice->id,
                'number' => $invoice->invoice_number,
                'status' => $invoice->status,
                'href' => $this->support->canViewSalesInvoices($actor) ? '/sales/invoices/'.$invoice->id : null,
                'is_current' => false,
                'meta' => $this->support->shortDate($invoice->created_at),
            ]] : [],
            'next_action' => null,
        ];
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array{0: array<string, mixed>, 1: bool}
     */
    private function buildApprovalStep(CreditNote $cn, ?Tenant $tenant, ?User $actor, array $activeApprovals): array
    {
        $approvalStatus = match ($cn->status) {
            'APPROVED', 'POSTED' => 'completed',
            'REJECTED', 'CANCELLED' => 'cancelled',
            default => 'active',
        };
        $approvalIsCurrent = in_array($cn->status, ['DRAFT', 'PENDING_APPROVAL', 'REJECTED', 'CANCELLED'], true);

        $step = [
            'key' => 'cn_approval',
            'icon_key' => 'file-text',
            'label' => 'Credit Note Approval',
            'status' => $approvalStatus,
            'status_label' => $this->support->statusLabel($cn->status),
            'timestamp' => $cn->created_at?->toIso8601String(),
            'actor_name' => $cn->approver?->full_name ?? $cn->creator?->full_name,
            'actor_avatar_data_url' => ($cn->approver ?? $cn->creator)?->avatar_data_url,
            'metric_text' => sprintf('%d %s · %s', $cn->lines->count(), $cn->lines->count() === 1 ? 'line' : 'lines', $this->support->idr((float) $cn->total_amount)),
            'explainer_text' => match ($approvalStatus) {
                'completed' => sprintf('%s has been approved for return processing.', $cn->cn_number),
                'cancelled' => sprintf('%s was %s and will not proceed further.', $cn->cn_number, strtolower($this->support->statusLabel($cn->status))),
                default => $cn->status === 'PENDING_APPROVAL'
                    ? sprintf('%s is awaiting management approval.', $cn->cn_number)
                    : sprintf('%s is in draft. Submit for approval to continue.', $cn->cn_number),
            },
            'is_current_stage' => $approvalIsCurrent,
            'documents' => [[
                'id' => $cn->id,
                'number' => $cn->cn_number,
                'status' => $cn->status,
                'href' => '/sales/credit-notes/'.$cn->id,
                'is_current' => true,
                'meta' => $this->support->shortDate($cn->created_at),
            ]],
            'next_action' => null,
        ];

        $resolver = $this->support->stageResolver();
        $responsibility = ($tenant instanceof Tenant && $resolver !== null)
            ? $resolver->resolveCnApprovalStage($tenant, $cn, $actor, $activeApprovals)
            : null;

        return [
            $this->support->attachStageMetadata($step, $tenant, 'CREDIT_NOTE', $cn->id, 'cn_approval', $actor, $responsibility),
            $approvalIsCurrent,
        ];
    }

    /** @return array{0: array<string, mixed>, 1: bool} */
    private function buildReturnReceiptStep(
        CreditNote $cn,
        ?Tenant $tenant,
        ?User $actor,
        bool $isTerminalCn,
        string $terminalCnLabel,
    ): array {
        $returnReceived = ! $isTerminalCn && ($cn->status === 'POSTED' || ($cn->status === 'APPROVED' && $cn->return_received_at !== null));
        $returnActive = ! $isTerminalCn && $cn->status === 'APPROVED' && $cn->return_received_at === null;
        $returnStatus = match (true) {
            $isTerminalCn => 'cancelled',
            $returnReceived => 'completed',
            $returnActive => 'active',
            default => 'pending',
        };

        $canReceiveReturn = $this->support->canOffer($actor, ['inventory.receive_stock'], true);
        $step = [
            'key' => 'return_receipt',
            'icon_key' => 'package',
            'label' => 'Return Goods Receipt',
            'status' => $returnStatus,
            'status_label' => match ($returnStatus) {
                'cancelled' => $terminalCnLabel,
                'completed' => 'Received',
                'active' => 'Awaiting Receipt',
                default => 'Pending',
            },
            'timestamp' => $cn->return_received_at?->toIso8601String(),
            'actor_name' => $cn->returnReceiver?->full_name,
            'actor_avatar_data_url' => $cn->returnReceiver?->avatar_data_url,
            'metric_text' => sprintf('%s qty returned', $this->support->qty((float) $cn->lines->sum('qty'))),
            'explainer_text' => match ($returnStatus) {
                'cancelled' => sprintf('Warehouse return receipt was %s along with %s.', strtolower($terminalCnLabel), $cn->cn_number),
                'completed' => 'Returned goods have been inspected and received by Warehouse.',
                'active' => 'Credit Note is approved. Warehouse must receive physical returned goods before Finance posting.',
                default => 'Warehouse return receipt unlocks after Credit Note approval.',
            },
            'is_current_stage' => $returnActive,
            'documents' => [],
            'next_action' => ($returnActive && $canReceiveReturn) ? [
                'label' => 'Open Warehouse Movements',
                'href' => '/inventory/movements',
            ] : null,
        ];

        $resolver = $this->support->stageResolver();
        $responsibility = ($tenant instanceof Tenant && $resolver !== null)
            ? $resolver->resolveCnReturnReceiptStage($tenant, $cn, $actor)
            : null;

        return [
            $this->support->attachStageMetadata($step, $tenant, 'CREDIT_NOTE', $cn->id, 'return_receipt', $actor, $responsibility),
            $returnActive,
        ];
    }

    /** @return array<string, mixed> */
    private function buildPostingStep(
        CreditNote $cn,
        ?Tenant $tenant,
        ?User $actor,
        bool $isTerminalCn,
        string $terminalCnLabel,
        bool $postingReady,
        bool $needsPhysicalReceipt,
        bool $isCurrentStage,
    ): array {
        $postingStatus = match (true) {
            $isTerminalCn => 'cancelled',
            $cn->status === 'POSTED' => 'completed',
            $postingReady => 'active',
            default => 'pending',
        };

        $step = [
            'key' => 'cn_posting',
            'icon_key' => 'wallet',
            'label' => 'Finance Posting',
            'status' => $postingStatus,
            'status_label' => match ($postingStatus) {
                'cancelled' => $terminalCnLabel,
                'completed' => 'Posted',
                'active' => 'Ready to Post',
                default => 'Pending',
            },
            'timestamp' => $cn->posted_at?->toIso8601String(),
            'actor_name' => $cn->poster?->full_name,
            'actor_avatar_data_url' => $cn->poster?->avatar_data_url,
            'metric_text' => $this->support->idr((float) $cn->total_amount),
            'explainer_text' => match ($postingStatus) {
                'cancelled' => sprintf('Finance posting was %s along with %s.', strtolower($terminalCnLabel), $cn->cn_number),
                'completed' => sprintf('Reversal journal entry for %s has been posted to Finance.', $cn->cn_number),
                'active' => 'Ready for Finance to post the AR reversal journal entry.',
                default => $needsPhysicalReceipt
                    ? 'Finance posting unlocks after Warehouse receives the returned goods.'
                    : 'Finance posting unlocks after Credit Note approval.',
            },
            'is_current_stage' => $isCurrentStage,
            'documents' => [],
            'next_action' => null,
        ];

        $resolver = $this->support->stageResolver();
        $responsibility = ($tenant instanceof Tenant && $resolver !== null)
            ? $resolver->resolveCnPostingStage($tenant, $cn, $actor)
            : null;

        return $this->support->attachStageMetadata($step, $tenant, 'CREDIT_NOTE', $cn->id, 'cn_posting', $actor, $responsibility);
    }
}
