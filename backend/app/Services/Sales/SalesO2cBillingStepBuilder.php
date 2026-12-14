<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\ApprovalItem;
use App\Models\CreditNote;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Builds Sales Invoice, AR Settlement, and standalone Sales Invoice trace payloads for Sales O2C flows.
 */
final class SalesO2cBillingStepBuilder
{
    public function __construct(
        private readonly SalesDocumentTraceSupport $support,
    ) {}

    /**
     * @return array{0: array<string, mixed>, 1: Collection<int, SalesInvoice>}
     */
    public function buildInvoiceStep(
        SalesOrder $so,
        bool $isCurrentStage,
        string $currentDocumentId,
        ?SalesInvoice $focusedInvoice = null,
        ?User $actor = null,
        ?Tenant $tenant = null,
    ): array {
        /** @var Collection<int, SalesInvoice> $allInvoices */
        $allInvoices = $so->salesInvoices;
        $activeInvoices = $allInvoices->filter(
            static fn (SalesInvoice $inv): bool => ! in_array($inv->status, ['VOIDED', 'CANCELLED'], true),
        )->values();
        $issuedInvoices = $activeInvoices->filter(
            static fn (SalesInvoice $inv): bool => in_array($inv->status, ['ISSUED', 'PARTIALLY_PAID', 'PAID'], true),
        )->values();

        $soTotal = (float) $so->total_amount;
        $issuedTotal = (float) $issuedInvoices->sum('total_amount');

        if ($activeInvoices->isEmpty()) {
            $status = $this->support->isTerminalSo($so) ? 'cancelled' : 'pending';
            $statusLabel = $this->support->isTerminalSo($so) ? $this->support->statusLabel($so->status) : 'Not Invoiced';
        } elseif ($issuedInvoices->isEmpty()) {
            $status = 'active';
            $statusLabel = 'Draft';
        } elseif (($issuedTotal + 0.01) < $soTotal && ! in_array($so->status, ['INVOICED', 'PARTIALLY_PAID', 'PAID'], true)) {
            $status = 'partial';
            $statusLabel = 'Partially Invoiced';
        } else {
            $status = 'completed';
            $statusLabel = 'Issued';
        }

        $latestInvoice = $activeInvoices->last() ?? $focusedInvoice;
        $invoiceable = in_array($so->status, ['CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED'], true);

        $metricText = match ($status) {
            'completed' => sprintf('%d %s · %s', $issuedInvoices->count(), $issuedInvoices->count() === 1 ? 'invoice' : 'invoices', $this->support->idr($issuedTotal)),
            'partial' => sprintf('%s of %s invoiced', $this->support->idr($issuedTotal), $this->support->idr($soTotal)),
            'active' => sprintf('%d draft %s', $activeInvoices->count(), $activeInvoices->count() === 1 ? 'invoice' : 'invoices'),
            'cancelled' => 'Not invoiced',
            default => 'Awaiting invoice issuance',
        };

        $explainer = match ($status) {
            'completed' => sprintf('Sales billing is issued for %s.', $this->support->idr($issuedTotal)),
            'partial' => sprintf('Issued invoices total %s of %s Sales Order value.', $this->support->idr($issuedTotal), $this->support->idr($soTotal)),
            'active' => 'Draft Sales Invoice exists and is awaiting issuance.',
            'cancelled' => sprintf('Sales invoicing was %s along with %s.', strtolower($statusLabel), $so->so_number),
            default => $invoiceable
                ? 'Issue a Sales Invoice to recognize revenue and start Accounts Receivable collection.'
                : 'Invoicing unlocks once the Sales Order is confirmed.',
        };

        $visibleInvoices = $activeInvoices;
        if ($focusedInvoice instanceof SalesInvoice && in_array($focusedInvoice->status, ['VOIDED', 'CANCELLED'], true)) {
            $visibleInvoices = $visibleInvoices->push($focusedInvoice)->unique('id')->values();
        }

        $canCreateInvoice = $this->support->canOffer($actor, ['sales.create_invoice'], true);
        $nextAction = ($invoiceable && $canCreateInvoice && in_array($status, ['pending', 'partial'], true))
            ? ['label' => 'Create Invoice', 'href' => '/sales/invoices/create?so_id='.$so->id]
            : null;

        $step = [
            'key' => 'invoice',
            'icon_key' => 'receipt',
            'label' => 'Sales Invoice',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $latestInvoice?->created_at?->toIso8601String(),
            'actor_name' => $latestInvoice?->creator?->full_name,
            'actor_avatar_data_url' => $latestInvoice?->creator?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $this->support->mapInvoiceDocuments($visibleInvoices, $actor, $currentDocumentId),
            'next_action' => $nextAction,
        ];

        $resolver = $this->support->stageResolver();
        $responsibility = ($tenant instanceof Tenant && $resolver !== null)
            ? $resolver->resolveInvoiceStage($tenant, $so, $status, $actor)
            : null;

        return [
            $this->support->attachStageMetadata($step, $tenant, 'SALES_ORDER', $so->id, 'invoice', $actor, $responsibility),
            $issuedInvoices,
        ];
    }

    /**
     * @param  Collection<int, SalesInvoice>  $issuedInvoices
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    public function buildArStep(
        SalesOrder $so,
        Collection $issuedInvoices,
        string $currentStageKey,
        string $currentDocumentId,
        ?SalesInvoice $focusedInvoice = null,
        ?User $actor = null,
        ?Tenant $tenant = null,
        array $activeApprovals = [],
    ): array {
        $metrics = $this->support->computeArMetrics($issuedInvoices, $this->support->isTerminalSo($so), $so->status);
        $hasIssued = $issuedInvoices->isNotEmpty();

        $latestVerified = $issuedInvoices
            ->filter(static fn (SalesInvoice $inv): bool => $inv->ar_verified_at !== null)
            ->sortBy('ar_verified_at')
            ->last();

        /** @var Collection<int, CreditNote> $linkedCreditNotes */
        $linkedCreditNotes = $issuedInvoices->flatMap(static fn (SalesInvoice $inv): Collection => $inv->creditNotes);
        $openInvoices = $issuedInvoices->filter(
            static fn (SalesInvoice $inv): bool => in_array($inv->status, ['ISSUED', 'PARTIALLY_PAID'], true)
                && max(0.0, round((float) $inv->total_amount - (float) $inv->paid_amount - (float) $inv->credited_amount, 2)) > 0.01,
        )->values();

        $canonicalOpen = $this->support->stageResolver()?->pickCanonicalInvoice($openInvoices, $focusedInvoice) ?? $openInvoices->first();
        $canVerifyAr = $this->support->canOffer($actor, ['sales.verify_ar', 'approvals.approve_level1'], false);
        $nextAction = ($canonicalOpen instanceof SalesInvoice && $canVerifyAr && $currentStageKey !== 'invoice')
            ? ['label' => 'Verify AR on Invoice', 'href' => '/sales/invoices/'.$canonicalOpen->id]
            : null;

        $metricText = match ($metrics['status']) {
            'completed' => sprintf('%s settled', $this->support->idr($metrics['settled'])),
            'partial' => sprintf('%s / %s settled', $this->support->idr($metrics['settled']), $this->support->idr($metrics['total'])),
            'cancelled' => 'No open AR',
            default => $hasIssued ? sprintf('%s open AR', $this->support->idr($metrics['open_balance'])) : 'No open AR yet',
        };
        $explainer = match ($metrics['status']) {
            'completed' => sprintf('All issued invoices for %s have been settled in full.', $so->so_number),
            'partial' => sprintf('%s settled (%s remaining open AR balance).', $this->support->idr($metrics['settled']), $this->support->idr($metrics['open_balance'])),
            'cancelled' => sprintf('Accounts Receivable settlement was %s along with %s.', strtolower($metrics['status_label']), $so->so_number),
            default => $hasIssued ? sprintf('%s is awaiting Accounts Receivable verification.', $this->support->idr($metrics['open_balance'])) : 'AR verification unlocks after a Sales Invoice is issued.',
        };

        return $this->assembleArStep(
            $metrics, $latestVerified, $metricText, $explainer,
            $this->support->mapActiveCreditNoteDocuments($linkedCreditNotes, $currentDocumentId),
            $nextAction, $tenant, $canonicalOpen, $actor, $activeApprovals,
        );
    }

    /** @return array<string, mixed> */
    public function buildStandaloneInvoiceTrace(SalesInvoice $invoice, ?User $actor = null, ?Tenant $tenant = null): array
    {
        $invoice->loadMissing([
            'creator:id,full_name,avatar_data_url',
            'verifier:id,full_name,avatar_data_url',
            'creditNotes:id,sales_invoice_id,cn_number,status,total_amount,created_at',
        ]);

        $tenant = $this->support->resolveTraceTenant($tenant, $invoice->tenant_id, $invoice->exists);
        $activeApprovals = $this->support->loadActiveApprovals($tenant, [$invoice->id]);

        $invStatus = match (true) {
            in_array($invoice->status, ['ISSUED', 'PARTIALLY_PAID', 'PAID'], true) => 'completed',
            in_array($invoice->status, ['VOIDED', 'CANCELLED'], true) => 'cancelled',
            default => 'active',
        };

        $invoiceStep = [
            'key' => 'invoice',
            'icon_key' => 'receipt',
            'label' => 'Sales Invoice',
            'status' => $invStatus,
            'status_label' => $this->support->statusLabel($invoice->status),
            'timestamp' => $invoice->created_at?->toIso8601String(),
            'actor_name' => $invoice->creator?->full_name,
            'actor_avatar_data_url' => $invoice->creator?->avatar_data_url,
            'metric_text' => $this->support->idr((float) $invoice->total_amount),
            'explainer_text' => sprintf('%s is a direct Sales Invoice (%s).', $invoice->invoice_number, strtolower($this->support->statusLabel($invoice->status))),
            'is_current_stage' => true,
            'documents' => $this->support->mapInvoiceDocuments(new Collection([$invoice]), $actor, $invoice->id, true),
            'next_action' => null,
        ];

        $isIssued = in_array($invoice->status, ['ISSUED', 'PARTIALLY_PAID', 'PAID'], true);
        $metrics = $this->support->computeArMetrics($isIssued ? new Collection([$invoice]) : new Collection, false, null);

        $metricText = match ($metrics['status']) {
            'completed' => sprintf('%s settled', $this->support->idr($metrics['settled'])),
            'partial' => sprintf('%s / %s settled', $this->support->idr($metrics['settled']), $this->support->idr($metrics['total'])),
            default => $isIssued ? sprintf('%s open AR', $this->support->idr($metrics['open_balance'])) : 'Awaiting issuance',
        };
        $explainer = match ($metrics['status']) {
            'completed' => sprintf('%s has been settled in full.', $invoice->invoice_number),
            'partial' => sprintf('%s settled with %s remaining.', $this->support->idr($metrics['settled']), $this->support->idr($metrics['open_balance'])),
            default => $isIssued ? 'Awaiting Accounts Receivable verification.' : 'AR verification unlocks once the Sales Invoice is issued.',
        };
        $arStep = $this->assembleArStep(
            $metrics, $invoice, $metricText, $explainer,
            $this->support->mapActiveCreditNoteDocuments($invoice->creditNotes),
            null, $tenant, ($isIssued && $metrics['open_balance'] > 0.01) ? $invoice : null, $actor, $activeApprovals,
        );

        $steps = [$invoiceStep, $arStep];

        return [
            'flow_key' => 'sales_o2c',
            'flow_variant' => 'standalone',
            'current_stage_key' => 'invoice',
            'current_document_id' => $invoice->id,
            'progress_percent' => $this->support->progressPercent($steps),
            'summary_text' => 'Direct Sales Invoice without a linked Sales Order.',
            'sla' => $this->support->resolveSla($invoice->tenant_id, ['AR_VERIFICATION'], $invoice->id, $tenant?->default_timezone),
            'steps' => $steps,
        ];
    }

    /**
     * @param  array{status: string, status_label: string, total: float, settled: float, open_balance: float}  $metrics
     * @param  list<array<string, mixed>>  $documents
     * @param  array<string, mixed>|null  $nextAction
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    private function assembleArStep(
        array $metrics,
        ?SalesInvoice $verifiedSource,
        string $metricText,
        string $explainer,
        array $documents,
        ?array $nextAction,
        ?Tenant $tenant,
        ?SalesInvoice $openInvoice,
        ?User $actor,
        array $activeApprovals,
    ): array {
        $step = [
            'key' => 'ar_settlement',
            'icon_key' => 'wallet',
            'label' => 'AR Settlement',
            'status' => $metrics['status'],
            'status_label' => $metrics['status_label'],
            'timestamp' => $verifiedSource?->ar_verified_at?->toIso8601String(),
            'actor_name' => $verifiedSource?->verifier?->full_name,
            'actor_avatar_data_url' => $verifiedSource?->verifier?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => false,
            'documents' => $documents,
            'next_action' => $nextAction,
        ];

        $resolver = $this->support->stageResolver();
        if (! $tenant instanceof Tenant || $resolver === null || ! $openInvoice instanceof SalesInvoice) {
            return $step;
        }

        $resolvedAr = $resolver->resolveArStage($tenant, $openInvoice, $actor, $activeApprovals);

        return $this->support->attachStageMetadata(
            $step,
            $tenant,
            $resolvedAr['document_type'] ?? 'SALES_INVOICE',
            $resolvedAr['document_id'] ?? $openInvoice->id,
            'ar_settlement',
            $actor,
            $resolvedAr['responsibility'] ?? null,
        );
    }
}
