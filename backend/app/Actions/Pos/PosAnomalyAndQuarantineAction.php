<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\PosDevice;
use App\Models\PosOrder;
use App\Models\PosOrderAnomalyAudit;
use App\Models\QuarantinedOfflineBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pos\PosAnomalyResolutionService;
use App\Services\Pos\PosBackupImportService;
use App\Services\Pos\PosQuarantineReconcileService;
use App\Services\Sod\SodRuleEngine;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Anomaly Audit 4-path resolution (`pos_order_anomaly_audits`),
 * Emergency `.japra-pos-backup` import (`POST /api/pos/import-backup`),
 * Quarantine Batch reconciliation (`POST /api/pos/quarantined-batches/{id}/reconcile`),
 * and Online CRM Loyalty lookup (Business+ tier).
 */
final class PosAnomalyAndQuarantineAction
{
    public function __construct(
        private readonly PosAnomalyResolutionService $anomalyResolution,
        private readonly PosBackupImportService $backupImport,
        private readonly PosQuarantineReconcileService $quarantineReconcile,
        private readonly SodRuleEngine $sodEngine,
        private readonly WorkspaceQuotaService $quotaService,
    ) {}

    /**
     * Resolves `pos_order_anomaly_audits` via the 4 canonical PRD 04 paths:
     * AUDITED_ACCEPTED, CHARGED_TO_STAFF_RECEIVABLE, RESOLVED_REFUNDED, RESOLVED_CASH_REVERSED.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, audit: PosOrderAnomalyAudit}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function resolveAnomaly(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosOrderAnomalyAudit $audit,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->anomalyResolution->resolve($tenant, $branch, $actor, $audit, $data, $ipAddress);
    }

    /**
     * Imports encrypted `.japra-pos-backup` file into `quarantined_offline_batches` & `pos_quarantined_items`.
     * Remains accessible to Tenant Admin even when workspace is `HARD_SUSPENDED`.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, batch: QuarantinedOfflineBatch, imported_items: int, duplicate_skipped: int, envelope_verified: bool}|array{ok: false, status: int, error: string, message: string}
     */
    public function importBackup(
        Tenant $tenant,
        User $actor,
        PosDevice $device,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->backupImport->import($tenant, $actor, $device, $data, $ipAddress);
    }

    /**
     * Reconciles a `quarantined_offline_batches` row by Accountant (<= Manager Limit) or Tenant Admin.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, batch: QuarantinedOfflineBatch, approval_item_id?: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function reconcileQuarantinedBatch(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        QuarantinedOfflineBatch $batch,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->quarantineReconcile->reconcile($tenant, $branch, $actor, $batch, $data, $ipAddress);
    }

    public function applyApprovedQuarantineReconcile(ApprovalItem $approvalItem, string $outcome, User $taActor): void
    {
        $this->quarantineReconcile->applyApproved($approvalItem, $outcome, $taActor);
    }

    /**
     * Online-only CRM Loyalty customer search (Business+ plan required).
     *
     * @return array{ok: true, customers: list<array<string, mixed>>}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function lookupCrmCustomers(Tenant $tenant, string $search): array
    {
        if (! $this->quotaService->isAddonAllowed($tenant, 'CRM')) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->moduleNotInPlan('CRM & Loyalty', $tenant->subscription_tier, 'BUSINESS'),
            ];
        }

        $term = trim($search);
        $customers = Customer::query()
            ->where('tenant_id', $tenant->id)
            ->when($term !== '', static function ($q) use ($term): void {
                $q->where(static function ($sub) use ($term): void {
                    $sub->where('name', 'ilike', "%{$term}%")
                        ->orWhere('phone_number', 'ilike', "%{$term}%")
                        ->orWhere('code', 'ilike', "%{$term}%");
                });
            })
            ->orderBy('name')
            ->limit(20)
            ->get();

        $loyaltyMap = DB::table('crm_loyalty_accounts as a')
            ->leftJoin('crm_loyalty_tiers as t', 't.id', '=', 'a.tier_id')
            ->where('a.tenant_id', $tenant->id)
            ->whereIn('a.customer_id', $customers->pluck('id')->all())
            ->select([
                'a.customer_id',
                'a.points_balance',
                'a.lifetime_spend',
                'a.status as loyalty_status',
                't.name as tier_name',
                't.code as tier_code',
                't.point_value_idr',
                't.earn_rate_per_10k',
            ])
            ->get()
            ->keyBy('customer_id');

        $baseTier = DB::table('crm_loyalty_tiers')
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('min_lifetime_spend')
            ->first(['point_value_idr', 'earn_rate_per_10k']);

        $defaultPointValue = (float) ($baseTier->point_value_idr ?? 100.0);
        $defaultEarnRate = (float) ($baseTier->earn_rate_per_10k ?? 1.0);

        $rows = $customers->map(static function (Customer $c) use ($tenant, $loyaltyMap, $defaultPointValue, $defaultEarnRate): array {
            $loyalty = $loyaltyMap->get($c->id);
            $spent = $loyalty !== null
                ? (float) $loyalty->lifetime_spend
                : (float) PosOrder::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('customer_id', $c->id)
                    ->sum('total_amount');

            return [
                'id' => $c->id,
                'code' => $c->code,
                'name' => $c->name,
                'phone_number' => $c->phone_number,
                'loyalty_points' => $loyalty !== null ? (int) $loyalty->points_balance : 0,
                'loyalty_tier_code' => $loyalty !== null && $loyalty->tier_code !== null ? (string) $loyalty->tier_code : null,
                'loyalty_tier_name' => $loyalty !== null && $loyalty->tier_name !== null ? (string) $loyalty->tier_name : null,
                'point_value_idr' => $loyalty !== null && $loyalty->point_value_idr !== null ? (float) $loyalty->point_value_idr : $defaultPointValue,
                'earn_rate_per_10k' => $loyalty !== null && $loyalty->earn_rate_per_10k !== null ? (float) $loyalty->earn_rate_per_10k : $defaultEarnRate,
                'loyalty_status' => $loyalty !== null ? (string) $loyalty->loyalty_status : 'ACTIVE',
                'lifetime_pos_spend' => $spent,
            ];
        })->values()->all();

        return ['ok' => true, 'customers' => $rows];
    }
}
