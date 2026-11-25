<?php

declare(strict_types=1);

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Writes immutable audit entries on an independent database connection (pgsql_audit / app_audit_writer)
 * so security & SoD rejections persist even when TenantScope rolls back the main request transaction.
 */
final class SecurityAuditLogger
{
    /**
     * @param  array<string, mixed>  $auditMetadata
     */
    public function logTenantEvent(
        string $tenantId,
        ?string $branchId,
        ?string $actorId,
        string $eventType,
        ?string $ruleCode = null,
        ?string $targetType = null,
        ?string $targetId = null,
        array $auditMetadata = [],
        ?string $ipAddress = null,
        bool $isSampleData = false,
    ): string {
        $id = Uuid::v7()->toRfc4122();
        $conn = DB::connection('pgsql_audit');

        $conn->transaction(static function () use (
            $conn,
            $id,
            $tenantId,
            $branchId,
            $actorId,
            $eventType,
            $ruleCode,
            $targetType,
            $targetId,
            $auditMetadata,
            $ipAddress,
            $isSampleData,
        ): void {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);
            $conn->table('activity_logs')->insert([
                'id' => $id,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'actor_id' => $actorId,
                'event_type' => $eventType,
                'rule_code' => $ruleCode,
                'target_type' => $targetType,
                'target_id' => $targetId,
                'audit_metadata' => json_encode($auditMetadata, JSON_THROW_ON_ERROR),
                'ip_address' => $ipAddress,
                'is_sample_data' => $isSampleData,
            ]);
        });

        return $id;
    }

    /**
     * @param  array<string, mixed>  $auditMetadata
     */
    public function logPlatformEvent(
        ?string $platformUserId,
        string $action,
        ?string $targetTenantId = null,
        ?string $targetType = null,
        ?string $targetId = null,
        array $auditMetadata = [],
        ?string $ipAddress = null,
    ): string {
        $id = Uuid::v7()->toRfc4122();

        DB::connection('pgsql_super_admin')->table('platform_audit_logs')->insert([
            'id' => $id,
            'platform_user_id' => $platformUserId,
            'action' => $action,
            'target_tenant_id' => $targetTenantId,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'audit_metadata' => json_encode($auditMetadata, JSON_THROW_ON_ERROR),
            'ip_address' => $ipAddress,
        ]);

        return $id;
    }
}

