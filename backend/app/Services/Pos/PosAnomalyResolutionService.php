<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\EmployeeShortageClaim;
use App\Models\PaymentTransaction;
use App\Models\PosOrderAnomalyAudit;
use App\Models\Tenant;
use App\Models\TenantPaymentConfig;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Resolves `pos_order_anomaly_audits` via the 4 canonical PRD 04 paths:
 * AUDITED_ACCEPTED, CHARGED_TO_STAFF_RECEIVABLE, RESOLVED_REFUNDED, RESOLVED_CASH_REVERSED.
 */
final class PosAnomalyResolutionService
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly PaymentGatewayInterface $gateway,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, audit: PosOrderAnomalyAudit}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function resolve(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosOrderAnomalyAudit $audit,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($audit->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $audit->branch_id)];
        }

        if ($audit->status !== 'PENDING_AUDIT') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'ANOMALY_ALREADY_RESOLVED', 'message' => "Anomaly audit is already {$audit->status}."];
        }

        if ($audit->cashier_user_id === $actor->id && ! $actor->isTenantAdmin()) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($audit->cashier_user_id, $actor->id)];
        }

        $targetStatus = strtoupper((string) $data['resolution']);
        $amount = round((float) $audit->discrepancy_amount, 4);
        $notes = trim((string) ($data['notes'] ?? ''));

        DB::transaction(function () use ($tenant, $branch, $actor, $audit, $targetStatus, $amount, $notes, $ipAddress): void {
            [$jeId, $claimId] = $this->postResolutionEntries($tenant, $branch, $actor, $audit, $targetStatus, $amount, $notes);

            $audit->forceFill([
                'status' => $targetStatus,
                'reimbursement_journal_entry_id' => $jeId,
                'shortage_claim_id' => $claimId,
                'resolution_notes' => $notes !== '' ? $notes : null,
                'resolved_by' => $actor->id,
                'resolved_at' => now(),
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'POS_ANOMALY_RESOLVED',
                targetType: 'pos_order_anomaly_audit',
                targetId: $audit->id,
                auditMetadata: [
                    'rule_code' => $audit->rule_code,
                    'resolution' => $targetStatus,
                    'discrepancy_amount' => $amount,
                    'shortage_claim_id' => $claimId,
                ],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'audit' => $audit->fresh(['branch', 'order', 'resolver'])];
    }

    /**
     * @return array{0: ?string, 1: ?string}
     */
    private function postResolutionEntries(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosOrderAnomalyAudit $audit,
        string $targetStatus,
        float $amount,
        string $notes,
    ): array {
        if ($amount <= 0.0001) {
            return [null, null];
        }

        if ($targetStatus === 'AUDITED_ACCEPTED') {
            $jeId = $this->postSingleJournal($tenant, $branch, $actor, $audit, 'POS_ANOMALY_PROMO', "Accept POS offline price variance as promotional discount ({$audit->rule_code})", [
                ['coa_code' => SystemCoaCatalog::POS_PROMOTIONAL_DISCOUNT, 'debit' => $amount, 'memo' => 'Accepted offline POS promotional variance'],
                ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => $amount, 'memo' => 'Offset accepted POS variance'],
            ]);

            return [$jeId, null];
        }

        if ($targetStatus === 'CHARGED_TO_STAFF_RECEIVABLE') {
            $claim = EmployeeShortageClaim::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'employee_user_id' => $audit->cashier_user_id ?? $audit->revoked_authorizer_id ?? $actor->id,
                'source_type' => 'ANOMALY_AUDIT',
                'source_reference_id' => $audit->id,
                'total_claim_amount' => number_format($amount, 4, '.', ''),
                'deducted_amount' => '0.0000',
                'remaining_balance' => number_format($amount, 4, '.', ''),
                'status' => 'OPEN',
            ]);
            $jeId = $this->postSingleJournal($tenant, $branch, $actor, $audit, 'POS_ANOMALY_STAFF_CLAIM', "Charge POS anomaly variance to staff receivable ({$audit->rule_code})", [
                ['coa_code' => SystemCoaCatalog::EMPLOYEE_RECEIVABLE, 'debit' => $amount, 'memo' => 'Staff receivable from unauthorized POS discount/PIN'],
                ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => $amount, 'memo' => 'Recover unauthorized POS price/discount variance'],
            ]);

            return [$jeId, $claim->id];
        }

        if ($targetStatus === 'RESOLVED_REFUNDED') {
            $tx = PaymentTransaction::query()->where('tenant_id', $tenant->id)->where('pos_order_id', $audit->pos_order_id)->first();
            if ($tx instanceof PaymentTransaction) {
                $payCfg = TenantPaymentConfig::query()->where('tenant_id', $tenant->id)->first();
                $this->gateway->refundPayment($tx->xendit_id, $amount, $notes ?: 'QRIS excess settlement refund', $payCfg?->xendit_sub_account_id);
            }
            $jeId = $this->postSingleJournal($tenant, $branch, $actor, $audit, 'POS_QRIS_EXCESS_REFUND', 'Refund excess QRIS settlement from late webhook conflict', [
                ['coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY, 'debit' => $amount, 'memo' => 'Clear customer overpayment liability (QRIS refund)'],
                ['coa_code' => SystemCoaCatalog::XENDIT_CLEARING, 'credit' => $amount, 'memo' => 'Refund excess QRIS settlement via Xendit'],
            ]);

            return [$jeId, null];
        }

        if ($targetStatus === 'RESOLVED_CASH_REVERSED') {
            $jeId = $this->postSingleJournal($tenant, $branch, $actor, $audit, 'POS_CASH_OVERPAYMENT_REVERSAL', 'Reverse fallback cash drawer entry for QRIS late settlement conflict', [
                ['coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY, 'debit' => $amount, 'memo' => 'Clear customer overpayment liability (Cash returned)'],
                ['coa_code' => SystemCoaCatalog::CASH, 'credit' => $amount, 'memo' => 'Return cash from POS drawer'],
            ]);

            return [$jeId, null];
        }

        return [null, null];
    }

    /**
     * @param  list<array{coa_code: string, debit?: float, credit?: float, memo: string}>  $lines
     */
    private function postSingleJournal(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosOrderAnomalyAudit $audit,
        string $sourceType,
        string $description,
        array $lines,
    ): string {
        return $this->ledger->post(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $actor->id,
            sourceType: $sourceType,
            sourceId: $audit->id,
            description: $description,
            lines: $lines,
        )->id;
    }
}
