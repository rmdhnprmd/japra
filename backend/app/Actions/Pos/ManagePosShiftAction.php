<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\SecurityErrorCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\EmployeeShortageClaim;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\PosShiftEvent;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages POS Shift Open, Cover Shift (12h expiry), Cash In/Out,
 * Blind Cash Count Close Register, Force Close Shift (with BM Cover-Shift SoD),
 * and Variance Resolution (Expense/Overage vs Staff Receivable PP 36/2021).
 */
final class ManagePosShiftAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, shift: PosShift}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function openShift(Tenant $tenant, Branch $branch, PosDevice $device, User $actor, array $data, ?string $ipAddress = null): array
    {
        $existingOpen = PosShift::query()
            ->where('tenant_id', $tenant->id)
            ->where('device_id', $device->id)
            ->where('status', 'OPEN')
            ->first();

        if ($existingOpen instanceof PosShift) {
            return [
                'ok' => false,
                'status' => Response::HTTP_CONFLICT,
                'error' => 'SHIFT_ALREADY_OPEN',
                'message' => "Device {$device->device_name} already has an OPEN shift ({$existingOpen->shift_number}). Close it first.",
            ];
        }

        $isCoverShift = (bool) ($data['is_cover_shift'] ?? false);
        $actor->loadMissing('roles');

        if ($isCoverShift && ! $actor->hasRole('BRANCH_MANAGER') && ! $actor->isTenantAdmin()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'COVER_SHIFT_MANAGER_ONLY',
                'message' => 'Only Branch Managers or Tenant Admin can initiate a Cover Shift.',
            ];
        }

        if ($isCoverShift && trim((string) ($data['cover_shift_reason'] ?? '')) === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'COVER_SHIFT_REASON_REQUIRED',
                'message' => 'A written reason is required to start a Manager Cover Shift.',
            ];
        }

        $clientUuid = (string) ($data['client_generated_uuid'] ?? Uuid::v7()->toRfc4122());
        $openingFloat = round((float) ($data['opening_cash_float'] ?? 0), 4);
        $openedAt = ! empty($data['opened_at']) ? Carbon::parse((string) $data['opened_at']) : now();

        $shift = DB::transaction(function () use ($tenant, $branch, $device, $actor, $isCoverShift, $data, $clientUuid, $openingFloat, $openedAt, $ipAddress): PosShift {
            $shift = PosShift::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'device_id' => $device->id,
                'cashier_user_id' => $actor->id,
                'client_generated_uuid' => $clientUuid,
                'shift_number' => $this->numberGenerator->next($tenant->id, 'pos_shifts', 'shift_number', 'SH'),
                'is_cover_shift' => $isCoverShift,
                'cover_shift_reason' => $isCoverShift ? trim((string) $data['cover_shift_reason']) : null,
                'cover_shift_expires_at' => $isCoverShift ? $openedAt->copy()->addHours(12) : null,
                'opening_cash_float' => number_format($openingFloat, 4, '.', ''),
                'status' => 'OPEN',
                'opened_at' => $openedAt,
                'is_sample_data' => false,
            ]);

            PosShiftEvent::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'pos_shift_id' => $shift->id,
                'client_generated_uuid' => $clientUuid,
                'event_type' => 'OPENED',
                'amount' => number_format($openingFloat, 4, '.', ''),
                'actor_id' => $actor->id,
                'notes' => $isCoverShift ? 'Cover Shift: '.trim((string) $data['cover_shift_reason']) : 'Register opened',
                'is_sample_data' => false,
            ]);

            $device->forceFill([
                'last_shift_status' => 'OPEN',
                'active_cashier_user_id' => $actor->id,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: $isCoverShift ? 'POS_COVER_SHIFT_OPENED' : 'POS_SHIFT_OPENED',
                targetType: 'pos_shift',
                targetId: $shift->id,
                auditMetadata: [
                    'shift_number' => $shift->shift_number,
                    'opening_cash_float' => $openingFloat,
                    'is_cover_shift' => $isCoverShift,
                ],
                ipAddress: $ipAddress,
            );

            return $shift->fresh(['cashier:id,full_name,staff_id', 'device:id,device_name']);
        });

        $shift?->setAttribute('cashier_name', $shift->cashier?->full_name);

        return ['ok' => true, 'shift' => $shift];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, event: PosShiftEvent}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function recordCashMovement(Tenant $tenant, User $actor, PosShift $shift, array $data): array
    {
        if ($shift->status !== 'OPEN') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SHIFT_NOT_OPEN',
                'message' => 'Cash In / Cash Out can only be recorded on an OPEN shift.',
            ];
        }

        if ($shift->is_cover_shift && $shift->cover_shift_expires_at !== null && $shift->cover_shift_expires_at->isPast()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: SecurityErrorCode::COVER_SHIFT_EXPIRED,
                    responseCategory: 'BLOCK',
                    i18nKey: 'security.error.cover_shift_expired',
                    userMessage: 'Cover Shift 12-hour window has expired. Close Register before continuing.',
                    nextStepActor: 'BRANCH_MANAGER',
                ),
            ];
        }

        $event = PosShiftEvent::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $shift->branch_id,
            'pos_shift_id' => $shift->id,
            'client_generated_uuid' => $data['client_generated_uuid'] ?? Uuid::v7()->toRfc4122(),
            'event_type' => strtoupper((string) $data['event_type']),
            'amount' => number_format((float) $data['amount'], 4, '.', ''),
            'actor_id' => $actor->id,
            'notes' => trim((string) $data['notes']),
            'is_sample_data' => false,
        ]);

        return ['ok' => true, 'event' => $event];
    }

    /**
     * Closes a shift (Blind Cash Count) or executes Force Close Shift.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, shift: PosShift, approval_item_id: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function closeShift(
        Tenant $tenant,
        User $actor,
        PosShift $shift,
        array $data,
        bool $isForceClose = false,
        ?string $ipAddress = null,
    ): array {
        if ($shift->status !== 'OPEN') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SHIFT_ALREADY_CLOSED',
                'message' => "Shift {$shift->shift_number} is already {$shift->status}.",
            ];
        }

        // PRD 17 §6.1: BM cannot Force Close their own Cover Shift -> must escalate to TA
        if ($isForceClose && $shift->is_cover_shift && $shift->cashier_user_id === $actor->id && ! $actor->isTenantAdmin()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard($shift->cashier_user_id, $actor->id),
            ];
        }

        $expectedCash = $this->computeExpectedClosingCash($tenant->id, $shift);
        $actualCash = round((float) $data['actual_closing_cash'], 4);
        $variance = round($actualCash - $expectedCash, 4);
        $resolution = isset($data['variance_resolution']) ? strtoupper((string) $data['variance_resolution']) : 'EXPENSE_OR_OVERAGE';

        if (abs($variance) >= 1.0 && ! in_array($resolution, ['EXPENSE_OR_OVERAGE', 'STAFF_RECEIVABLE'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'VARIANCE_RESOLUTION_REQUIRED',
                'message' => 'Select EXPENSE_OR_OVERAGE or STAFF_RECEIVABLE to resolve the closing cash variance.',
            ];
        }

        $approvalItemId = null;

        DB::transaction(function () use (
            $tenant,
            $actor,
            $shift,
            $data,
            $isForceClose,
            $expectedCash,
            $actualCash,
            $variance,
            $resolution,
            $ipAddress,
            &$approvalItemId,
        ): void {
            $hasVariance = abs($variance) >= 1.0;
            $requiresTaEscalation = $hasVariance && $shift->is_cover_shift && ! $actor->isTenantAdmin();
            $finalStatus = $requiresTaEscalation
                ? 'EXCEPTION_RAISED'
                : ($isForceClose ? 'FORCE_CLOSED' : 'CLOSED');

            $journalId = null;
            $claimId = null;

            if ($hasVariance && $requiresTaEscalation) {
                $branch = Branch::query()->where('tenant_id', $tenant->id)->findOrFail($shift->branch_id);
                $sub = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                    'subject_type' => 'POS_COVER_SHIFT_VARIANCE',
                    'subject_id' => $shift->id,
                    'subject_reference' => $shift->shift_number ?? substr($shift->id, 0, 8),
                    'subject_summary' => sprintf(
                        'Cover Shift %s cash variance Rp %s (requested: %s)',
                        $shift->shift_number ?? '',
                        number_format($variance, 0, ',', '.'),
                        $resolution,
                    ),
                    'amount' => abs($variance),
                    'action_payload' => [
                        'variance' => $variance,
                        'variance_resolution' => $resolution,
                        'expected_closing_cash' => $expectedCash,
                        'actual_closing_cash' => $actualCash,
                    ],
                ], $ipAddress);

                if ($sub['ok']) {
                    /** @var ApprovalItem $item */
                    $item = $sub['item'];
                    $item->forceFill(['tier_level' => 2, 'status' => 'ESCALATED'])->save();
                    $approvalItemId = $item->id;
                }
            } elseif ($hasVariance) {
                $applied = $this->applyVarianceAccounting($tenant->id, $shift, $actor->id, $variance, $resolution);
                $journalId = $applied['journal_id'];
                $claimId = $applied['claim_id'];
            }

            $shift->forceFill([
                'status' => $finalStatus,
                'expected_closing_cash' => number_format($expectedCash, 4, '.', ''),
                'actual_closing_cash' => number_format($actualCash, 4, '.', ''),
                'closing_cash_variance' => number_format($variance, 4, '.', ''),
                'variance_resolution' => $hasVariance ? $resolution : null,
                'variance_journal_entry_id' => $journalId,
                'shortage_claim_id' => $claimId,
                'approval_item_id' => $approvalItemId,
                'closed_at' => now(),
                'closed_by' => $actor->id,
                'close_notes' => $data['notes'] ?? null,
            ])->save();

            PosShiftEvent::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $shift->branch_id,
                'pos_shift_id' => $shift->id,
                'event_type' => $isForceClose ? 'FORCE_CLOSED' : 'CLOSED',
                'amount' => number_format($actualCash, 4, '.', ''),
                'actor_id' => $actor->id,
                'notes' => $data['notes'] ?? ($isForceClose ? 'Force close shift' : 'Register closed (Blind Cash Count)'),
                'is_sample_data' => false,
            ]);

            PosDevice::query()
                ->where('tenant_id', $tenant->id)
                ->where('id', $shift->device_id)
                ->update(['last_shift_status' => $finalStatus]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $shift->branch_id,
                actorId: $actor->id,
                eventType: $isForceClose ? 'POS_SHIFT_FORCE_CLOSED' : 'POS_SHIFT_CLOSED',
                targetType: 'pos_shift',
                targetId: $shift->id,
                auditMetadata: [
                    'expected_closing_cash' => $expectedCash,
                    'actual_closing_cash' => $actualCash,
                    'closing_cash_variance' => $variance,
                    'variance_resolution' => $hasVariance ? $resolution : null,
                    'escalated_to_ta' => $requiresTaEscalation,
                ],
                ipAddress: $ipAddress,
            );
        });

        $freshShift = $shift->fresh(['cashier:id,full_name,staff_id', 'device:id,device_name']);
        $freshShift?->setAttribute('cashier_name', $freshShift->cashier?->full_name);

        return [
            'ok' => true,
            'shift' => $freshShift,
            'approval_item_id' => $approvalItemId,
        ];
    }

    /**
     * Executed by ApprovalOutcomeDispatcher when Tenant Admin approves POS_COVER_SHIFT_VARIANCE.
     */
    public function applyApprovedCoverShiftVariance(ApprovalItem $item, User $taActor): void
    {
        $shift = PosShift::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $shift instanceof PosShift || $shift->status !== 'EXCEPTION_RAISED') {
            return;
        }

        $variance = round((float) ($shift->closing_cash_variance ?? 0), 4);
        $resolution = (string) ($item->action_payload['variance_resolution'] ?? $shift->variance_resolution ?? 'EXPENSE_OR_OVERAGE');

        $applied = abs($variance) >= 1.0
            ? $this->applyVarianceAccounting($item->tenant_id, $shift, $taActor->id, $variance, $resolution)
            : ['journal_id' => null, 'claim_id' => null];

        $shift->forceFill([
            'status' => 'CLOSED',
            'variance_journal_entry_id' => $applied['journal_id'],
            'shortage_claim_id' => $applied['claim_id'],
        ])->save();

        PosDevice::query()
            ->where('tenant_id', $item->tenant_id)
            ->where('id', $shift->device_id)
            ->update(['last_shift_status' => 'CLOSED']);
    }

    public function computeExpectedClosingCash(string $tenantId, PosShift $shift): float
    {
        $cashSales = (float) (DB::table('pos_orders')
            ->where('tenant_id', $tenantId)
            ->where('pos_shift_id', $shift->id)
            ->where('payment_method', 'CASH')
            ->sum('total_amount') ?? 0);

        $cashVoids = (float) (DB::table('pos_voids as pv')
            ->join('pos_orders as po', 'po.id', '=', 'pv.pos_order_id')
            ->where('pv.tenant_id', $tenantId)
            ->where('pv.pos_shift_id', $shift->id)
            ->where('po.payment_method', 'CASH')
            ->sum('pv.voided_amount') ?? 0);

        $cashIn = (float) (DB::table('pos_shift_events')
            ->where('tenant_id', $tenantId)
            ->where('pos_shift_id', $shift->id)
            ->where('event_type', 'CASH_IN')
            ->sum('amount') ?? 0);

        $cashOut = (float) (DB::table('pos_shift_events')
            ->where('tenant_id', $tenantId)
            ->where('pos_shift_id', $shift->id)
            ->where('event_type', 'CASH_OUT')
            ->sum('amount') ?? 0);

        return round((float) $shift->opening_cash_float + $cashSales + $cashIn - $cashOut - $cashVoids, 4);
    }

    /**
     * Finalizes an offline-closed POS shift after its batch orders and voids have been ingested,
     * recalculating expected closing cash server-side and posting variance GL/shortage claims.
     *
     * @param  array<string, mixed>  $shiftData
     */
    public function finalizeOfflineClose(
        Tenant $tenant,
        Branch $branch,
        PosDevice $device,
        PosShift $shift,
        User $actor,
        array $shiftData,
    ): void {
        if ($shift->status !== 'OPEN') {
            return;
        }

        $expectedCash = $this->computeExpectedClosingCash($tenant->id, $shift);
        $actualCash = isset($shiftData['actual_closing_cash']) && is_numeric($shiftData['actual_closing_cash'])
            ? round((float) $shiftData['actual_closing_cash'], 4)
            : $expectedCash;
        $variance = round($actualCash - $expectedCash, 4);
        $rawRes = isset($shiftData['variance_resolution']) ? strtoupper((string) $shiftData['variance_resolution']) : 'EXPENSE_OR_OVERAGE';
        $resolution = in_array($rawRes, ['EXPENSE_OR_OVERAGE', 'STAFF_RECEIVABLE'], true)
            ? $rawRes
            : 'EXPENSE_OR_OVERAGE';

        $hasVariance = abs($variance) >= 1.0;
        $requiresTaEscalation = $hasVariance && $shift->is_cover_shift && ! $actor->isTenantAdmin();
        $finalStatus = $requiresTaEscalation ? 'EXCEPTION_RAISED' : 'CLOSED';
        $journalId = null;
        $claimId = null;
        $approvalItemId = null;

        if ($hasVariance && $requiresTaEscalation) {
            $sub = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'POS_COVER_SHIFT_VARIANCE',
                'subject_id' => $shift->id,
                'subject_reference' => $shift->shift_number ?? substr($shift->id, 0, 8),
                'subject_summary' => sprintf(
                    'Offline Cover Shift %s cash variance Rp %s (requested: %s)',
                    $shift->shift_number ?? '',
                    number_format($variance, 0, ',', '.'),
                    $resolution,
                ),
                'amount' => abs($variance),
                'action_payload' => [
                    'variance' => $variance,
                    'variance_resolution' => $resolution,
                    'expected_closing_cash' => $expectedCash,
                    'actual_closing_cash' => $actualCash,
                ],
            ]);

            if ($sub['ok']) {
                /** @var ApprovalItem $item */
                $item = $sub['item'];
                $item->forceFill(['tier_level' => 2, 'status' => 'ESCALATED'])->save();
                $approvalItemId = $item->id;
            }
        } elseif ($hasVariance) {
            $applied = $this->applyVarianceAccounting($tenant->id, $shift, $actor->id, $variance, $resolution);
            $journalId = $applied['journal_id'];
            $claimId = $applied['claim_id'];
        }

        $shift->forceFill([
            'status' => $finalStatus,
            'expected_closing_cash' => number_format($expectedCash, 4, '.', ''),
            'actual_closing_cash' => number_format($actualCash, 4, '.', ''),
            'closing_cash_variance' => number_format($variance, 4, '.', ''),
            'variance_resolution' => $hasVariance ? $resolution : null,
            'variance_journal_entry_id' => $journalId,
            'shortage_claim_id' => $claimId,
            'approval_item_id' => $approvalItemId,
            'closed_at' => Carbon::parse((string) ($shiftData['closed_at'] ?? now())),
            'closed_by' => $actor->id,
            'offline_closed' => true,
        ])->save();

        $device->forceFill(['last_shift_status' => $finalStatus])->save();
    }

    /**
     * @return array{journal_id: string, claim_id: ?string}
     */
    private function applyVarianceAccounting(
        string $tenantId,
        PosShift $shift,
        string $actorId,
        float $variance,
        string $resolution,
    ): array {
        $absVar = round(abs($variance), 4);
        $claimId = null;

        if ($variance < 0.0 && $resolution === 'STAFF_RECEIVABLE') {
            $claim = EmployeeShortageClaim::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $shift->branch_id,
                'employee_user_id' => $shift->cashier_user_id,
                'source_type' => 'SHIFT_VARIANCE',
                'source_reference_id' => $shift->id,
                'total_claim_amount' => number_format($absVar, 4, '.', ''),
                'deducted_amount' => '0.0000',
                'remaining_balance' => number_format($absVar, 4, '.', ''),
                'status' => 'OPEN',
            ]);
            $claimId = $claim->id;

            $je = $this->ledger->post(
                tenantId: $tenantId,
                branchId: $shift->branch_id,
                actorId: $actorId,
                sourceType: 'POS_SHIFT_VARIANCE',
                sourceId: $shift->id,
                description: "Cashier shortage claim ({$shift->shift_number})",
                lines: [
                    ['coa_code' => SystemCoaCatalog::EMPLOYEE_RECEIVABLE, 'debit' => $absVar, 'memo' => "Shortage claim on shift {$shift->shift_number}"],
                    ['coa_code' => SystemCoaCatalog::CASH, 'credit' => $absVar, 'memo' => "Cash drawer shortage {$shift->shift_number}"],
                ],
            );

            return ['journal_id' => $je->id, 'claim_id' => $claimId];
        }

        $lines = $variance < 0.0
            ? [
                ['coa_code' => SystemCoaCatalog::CASH_SHORTAGE_EXPENSE, 'debit' => $absVar, 'memo' => "Cash shortage expense ({$shift->shift_number})"],
                ['coa_code' => SystemCoaCatalog::CASH, 'credit' => $absVar, 'memo' => "Cash drawer shortage ({$shift->shift_number})"],
            ]
            : [
                ['coa_code' => SystemCoaCatalog::CASH, 'debit' => $absVar, 'memo' => "Cash drawer overage ({$shift->shift_number})"],
                ['coa_code' => SystemCoaCatalog::OTHER_INCOME, 'credit' => $absVar, 'memo' => "Cash overage income ({$shift->shift_number})"],
            ];

        $je = $this->ledger->post(
            tenantId: $tenantId,
            branchId: $shift->branch_id,
            actorId: $actorId,
            sourceType: 'POS_SHIFT_VARIANCE',
            sourceId: $shift->id,
            description: "POS shift cash variance ({$shift->shift_number})",
            lines: $lines,
        );

        return ['journal_id' => $je->id, 'claim_id' => null];
    }
}
