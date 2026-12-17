<?php

declare(strict_types=1);

namespace App\Actions\Approvals;

use App\Events\Approvals\ApprovalItemUpdatedEvent;
use App\Models\ApprovalItem;
use App\Models\Tenant;
use App\Services\Approvals\ApprovalTimelineRecorder;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Approvals\BusinessDaySlaCalculator;
use App\Services\Auth\TenantSessionService;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Scans pending/escalated approval items under PostgreSQL FORCE RLS (`runAsTenant`):
 * 1. Sends deduplicated SLA warning notifications once `sla_warning_at` passes (`sla_warning_sent_at`).
 * 2. Auto-escalates Tier 1 items to Tier 2 (or alerts Tenant Owners on Tier 2 breach) once `sla_breach_at` passes,
 *    logging `AUTO_SLA_ESCALATION`, strictly excluding `maker_user_id` per SoD anti-self-approval rules.
 */
final class ProcessApprovalSlaAction
{
    public const EVENT_AUTO_SLA_ESCALATION = 'AUTO_SLA_ESCALATION';

    public function __construct(
        private readonly TenantSessionService $tenantSession,
        private readonly ApprovalWorkflowService $workflow,
        private readonly BusinessDaySlaCalculator $slaCalculator,
        private readonly ApprovalTimelineRecorder $timelineRecorder,
        private readonly NotificationDispatcher $notifications,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{warned: int, escalated: int, tier2_alerted: int}
     */
    public function executeForTenant(string $tenantId, bool $dryRun = false, ?Carbon $now = null): array
    {
        $clock = ($now ?? now())->copy()->utc();
        $warned = 0;
        $escalated = 0;
        $tier2Alerted = 0;

        $this->tenantSession->runAsTenant($tenantId, function () use (
            $tenantId,
            $dryRun,
            $clock,
            &$warned,
            &$escalated,
            &$tier2Alerted,
        ): void {
            $tenant = Tenant::query()->find($tenantId);
            if (! $tenant instanceof Tenant || in_array($tenant->status, ['HARD_SUSPENDED', 'ARCHIVED'], true)) {
                return;
            }

            // 1. SLA Warning scan (excluding items already breached, which go straight to escalation)
            $warningIds = ApprovalItem::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('status', ['PENDING', 'ESCALATED'])
                ->whereNull('sla_paused_at')
                ->whereNull('sla_warning_sent_at')
                ->whereRaw('COALESCE(sla_warning_at, sla_due_at) <= ?', [$clock])
                ->whereRaw('COALESCE(sla_breach_at, sla_due_at) > ?', [$clock])
                ->pluck('id')
                ->all();

            foreach ($warningIds as $itemId) {
                if ($dryRun) {
                    $warned++;

                    continue;
                }

                if ($this->processWarningItem($tenant, (string) $itemId, $clock)) {
                    $warned++;
                }
            }

            // 2. SLA Breach Auto-Escalation scan
            $breachIds = ApprovalItem::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('status', ['PENDING', 'ESCALATED'])
                ->whereNull('sla_paused_at')
                ->whereNull('sla_breached_at')
                ->whereRaw('COALESCE(sla_breach_at, sla_due_at) <= ?', [$clock])
                ->pluck('id')
                ->all();

            foreach ($breachIds as $itemId) {
                if ($dryRun) {
                    $escalated++;

                    continue;
                }

                $outcome = $this->processBreachItem($tenant, (string) $itemId, $clock);
                if ($outcome === 'ESCALATED_TIER_2') {
                    $escalated++;
                } elseif ($outcome === 'TIER_2_ALERTED') {
                    $tier2Alerted++;
                }
            }
        });

        return [
            'warned' => $warned,
            'escalated' => $escalated,
            'tier2_alerted' => $tier2Alerted,
        ];
    }

    private function processWarningItem(Tenant $tenant, string $itemId, Carbon $clock): bool
    {
        return DB::connection('pgsql_write')->transaction(function () use ($tenant, $itemId, $clock): bool {
            $locked = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($itemId);

            if (
                ! $locked instanceof ApprovalItem
                || ! in_array($locked->status, ['PENDING', 'ESCALATED'], true)
                || $locked->sla_paused_at !== null
                || $locked->sla_warning_sent_at !== null
            ) {
                return false;
            }

            $warningAt = $locked->sla_warning_at ?? $locked->sla_due_at;
            $breachAt = $locked->sla_breach_at ?? $locked->sla_due_at;
            if ($warningAt === null || $warningAt->gt($clock) || ($breachAt !== null && $breachAt->lte($clock))) {
                return false;
            }

            // Anti-self-approval SoD: maker is strictly excluded from approver reminders
            $recipientIds = $this->notifications->tierApproverUserIds(
                tenantId: $tenant->id,
                tierLevel: (int) $locked->tier_level,
                branchId: $locked->branch_id,
                excludeUserId: (string) $locked->maker_user_id,
            );

            $locked->forceFill([
                'sla_warning_sent_at' => $clock,
            ])->save();

            if ($recipientIds !== []) {
                $ref = $locked->subject_reference ?: $locked->subject_type;
                $dueIso = ($locked->sla_breach_at ?? $locked->sla_due_at)?->toIso8601String();

                $this->notifications->notifyUsers($tenant->id, $recipientIds, [
                    'category' => 'APPROVAL',
                    'severity' => 'WARNING',
                    'title' => "Peringatan SLA Approval: {$ref}",
                    'body' => "Dokumen {$ref} mendekati batas waktu SLA dan menunggu keputusan Anda.",
                    'branch_id' => $locked->branch_id,
                    'action_url' => "/approvals/{$locked->id}",
                    'target_type' => 'approval_item',
                    'target_id' => $locked->id,
                    'metadata' => [
                        'scope' => NotificationDispatcher::SCOPE_ROLE,
                        'kind' => 'sla_warning',
                        'tier_level' => (int) $locked->tier_level,
                        'sla_due_at' => $dueIso,
                    ],
                ]);
            }

            ApprovalItemUpdatedEvent::dispatch(
                tenantId: $tenant->id,
                approvalItemId: (string) $locked->id,
                branchId: (string) $locked->branch_id,
                makerUserId: (string) $locked->maker_user_id,
                tierLevel: (int) $locked->tier_level,
                status: (string) $locked->status,
                eventAction: 'SLA_WARNING',
                version: (int) $locked->version,
                updatedAt: ($locked->updated_at ?? $clock)->toIso8601String(),
            );

            return true;
        });
    }

    private function processBreachItem(Tenant $tenant, string $itemId, Carbon $clock): ?string
    {
        return DB::connection('pgsql_write')->transaction(function () use ($tenant, $itemId, $clock): ?string {
            $locked = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($itemId);

            if (
                ! $locked instanceof ApprovalItem
                || ! in_array($locked->status, ['PENDING', 'ESCALATED'], true)
                || $locked->sla_paused_at !== null
                || $locked->sla_breached_at !== null
            ) {
                return null;
            }

            $breachAt = $locked->sla_breach_at ?? $locked->sla_due_at;
            if ($breachAt === null || $breachAt->gt($clock)) {
                return null;
            }

            $ref = $locked->subject_reference ?: $locked->subject_type;
            $previousTier = (int) $locked->tier_level;
            $rule = $this->workflow->resolveRule($tenant->id, (string) $locked->subject_type);
            $taSlaDays = $rule !== null ? (int) $rule->ta_sla_business_days : 1;

            // Anti-self-approval SoD: maker is strictly excluded from Tier 2 / Owner recipients
            $tier2Recipients = $this->notifications->tierApproverUserIds(
                tenantId: $tenant->id,
                tierLevel: 2,
                branchId: $locked->branch_id,
                excludeUserId: (string) $locked->maker_user_id,
            );

            if ($previousTier < 2) {
                $newSlaDue = $this->slaCalculator->addBusinessDays(
                    $tenant,
                    $taSlaDays,
                    $tenant->default_timezone ?: 'Asia/Jakarta',
                    $clock,
                );
                $thresholds = $this->slaCalculator->computeSlaThresholds($clock, $newSlaDue);

                $timeline = $this->timelineRecorder->append($locked, [
                    'action' => self::EVENT_AUTO_SLA_ESCALATION,
                    'actor_id' => null,
                    'actor_name' => 'System (SLA Scheduler)',
                    'role' => 'SYSTEM',
                    'rule_code' => self::EVENT_AUTO_SLA_ESCALATION,
                    'notes' => 'Auto-escalated from Tier 1 to Tier 2 (Tenant Admin / Owner) after breaching SLA deadline.',
                    'at' => $clock->toIso8601String(),
                ]);

                $locked->forceFill([
                    'tier_level' => 2,
                    'status' => 'ESCALATED',
                    'rule_code' => self::EVENT_AUTO_SLA_ESCALATION,
                    'sla_due_at' => $newSlaDue,
                    'sla_warning_at' => $thresholds['sla_warning_at'],
                    'sla_breach_at' => $thresholds['sla_breach_at'],
                    'sla_warning_sent_at' => null,
                    'sla_breached_at' => $clock,
                    'version' => (int) $locked->version + 1,
                    'timeline' => $timeline,
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $locked->branch_id,
                    actorId: null,
                    eventType: self::EVENT_AUTO_SLA_ESCALATION,
                    ruleCode: self::EVENT_AUTO_SLA_ESCALATION,
                    targetType: 'approval_item',
                    targetId: $locked->id,
                    auditMetadata: [
                        'previous_tier' => $previousTier,
                        'new_tier' => 2,
                        'subject_type' => $locked->subject_type,
                        'subject_reference' => $locked->subject_reference,
                        'breached_sla_at' => $breachAt->toIso8601String(),
                        'new_sla_due_at' => $newSlaDue->toIso8601String(),
                    ],
                );

                if ($tier2Recipients !== []) {
                    $this->notifications->notifyUsers($tenant->id, $tier2Recipients, [
                        'category' => 'APPROVAL',
                        'severity' => 'DANGER',
                        'title' => "Eskalasi Otomatis SLA: {$ref}",
                        'body' => "Dokumen {$ref} melewati batas SLA Tier 1 dan otomatis dieskalasikan ke Tier 2 / Owner.",
                        'branch_id' => $locked->branch_id,
                        'action_url' => "/approvals/{$locked->id}",
                        'target_type' => 'approval_item',
                        'target_id' => $locked->id,
                        'metadata' => [
                            'scope' => NotificationDispatcher::SCOPE_ROLE,
                            'kind' => 'auto_sla_escalation',
                            'tier_level' => 2,
                        ],
                    ]);
                }

                if ($locked->maker_user_id !== '' && ! in_array($locked->maker_user_id, $tier2Recipients, true)) {
                    $this->notifications->notifyUsers($tenant->id, [(string) $locked->maker_user_id], [
                        'category' => 'APPROVAL',
                        'severity' => 'WARNING',
                        'title' => "Pengajuan Dieskalasikan Otomatis: {$ref}",
                        'body' => "Pengajuan {$ref} melewati batas SLA cabang dan diteruskan ke Tenant Admin / Owner.",
                        'branch_id' => $locked->branch_id,
                        'action_url' => '/approvals?tab=my_submissions',
                        'target_type' => 'approval_item',
                        'target_id' => $locked->id,
                        'metadata' => [
                            'scope' => NotificationDispatcher::SCOPE_PERSONAL,
                            'kind' => 'auto_sla_escalation_maker',
                        ],
                    ]);
                }

                ApprovalItemUpdatedEvent::dispatch(
                    tenantId: $tenant->id,
                    approvalItemId: (string) $locked->id,
                    branchId: (string) $locked->branch_id,
                    makerUserId: (string) $locked->maker_user_id,
                    tierLevel: 2,
                    status: 'ESCALATED',
                    eventAction: self::EVENT_AUTO_SLA_ESCALATION,
                    version: (int) $locked->version,
                    updatedAt: ($locked->updated_at ?? $clock)->toIso8601String(),
                );

                return 'ESCALATED_TIER_2';
            }

            // Tier 2 item breached SLA: mark breached timestamp, record audit event, and send urgent alert once
            $timeline = $this->timelineRecorder->append($locked, [
                'action' => self::EVENT_AUTO_SLA_ESCALATION,
                'actor_id' => null,
                'actor_name' => 'System (SLA Scheduler)',
                'role' => 'SYSTEM',
                'rule_code' => self::EVENT_AUTO_SLA_ESCALATION,
                'notes' => 'Tier 2 SLA deadline breached; urgent escalation alert dispatched to Tenant Owner / Deputies.',
                'at' => $clock->toIso8601String(),
            ]);

            $locked->forceFill([
                'sla_breached_at' => $clock,
                'version' => (int) $locked->version + 1,
                'timeline' => $timeline,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: null,
                eventType: self::EVENT_AUTO_SLA_ESCALATION,
                ruleCode: self::EVENT_AUTO_SLA_ESCALATION,
                targetType: 'approval_item',
                targetId: $locked->id,
                auditMetadata: [
                    'stage' => 'TIER_2_SLA_BREACH',
                    'tier_level' => 2,
                    'subject_type' => $locked->subject_type,
                    'subject_reference' => $locked->subject_reference,
                    'breached_sla_at' => $breachAt->toIso8601String(),
                ],
            );

            if ($tier2Recipients !== []) {
                $this->notifications->notifyUsers($tenant->id, $tier2Recipients, [
                    'category' => 'APPROVAL',
                    'severity' => 'DANGER',
                    'title' => "SLA Tier 2 Terlampaui: {$ref}",
                    'body' => "Dokumen {$ref} telah melewati batas waktu SLA Tier 2 dan memerlukan tindakan segera.",
                    'branch_id' => $locked->branch_id,
                    'action_url' => "/approvals/{$locked->id}",
                    'target_type' => 'approval_item',
                    'target_id' => $locked->id,
                    'metadata' => [
                        'scope' => NotificationDispatcher::SCOPE_ROLE,
                        'kind' => 'auto_sla_breach_tier2',
                        'tier_level' => 2,
                    ],
                ]);
            }

            ApprovalItemUpdatedEvent::dispatch(
                tenantId: $tenant->id,
                approvalItemId: (string) $locked->id,
                branchId: (string) $locked->branch_id,
                makerUserId: (string) $locked->maker_user_id,
                tierLevel: (int) $locked->tier_level,
                status: (string) $locked->status,
                eventAction: self::EVENT_AUTO_SLA_ESCALATION,
                version: (int) $locked->version,
                updatedAt: ($locked->updated_at ?? $clock)->toIso8601String(),
            );

            return 'TIER_2_ALERTED';
        });
    }
}
