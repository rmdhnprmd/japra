<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use App\Models\User;
use App\Services\TenantContext;
use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;

/**
 * Reads real-time approval badge counts directly from PostgreSQL Primary (pgsql_write)
 * with zero replication lag (PRD 16 §4.2 & §7.2), unless running inside a read-only support session.
 */
final class RealtimeApprovalCounterService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
    ) {}

    /**
     * @return array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}
     */
    public function read(string $tenantId, User $actor, bool $isTa): array
    {
        $connName = $this->tenantContext->isSupportSession() ? 'pgsql_read' : 'pgsql_write';
        $conn = DB::connection($connName);

        // If we are already on the exact same connection with an active TenantScope transaction, query directly
        if ($connName === ($this->tenantContext->connectionName() ?? 'pgsql_write') && $conn->transactionLevel() > 0) {
            return $this->queryApprovalCountsOn($conn, $tenantId, $actor, $isTa);
        }

        return $conn->transaction(function () use ($conn, $tenantId, $actor, $isTa): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

            return $this->queryApprovalCountsOn($conn, $tenantId, $actor, $isTa);
        });
    }

    /**
     * @return array{ta_escalations: int, ta_overdue: int, branch_pending: int, my_submissions: int}
     */
    private function queryApprovalCountsOn(Connection $conn, string $tenantId, User $actor, bool $isTa): array
    {
        $taEscalations = 0;
        $taOverdue = 0;

        if ($isTa) {
            $taEscalations = (int) $conn->table('approval_items')
                ->where('tenant_id', $tenantId)
                ->where('tier_level', 2)
                ->whereIn('status', ['PENDING', 'ESCALATED'])
                ->count();

            $taOverdue = (int) $conn->table('approval_items')
                ->where('tenant_id', $tenantId)
                ->where('tier_level', 2)
                ->whereIn('status', ['PENDING', 'ESCALATED'])
                ->whereNull('sla_paused_at')
                ->where('sla_due_at', '<', now())
                ->count();
        }

        $branchPending = 0;
        if (! $isTa && $actor->branch_id !== null) {
            $branchPending = (int) $conn->table('approval_items')
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $actor->branch_id)
                ->where('tier_level', 1)
                ->where('status', 'PENDING')
                ->count();
        }

        $mySubmissions = (int) $conn->table('approval_items')
            ->where('tenant_id', $tenantId)
            ->where('maker_user_id', $actor->id)
            ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
            ->count();

        return [
            'ta_escalations' => $taEscalations,
            'ta_overdue' => $taOverdue,
            'branch_pending' => $branchPending,
            'my_submissions' => $mySubmissions,
        ];
    }
}
