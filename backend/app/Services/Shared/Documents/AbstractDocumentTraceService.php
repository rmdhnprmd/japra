<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

use App\Models\ApprovalItem;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Rbac\PermissionCatalog;
use Carbon\CarbonInterface;

abstract class AbstractDocumentTraceService
{
    private ?DocumentSlaBuilder $slaBuilder = null;

    public function __construct(
        protected readonly ?OperationalAccessGuard $accessGuard = null,
        protected readonly ?DocumentReminderService $reminderService = null,
    ) {}

    protected function slaBuilder(): DocumentSlaBuilder
    {
        return $this->slaBuilder ??= new DocumentSlaBuilder;
    }

    /**
     * @return array<string, mixed>|null
     */
    protected function buildDocumentSla(?ApprovalItem $item, ?string $fallbackTimezone = null): ?array
    {
        if (! $item instanceof ApprovalItem) {
            return null;
        }

        return $this->slaBuilder()->fromApprovalItem($item, $fallbackTimezone);
    }

    /**
     * @param  list<string>  $subjectTypes
     * @return array<string, mixed>|null
     */
    protected function resolveDocumentSla(
        ?string $tenantId,
        array $subjectTypes,
        ?string $subjectId,
        ?string $fallbackTimezone = null,
    ): ?array {
        if ($tenantId === null || $tenantId === '' || $subjectId === null || $subjectId === '') {
            return null;
        }

        return $this->slaBuilder()->resolveForDocument($tenantId, $subjectTypes, $subjectId, $fallbackTimezone);
    }

    /**
     * @return array<string, mixed>|null
     */
    protected function resolveDocumentSlaByApprovalId(
        ?string $tenantId,
        ?string $approvalId,
        ?string $fallbackTimezone = null,
    ): ?array {
        if ($tenantId === null || $tenantId === '' || $approvalId === null || $approvalId === '') {
            return null;
        }

        return $this->slaBuilder()->resolveByApprovalId($tenantId, $approvalId, $fallbackTimezone);
    }

    protected function resolveActor(?User $actor): ?User
    {
        if ($actor instanceof User) {
            return $actor;
        }

        if ($this->accessGuard === null) {
            return null;
        }

        $authUser = auth()->user();

        return $authUser instanceof User ? $authUser : null;
    }

    /**
     * @param  list<string>  $requiredPermissions
     */
    protected function canOfferAction(?User $actor, array $requiredPermissions, bool $isMutation = false): bool
    {
        if (! $actor instanceof User) {
            return true;
        }

        if ($isMutation && $actor->isTenantAdmin() && $actor->acting_as_bm_branch_id === null) {
            return false;
        }

        if ($this->accessGuard !== null) {
            return $this->accessGuard->hasAnyPermission($actor, $requiredPermissions);
        }

        if ($actor->isTenantAdmin()) {
            return true;
        }

        if (! app()->environment('testing') || ! (bool) config('japra.allow_test_permission_fallback', true)) {
            return false;
        }

        foreach ($actor->roleCodes() as $roleCode) {
            $defaults = PermissionCatalog::defaultPermissionsForRole($roleCode);
            if (array_intersect($requiredPermissions, $defaults) !== []) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array<string, mixed>  $step
     * @return array<string, mixed>
     */
    protected function attachResponsibilityAndReminder(
        array $step,
        ?Tenant $tenant,
        string $documentType,
        string $documentId,
        string $stageKey,
        ?User $viewer,
        ?DocumentResponsibilityResult $responsibility,
    ): array {
        if (! $tenant instanceof Tenant || ! $responsibility instanceof DocumentResponsibilityResult) {
            return $step;
        }

        $step['next_responsibility'] = $responsibility->toArray();
        $step['reminder'] = $this->reminderService?->getReminderState(
            tenantId: $tenant->id,
            documentType: $documentType,
            documentId: $documentId,
            stageKey: $stageKey,
            viewer: $viewer,
            responsibility: $responsibility,
        );

        return $step;
    }

    protected function resolveTenantModel(?string $tenantId): ?Tenant
    {
        if ($tenantId === null || $tenantId === '') {
            return null;
        }

        return Tenant::query()->find($tenantId);
    }

    /**
     * @param  list<array<string, mixed>>  $steps
     */
    protected function computeProgressPercent(array $steps): int
    {
        $total = count($steps);
        if ($total === 0) {
            return 0;
        }

        $score = 0.0;
        foreach ($steps as $step) {
            $score += match ($step['status']) {
                'completed' => 1.0,
                'partial' => 0.5,
                'active' => 0.25,
                default => 0.0,
            };
        }

        return (int) round(($score / $total) * 100);
    }

    protected function humanizeStatus(?string $status): string
    {
        if ($status === null || trim($status) === '') {
            return 'Unknown';
        }

        return ucwords(strtolower(str_replace('_', ' ', $status)));
    }

    protected function resolveWorkspaceTimezone(?string $branchTimezone = null, ?string $tenantTimezone = null): string
    {
        return A4PdfHelper::resolveWorkspaceTimezone($branchTimezone, $tenantTimezone);
    }

    protected function formatShortDate(?CarbonInterface $date, ?string $timezone = null): ?string
    {
        if ($date === null) {
            return null;
        }

        return $date->copy()->timezone($this->resolveWorkspaceTimezone($timezone))->format('M j, Y');
    }

    protected function formatIdr(float $amount): string
    {
        return 'Rp '.number_format($amount, 0, ',', '.');
    }

    protected function formatQty(float $qty): string
    {
        if (abs($qty - round($qty)) < 0.0001) {
            return number_format($qty, 0, '.', ',');
        }

        return rtrim(rtrim(number_format($qty, 2, '.', ','), '0'), '.');
    }
}
