<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\EmployeeShortageClaim;
use App\Models\PaymentTransaction;
use App\Models\PosDevice;
use App\Models\PosOrder;
use App\Models\PosOrderAnomalyAudit;
use App\Models\PosQuarantinedItem;
use App\Models\QuarantinedOfflineBatch;
use App\Models\Tenant;
use App\Models\TenantPaymentConfig;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Pos\PosBackupEnvelopeService;
use App\Services\Pos\PosStockAndLedgerHelper;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles Anomaly Audit 4-path resolution (`pos_order_anomaly_audits`),
 * Emergency `.japra-pos-backup` import (`POST /api/pos/import-backup`),
 * Quarantine Batch reconciliation (`POST /api/pos/quarantined-batches/{id}/reconcile`),
 * and Online CRM Loyalty lookup (Business+ tier).
 */
final class PosAnomalyAndQuarantineAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly PaymentGatewayInterface $gateway,
        private readonly PosBackupEnvelopeService $backupEnvelope,
        private readonly PosStockAndLedgerHelper $helper,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly SodRuleEngine $sodEngine,
        private readonly WorkspaceQuotaService $quotaService,
        private readonly SecurityAuditLogger $auditLogger,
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
            $jeId = null;
            $claimId = null;

            if ($targetStatus === 'AUDITED_ACCEPTED' && $amount > 0.0001) {
                $je = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'POS_ANOMALY_PROMO',
                    sourceId: $audit->id,
                    description: "Accept POS offline price variance as promotional discount ({$audit->rule_code})",
                    lines: [
                        ['coa_code' => SystemCoaCatalog::POS_PROMOTIONAL_DISCOUNT, 'debit' => $amount, 'memo' => 'Accepted offline POS promotional variance'],
                        ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => $amount, 'memo' => 'Offset accepted POS variance'],
                    ],
                );
                $jeId = $je->id;
            } elseif ($targetStatus === 'CHARGED_TO_STAFF_RECEIVABLE' && $amount > 0.0001) {
                $employeeUserId = $audit->cashier_user_id ?? $audit->revoked_authorizer_id ?? $actor->id;
                $claim = EmployeeShortageClaim::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'employee_user_id' => $employeeUserId,
                    'source_type' => 'ANOMALY_AUDIT',
                    'source_reference_id' => $audit->id,
                    'total_claim_amount' => number_format($amount, 4, '.', ''),
                    'deducted_amount' => '0.0000',
                    'remaining_balance' => number_format($amount, 4, '.', ''),
                    'status' => 'OPEN',
                ]);
                $claimId = $claim->id;

                $je = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'POS_ANOMALY_STAFF_CLAIM',
                    sourceId: $audit->id,
                    description: "Charge POS anomaly variance to staff receivable ({$audit->rule_code})",
                    lines: [
                        ['coa_code' => SystemCoaCatalog::EMPLOYEE_RECEIVABLE, 'debit' => $amount, 'memo' => 'Staff receivable from unauthorized POS discount/PIN'],
                        ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => $amount, 'memo' => 'Recover unauthorized POS price/discount variance'],
                    ],
                );
                $jeId = $je->id;
            } elseif ($targetStatus === 'RESOLVED_REFUNDED' && $amount > 0.0001) {
                $tx = PaymentTransaction::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('pos_order_id', $audit->pos_order_id)
                    ->first();

                if ($tx instanceof PaymentTransaction) {
                    $payCfg = TenantPaymentConfig::query()->where('tenant_id', $tenant->id)->first();
                    $this->gateway->refundPayment($tx->xendit_id, $amount, $notes ?: 'QRIS excess settlement refund', $payCfg?->xendit_sub_account_id);
                }

                $je = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'POS_QRIS_EXCESS_REFUND',
                    sourceId: $audit->id,
                    description: 'Refund excess QRIS settlement from late webhook conflict',
                    lines: [
                        ['coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY, 'debit' => $amount, 'memo' => 'Clear customer overpayment liability (QRIS refund)'],
                        ['coa_code' => SystemCoaCatalog::XENDIT_CLEARING, 'credit' => $amount, 'memo' => 'Refund excess QRIS settlement via Xendit'],
                    ],
                );
                $jeId = $je->id;
            } elseif ($targetStatus === 'RESOLVED_CASH_REVERSED' && $amount > 0.0001) {
                $je = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'POS_CASH_OVERPAYMENT_REVERSAL',
                    sourceId: $audit->id,
                    description: 'Reverse fallback cash drawer entry for QRIS late settlement conflict',
                    lines: [
                        ['coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY, 'debit' => $amount, 'memo' => 'Clear customer overpayment liability (Cash returned)'],
                        ['coa_code' => SystemCoaCatalog::CASH, 'credit' => $amount, 'memo' => 'Return cash from POS drawer'],
                    ],
                );
                $jeId = $je->id;
            }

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
        $rawContent = (string) ($data['backup_content'] ?? '');
        $unpacked = $this->backupEnvelope->unpack($rawContent, $device);
        if (! $unpacked['ok']) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => $unpacked['error'], 'message' => $unpacked['message']];
        }

        $payload = $unpacked['payload'];
        $orders = (array) ($payload['orders'] ?? []);
        $qBatchUuid = (string) ($data['quarantine_batch_id'] ?? ($payload['backup_id'] ?? Uuid::v7()->toRfc4122()));
        $reasonCode = $device->status === 'DECOMMISSIONED' ? 'POS_DEVICE_DECOMMISSIONED' : 'RECOVERED_OFFLINE_PENDING_REVIEW';

        $res = DB::transaction(function () use ($tenant, $actor, $device, $payload, $orders, $qBatchUuid, $reasonCode, $ipAddress): array {
            $batch = QuarantinedOfflineBatch::query()
                ->where('tenant_id', $tenant->id)
                ->where('quarantine_batch_id', $qBatchUuid)
                ->first();

            if (! $batch instanceof QuarantinedOfflineBatch) {
                $batch = QuarantinedOfflineBatch::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $device->branch_id,
                    'device_id' => $device->id,
                    'quarantine_batch_id' => $qBatchUuid,
                    'reason_code' => $reasonCode,
                    'status' => 'PENDING_REVIEW',
                    'payload' => $payload,
                    'receipt_count' => count($orders),
                    'total_amount' => array_sum(array_map(static fn ($o): float => is_array($o) ? (float) ($o['total_amount'] ?? 0) : 0.0, $orders)),
                    'notes' => $data['notes'] ?? 'Imported via .japra-pos-backup emergency recovery',
                ]);
            }

            $imported = 0;
            $skipped = 0;

            foreach ($orders as $o) {
                if (! is_array($o) || empty($o['client_generated_uuid']) || ! Uuid::isValid((string) $o['client_generated_uuid'])) {
                    continue;
                }
                $cUuid = (string) $o['client_generated_uuid'];
                $alreadyInOrders = PosOrder::query()->where('tenant_id', $tenant->id)->where('client_generated_uuid', $cUuid)->exists();
                $alreadyQuarantined = PosQuarantinedItem::query()->where('tenant_id', $tenant->id)->where('client_generated_uuid', $cUuid)->exists();

                if ($alreadyInOrders || $alreadyQuarantined) {
                    $skipped++;

                    continue;
                }

                PosQuarantinedItem::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $device->branch_id,
                    'device_id' => $device->id,
                    'quarantined_batch_ref_id' => $batch->id,
                    'client_generated_uuid' => $cUuid,
                    'receipt_number' => (string) ($o['receipt_number'] ?? 'OFF-BCK'),
                    'reason_code' => $reasonCode,
                    'status' => 'PENDING_REVIEW',
                    'payload' => $o,
                ]);
                $imported++;
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $device->branch_id,
                actorId: $actor->id,
                eventType: 'POS_EMERGENCY_BACKUP_IMPORTED',
                targetType: 'quarantined_offline_batch',
                targetId: $batch->id,
                auditMetadata: ['imported_items' => $imported, 'duplicate_skipped' => $skipped, 'reason_code' => $reasonCode],
                ipAddress: $ipAddress,
            );

            return ['batch' => $batch->fresh('items'), 'imported' => $imported, 'skipped' => $skipped];
        });

        return [
            'ok' => true,
            'batch' => $res['batch'],
            'imported_items' => $res['imported'],
            'duplicate_skipped' => $res['skipped'],
            'envelope_verified' => $unpacked['envelope_verified'],
        ];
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
        if ($batch->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $batch->branch_id)];
        }

        if ($batch->status !== 'PENDING_REVIEW') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'BATCH_ALREADY_RECONCILED', 'message' => "Quarantined batch is already {$batch->status}."];
        }

        $decision = strtoupper((string) $data['decision']);
        $actor->loadMissing('roles');
        $isTa = $actor->isTenantAdmin();
        $hasAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $branch->id);

        // Tech 02 §5: Accountant (<= Manager Limit); 0-Accountant branches or > Manager Limit escalate to TA
        $managerLimit = (float) (DB::table('approval_rules')
            ->where('tenant_id', $tenant->id)
            ->where('transaction_type', 'POS_QUARANTINE_RECONCILE')
            ->value('manager_limit') ?? 10000000.0);

        if (! $isTa && (! $hasAccountant || ! $actor->hasRole('ACCOUNTANT') || (float) $batch->total_amount > $managerLimit)) {
            $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'POS_QUARANTINE_RECONCILE',
                'subject_id' => $batch->id,
                'subject_reference' => 'QRN-'.substr($batch->quarantine_batch_id, 0, 8),
                'subject_summary' => "Reconcile Quarantined POS Batch ({$batch->receipt_count} receipts, Rp ".number_format((float) $batch->total_amount, 0, ',', '.').") -> {$decision}",
                'amount' => (float) $batch->total_amount,
                'action_payload' => $data,
            ], $ipAddress);

            if (! $approval['ok']) {
                return ['ok' => false, 'status' => $approval['status'], 'block' => $approval['block']];
            }

            /** @var ApprovalItem $apItem */
            $apItem = $approval['item'];
            $apItem->forceFill(['tier_level' => 2, 'status' => 'ESCALATED', 'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value])->save();
            $batch->forceFill(['approval_item_id' => $apItem->id])->save();

            return ['ok' => true, 'batch' => $batch->fresh('items'), 'approval_item_id' => $apItem->id];
        }

        $this->executeQuarantineDecision($tenant, $branch, $actor, $batch, $decision, $data, $ipAddress);

        return ['ok' => true, 'batch' => $batch->fresh('items')];
    }

    public function applyApprovedQuarantineReconcile(ApprovalItem $approvalItem, string $outcome, User $taActor): void
    {
        $batch = QuarantinedOfflineBatch::query()
            ->where('tenant_id', $approvalItem->tenant_id)
            ->lockForUpdate()
            ->find($approvalItem->subject_id);

        if (! $batch instanceof QuarantinedOfflineBatch || $batch->status !== 'PENDING_REVIEW' || $outcome !== 'APPROVED') {
            return;
        }

        $tenant = Tenant::query()->findOrFail($approvalItem->tenant_id);
        $branch = Branch::query()->where('tenant_id', $approvalItem->tenant_id)->findOrFail($batch->branch_id);
        $payload = is_array($approvalItem->action_payload) ? $approvalItem->action_payload : [];
        $decision = strtoupper((string) ($payload['decision'] ?? 'FORCE_COMMIT_TO_ACTIVE_LEDGER'));

        $this->executeQuarantineDecision($tenant, $branch, $taActor, $batch, $decision, $payload, null);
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

        $rows = $customers->map(static function (Customer $c) use ($tenant): array {
            $spent = (float) PosOrder::query()
                ->where('tenant_id', $tenant->id)
                ->where('customer_id', $c->id)
                ->sum('total_amount');

            return [
                'id' => $c->id,
                'code' => $c->code,
                'name' => $c->name,
                'phone_number' => $c->phone_number,
                'loyalty_points' => (int) floor($spent / 10000),
                'lifetime_pos_spend' => $spent,
            ];
        })->values()->all();

        return ['ok' => true, 'customers' => $rows];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function executeQuarantineDecision(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        QuarantinedOfflineBatch $batch,
        string $decision,
        array $data,
        ?string $ipAddress,
    ): void {
        DB::transaction(function () use ($tenant, $branch, $actor, $batch, $decision, $data, $ipAddress): void {
            $items = PosQuarantinedItem::query()
                ->where('tenant_id', $tenant->id)
                ->where('quarantined_batch_ref_id', $batch->id)
                ->get();

            $jeId = null;
            if (in_array($decision, ['FORCE_COMMIT_TO_ACTIVE_LEDGER', 'RECONCILE_WITH_ADJUSTMENT'], true)) {
                foreach ($items as $qi) {
                    if ($qi->pos_order_id !== null) {
                        continue;
                    }
                    $rawOrder = is_array($qi->payload) ? $qi->payload : [];
                    $resolvedLines = [];
                    foreach ((array) ($rawOrder['lines'] ?? []) as $rl) {
                        $res = $this->helper->resolveProductAndUom($tenant->id, (array) $rl);
                        if ($res['ok']) {
                            $resolvedLines[] = [
                                'product' => $res['product'],
                                'uom_name' => $res['uom_name'],
                                'conversion' => $res['conversion'],
                                'qty' => (float) $rl['qty'],
                                'unit_price_snapshot' => (float) ($rl['unit_price_snapshot'] ?? $res['product']->default_sell_price),
                                'tax_rate_snapshot' => (float) ($rl['tax_rate_snapshot'] ?? $res['product']->tax_rate),
                                'discount_amount' => (float) ($rl['discount_amount'] ?? 0),
                                'line_total' => (float) ($rl['line_total'] ?? 0),
                            ];
                        }
                    }

                    if ($resolvedLines !== []) {
                        $shiftId = (string) ($rawOrder['pos_shift_id'] ?? DB::table('pos_shifts')->where('tenant_id', $tenant->id)->where('branch_id', $branch->id)->value('id'));
                        if ($shiftId !== '') {
                            $commit = $this->helper->commitImmutableOrder(
                                tenantId: $tenant->id,
                                branch: $branch,
                                shiftId: $shiftId,
                                deviceId: $batch->device_id,
                                actorId: $actor->id,
                                resolvedLines: $resolvedLines,
                                orderMeta: [
                                    'client_generated_uuid' => $qi->client_generated_uuid,
                                    'receipt_number' => $qi->receipt_number ?: 'QRN-'.substr($qi->client_generated_uuid, 0, 8),
                                    'payment_method' => (string) ($rawOrder['payment_method'] ?? 'CASH'),
                                    'subtotal_amount' => (float) ($rawOrder['subtotal_amount'] ?? 0),
                                    'discount_amount' => (float) ($rawOrder['discount_amount'] ?? 0),
                                    'tax_amount' => (float) ($rawOrder['tax_amount'] ?? 0),
                                    'service_charge_amount' => (float) ($rawOrder['service_charge_amount'] ?? 0),
                                    'total_amount' => (float) ($rawOrder['total_amount'] ?? 0),
                                    'transaction_timestamp' => Carbon::parse((string) ($rawOrder['transaction_timestamp'] ?? now())),
                                ],
                            );
                            $qi->forceFill(['pos_order_id' => $commit['order']->id])->save();
                            $jeId = $commit['journal']->id;
                        }
                    }

                    $qi->forceFill(['status' => $decision])->save();
                }
            } else {
                // REJECT_AND_WRITE_OFF
                $amt = round((float) $batch->total_amount, 4);
                if ($amt > 0.0001) {
                    $je = $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'POS_QUARANTINE_WRITE_OFF',
                        sourceId: $batch->id,
                        description: "Write off rejected quarantined POS batch ({$batch->quarantine_batch_id})",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::CASH_SHORTAGE_EXPENSE, 'debit' => $amt, 'memo' => 'Write-off quarantined offline POS batch'],
                            ['coa_code' => SystemCoaCatalog::POS_DEVICE_LOSS_SUSPENSE, 'credit' => $amt, 'memo' => 'Clear POS device loss / suspense'],
                        ],
                    );
                    $jeId = $je->id;
                }
                foreach ($items as $qi) {
                    $qi->forceFill(['status' => $decision])->save();
                }
            }

            $batch->forceFill([
                'status' => $decision,
                'reconciliation_journal_entry_id' => $jeId,
                'resolved_by' => $actor->id,
                'resolved_at' => now(),
                'notes' => $data['notes'] ?? $batch->notes,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'POS_QUARANTINE_RECONCILED',
                targetType: 'quarantined_offline_batch',
                targetId: $batch->id,
                auditMetadata: ['decision' => $decision, 'receipt_count' => $batch->receipt_count],
                ipAddress: $ipAddress,
            );
        });
    }
}
