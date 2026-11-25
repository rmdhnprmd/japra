<?php

declare(strict_types=1);

namespace App\Http\Controllers\Platform;

use App\Actions\Finance\ManageAccountingPeriodAction;
use App\Http\Controllers\Controller;
use App\Models\AccountingPeriod;
use App\Models\PlatformUser;
use App\Models\Tenant;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Platform Compliance Governance actions on admin.japra.com (e.g., 3rd+ Accounting Period Reopen Clearance).
 */
final class PlatformComplianceController extends Controller
{
    public function __construct(
        private readonly ManageAccountingPeriodAction $periodAction,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function decidePeriodReopen(Request $request, string $periodId): JsonResponse
    {
        /** @var PlatformUser|null $platformUser */
        $platformUser = $request->attributes->get('platform_user');
        if (! $platformUser instanceof PlatformUser) {
            return response()->json([
                'error' => 'UNAUTHENTICATED_PLATFORM',
                'message' => 'Platform authentication required.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        if (! in_array($platformUser->platform_role, ['SUPER_ADMIN', 'COMPLIANCE_OFFICER'], true)) {
            return response()->json([
                'error' => 'INSUFFICIENT_PLATFORM_ROLE',
                'message' => 'Only SUPER_ADMIN or COMPLIANCE_OFFICER may decide period reopen compliance clearances.',
            ], Response::HTTP_FORBIDDEN);
        }

        $validated = $request->validate([
            'decision' => ['required', 'string', 'in:APPROVE,REJECT'],
            'notes' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        $periodMeta = AccountingPeriod::on('pgsql_super_admin')->find($periodId);
        if (! $periodMeta instanceof AccountingPeriod) {
            return response()->json([
                'error' => 'PERIOD_NOT_FOUND',
                'message' => 'Accounting period not found.',
            ], Response::HTTP_NOT_FOUND);
        }

        $tenantId = (string) $periodMeta->tenant_id;
        $decision = strtoupper((string) $validated['decision']);
        $notes = trim((string) $validated['notes']);

        /** @var array{ok: bool, status?: int, error?: string, message?: string, period?: AccountingPeriod, approval_item_id?: ?string} $result */
        $result = DB::connection('pgsql_write')->transaction(function () use (
            $tenantId,
            $periodId,
            $platformUser,
            $decision,
            $notes,
        ): array {
            DB::connection('pgsql_write')->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

            $tenant = Tenant::query()->findOrFail($tenantId);
            $period = AccountingPeriod::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($periodId);

            return $this->periodAction->decideComplianceClearance(
                tenant: $tenant,
                period: $period,
                platformUserId: $platformUser->id,
                decision: $decision,
                notes: $notes,
            );
        });

        if (! $result['ok']) {
            return response()->json([
                'error' => $result['error'] ?? 'COMPLIANCE_DECISION_FAILED',
                'message' => $result['message'] ?? 'Unable to decide compliance clearance.',
            ], $result['status'] ?? Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $this->auditLogger->logPlatformEvent(
            platformUserId: $platformUser->id,
            action: $decision === 'APPROVE' ? 'PERIOD_REOPEN_COMPLIANCE_APPROVED' : 'PERIOD_REOPEN_COMPLIANCE_REJECTED',
            targetTenantId: $tenantId,
            targetType: 'accounting_period',
            targetId: $periodId,
            auditMetadata: [
                'decision' => $decision,
                'notes' => $notes,
                'approval_item_id' => $result['approval_item_id'] ?? null,
            ],
            ipAddress: $request->ip(),
        );

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: $periodMeta->branch_id,
            actorId: null,
            eventType: $decision === 'APPROVE' ? 'PERIOD_REOPEN_COMPLIANCE_APPROVED' : 'PERIOD_REOPEN_COMPLIANCE_REJECTED',
            targetType: 'accounting_period',
            targetId: $periodId,
            auditMetadata: [
                'platform_user_id' => $platformUser->id,
                'decision' => $decision,
                'notes' => $notes,
                'approval_item_id' => $result['approval_item_id'] ?? null,
            ],
            ipAddress: $request->ip(),
        );

        /** @var AccountingPeriod $updated */
        $updated = $result['period'];

        return response()->json([
            'period' => [
                'id' => $updated->id,
                'branch_id' => $updated->branch_id,
                'branch_name' => $updated->branch?->name,
                'period_year_month' => $updated->period_year_month,
                'status' => $updated->status,
                'reopen_count' => (int) $updated->reopen_count,
                'compliance_clearance_status' => $updated->compliance_clearance_status,
                'compliance_clearance_notes' => $updated->compliance_clearance_notes,
            ],
            'approval_item_id' => $result['approval_item_id'] ?? null,
        ]);
    }
}

