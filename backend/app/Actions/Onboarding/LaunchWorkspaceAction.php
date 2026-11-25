<?php

declare(strict_types=1);

namespace App\Actions\Onboarding;

use App\Models\ApprovalRule;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Onboarding\OnboardingWizardService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Step 7: Review Summary & Launch JapraERP Workspace (PRD 13 Step 7).
 */
final class LaunchWorkspaceAction
{
    public function __construct(
        private readonly OnboardingWizardService $wizard,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function execute(Tenant $tenant, User $actor, ?string $ipAddress = null): array
    {
        $branch = Branch::where('tenant_id', $tenant->id)->orderBy('created_at')->first();

        if ($branch === null) {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'status' => 'error',
                    'code' => 'ONBOARDING_INCOMPLETE',
                    'message' => 'At least one business unit and branch must be configured before launching.',
                ],
            ];
        }

        $completedAt = now();

        DB::transaction(function () use ($tenant, $branch, $actor, $completedAt, $ipAddress): void {
            // Ensure default approval rules exist even if Step 5 was bypassed via direct launch
            if (! ApprovalRule::where('tenant_id', $tenant->id)->exists()) {
                $this->wizard->upsertDefaultApprovalRules($tenant->id);
            }

            $tenant->update([
                'onboarding_step' => 7,
                'onboarding_completed_at' => $completedAt,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'ONBOARDING_COMPLETED',
                targetType: 'tenant',
                targetId: $tenant->id,
                auditMetadata: [
                    'entity_type' => $tenant->entity_type,
                    'sod_profile' => $tenant->sod_profile,
                    'is_single_approver_mode' => $tenant->is_single_approver_mode,
                    'has_sample_data' => $tenant->has_sample_data,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'workspace_launched',
                'onboarding_completed_at' => $completedAt->toIso8601String(),
                'destination_path' => '/dashboard',
            ],
        ];
    }
}

