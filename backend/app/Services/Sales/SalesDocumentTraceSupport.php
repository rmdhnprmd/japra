<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\ApprovalItem;
use App\Models\CreditNote;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;
use App\Services\Shared\Documents\DocumentResponsibilityResult;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * Shared trace formatting, RBAC visibility, SLA/reminder attachment, and step helpers for Sales trace builders.
 */
final class SalesDocumentTraceSupport extends AbstractDocumentTraceService
{
    /** @var array<string, Tenant> */
    private array $tenantCache = [];

    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        private readonly ?SalesStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    public function stageResolver(): ?SalesStageResponsibilityResolver
    {
        return $this->stageResponsibilityResolver;
    }

    public function resolveActorUser(?User $actor): ?User
    {
        return $this->resolveActor($actor);
    }

    /** Reuses controller-provided Tenant to avoid duplicate Tenant queries. */
    public function resolveTraceTenant(?Tenant $tenant, ?string $tenantId, bool $exists): ?Tenant
    {
        if ($tenant instanceof Tenant) {
            return $this->tenantCache[$tenant->id] = $tenant;
        }

        if (! $exists || $tenantId === null || $tenantId === '') {
            return null;
        }

        return $this->tenantCache[$tenantId] ??= $this->resolveTenantModel($tenantId);
    }

    /**
     * @param  list<string>  $subjectIds
     * @return array<string, ApprovalItem>
     */
    public function loadActiveApprovals(?Tenant $tenant, array $subjectIds): array
    {
        if (! $tenant instanceof Tenant || $this->stageResponsibilityResolver === null) {
            return [];
        }

        return $this->stageResponsibilityResolver->loadActiveApprovals($tenant->id, $subjectIds);
    }

    /**
     * @param  list<string>  $requiredPermissions
     */
    public function canOffer(?User $actor, array $requiredPermissions, bool $isMutation = false): bool
    {
        return $this->canOfferAction($actor, $requiredPermissions, $isMutation);
    }

    /** Mirrors frontend `sales-invoices` SoD visibility so Sales Staff never receives restricted deep links. */
    public function canViewSalesInvoices(?User $actor): bool
    {
        if (! $actor instanceof User) {
            return true;
        }

        if ($actor->isTenantAdmin() || $this->canOfferAction($actor, ['sales.create_invoice', 'sales.verify_ar'], false)) {
            return true;
        }

        $isBranchManager = $actor->roles->contains(
            static fn ($role): bool => strtoupper((string) ($role->base_built_in_code ?: $role->code)) === 'BRANCH_MANAGER',
        );

        return $isBranchManager && $this->canOfferAction($actor, ['sales.view'], false);
    }

    /**
     * @param  array<string, mixed>  $step
     * @return array<string, mixed>
     */
    public function attachStageMetadata(
        array $step,
        ?Tenant $tenant,
        string $documentType,
        string $documentId,
        string $stageKey,
        ?User $viewer,
        ?DocumentResponsibilityResult $responsibility,
    ): array {
        return $this->attachResponsibilityAndReminder($step, $tenant, $documentType, $documentId, $stageKey, $viewer, $responsibility);
    }

    /**
     * @param  list<string>  $subjectTypes
     * @return array<string, mixed>|null
     */
    public function resolveSla(
        ?string $tenantId,
        array $subjectTypes,
        ?string $subjectId,
        ?string $fallbackTimezone = null,
    ): ?array {
        return $this->resolveDocumentSla($tenantId, $subjectTypes, $subjectId, $fallbackTimezone);
    }

    /**
     * @param  list<array<string, mixed>>  $steps
     */
    public function progressPercent(array $steps): int
    {
        return $this->computeProgressPercent($steps);
    }

    public function statusLabel(?string $status): string
    {
        return $this->humanizeStatus($status);
    }

    public function shortDate(?CarbonInterface $date, ?string $timezone = null): ?string
    {
        return $this->formatShortDate($date, $timezone);
    }

    public function idr(float $amount): string
    {
        return $this->formatIdr($amount);
    }

    public function qty(float $qty): string
    {
        return $this->formatQty($qty);
    }

    public function isTerminalSo(SalesOrder $so): bool
    {
        return in_array($so->status, ['CANCELLED', 'REJECTED'], true);
    }

    /** @return array<string, mixed> */
    public function makePlaceholderStep(
        string $key,
        string $iconKey,
        string $label,
        string $status,
        string $statusLabel,
        ?string $metricText,
        string $explainer,
    ): array {
        return [
            'key' => $key,
            'icon_key' => $iconKey,
            'label' => $label,
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => null,
            'actor_name' => null,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => false,
            'documents' => [],
            'next_action' => null,
        ];
    }

    /**
     * @param  Collection<int, CreditNote>  $creditNotes
     * @return list<array<string, mixed>>
     */
    public function mapActiveCreditNoteDocuments(Collection $creditNotes, string $currentDocumentId = ''): array
    {
        return $creditNotes
            ->filter(static fn (CreditNote $cn): bool => ! in_array($cn->status, ['CANCELLED', 'REJECTED'], true))
            ->unique('id')
            ->values()
            ->map(fn (CreditNote $cn): array => [
                'id' => $cn->id,
                'number' => $cn->cn_number,
                'status' => $cn->status,
                'href' => '/sales/credit-notes/'.$cn->id,
                'is_current' => $currentDocumentId === $cn->id,
                'meta' => $this->humanizeStatus($cn->status),
            ])
            ->values()
            ->all();
    }

    /**
     * @param  Collection<int, SalesInvoice>  $invoices
     * @return list<array<string, mixed>>
     */
    public function mapInvoiceDocuments(
        Collection $invoices,
        ?User $actor,
        string $currentDocumentId,
        bool $shortDateMeta = false,
    ): array {
        $canView = $this->canViewSalesInvoices($actor);

        return $invoices->map(fn (SalesInvoice $inv): array => [
            'id' => $inv->id,
            'number' => $inv->invoice_number,
            'status' => $inv->status,
            'href' => $canView ? '/sales/invoices/'.$inv->id : null,
            'is_current' => $currentDocumentId === $inv->id,
            'meta' => $shortDateMeta ? $this->shortDate($inv->created_at) : $this->humanizeStatus($inv->status),
        ])->values()->all();
    }

    /**
     * @param  Collection<int, SalesInvoice>  $issuedInvoices
     * @return array{status: string, status_label: string, total: float, settled: float, open_balance: float}
     */
    public function computeArMetrics(Collection $issuedInvoices, bool $isTerminalCancelled, ?string $terminalStatus): array
    {
        $totalAmount = (float) $issuedInvoices->sum('total_amount');
        $settledAmount = (float) $issuedInvoices->sum(
            static fn (SalesInvoice $inv): float => min(
                (float) $inv->total_amount,
                (float) $inv->paid_amount + (float) $inv->credited_amount,
            ),
        );
        $openBalance = max(0.0, round($totalAmount - $settledAmount, 2));

        if ($issuedInvoices->isNotEmpty() && $openBalance <= 0.01) {
            $status = 'completed';
            $statusLabel = 'Settled';
        } elseif ($issuedInvoices->isNotEmpty() && $settledAmount > 0.0) {
            $status = 'partial';
            $statusLabel = 'Partially Settled';
        } elseif ($isTerminalCancelled && $issuedInvoices->isEmpty()) {
            $status = 'cancelled';
            $statusLabel = $this->humanizeStatus($terminalStatus);
        } else {
            $status = 'pending';
            $statusLabel = $issuedInvoices->isNotEmpty() ? 'Awaiting AR Verification' : 'Unbilled';
        }

        return [
            'status' => $status,
            'status_label' => $statusLabel,
            'total' => $totalAmount,
            'settled' => $settledAmount,
            'open_balance' => $openBalance,
        ];
    }
}
