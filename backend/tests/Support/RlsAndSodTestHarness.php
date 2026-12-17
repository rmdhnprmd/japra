<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Data\StructuredBlockPayload;
use App\Enums\PeriodLockErrorCode;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
use Illuminate\Database\ConnectionInterface;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Throwable;

/**
 * Standard Sprint 0 Test Harness (Tech 07).
 * Verifies PostgreSQL FORCE ROW LEVEL SECURITY across 9 least-privilege roles,
 * immutability triggers, UU PDP PII redaction, Trial sample data purge,
 * DEFERRABLE GL balance trigger, SECURITY DEFINER resolvers, and 8-field SoD payload.
 */
final class RlsAndSodTestHarness
{
    public static function uuid7(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    public static function isPostgresRlsReady(): bool
    {
        try {
            $result = DB::connection('pgsql_migrator')->selectOne('SELECT 1 AS ok');

            return $result !== null && (int) $result->ok === 1;
        } catch (Throwable) {
            return false;
        }
    }

    /**
     * Execute a callback on a specific named PostgreSQL connection inside a transaction
     * with SET LOCAL app.current_tenant_id (and optional extra session settings).
     *
     * @template TReturn
     *
     * @param  callable(ConnectionInterface): TReturn  $callback
     * @param  array<string, string>  $localSettings
     * @return TReturn
     */
    public static function runAsRole(
        string $connectionName,
        ?string $tenantId,
        callable $callback,
        array $localSettings = [],
    ): mixed {
        $conn = DB::connection($connectionName);

        return $conn->transaction(static function () use ($conn, $tenantId, $callback, $localSettings) {
            if ($tenantId !== null) {
                $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);
            }

            foreach ($localSettings as $key => $value) {
                $conn->statement('SELECT set_config(?, ?, true)', [$key, $value]);
            }

            return $callback($conn);
        });
    }

    /**
     * Assert that a DB operation fails with a PostgreSQL error matching a substring.
     */
    public static function assertQueryFailsWith(callable $operation, string $expectedMessageFragment): void
    {
        try {
            $operation();
        } catch (QueryException $e) {
            expect($e->getMessage())->toContain($expectedMessageFragment);

            return;
        } catch (Throwable $e) {
            expect($e->getMessage())->toContain($expectedMessageFragment);

            return;
        }

        throw new \RuntimeException("Expected PostgreSQL failure containing '{$expectedMessageFragment}', but query succeeded.");
    }

    /**
     * Validate the canonical 8-attribute Structured Block Payload contract (Tech 02 & PRD 07).
     *
     * @return array<string, mixed>
     */
    public static function assertStructuredBlockPayload(
        RuleCode|SecurityErrorCode|PeriodLockErrorCode $code,
        string $category,
        string $overrideMode = 'NONE',
    ): array {
        $payload = new StructuredBlockPayload(
            ruleCode: $code,
            responseCategory: $category,
            i18nKey: 'sod.'.strtolower($code->value),
            userMessage: 'Action blocked by '.$code->value,
            nextStepActor: 'TENANT_ADMIN',
            nextStepActorCandidates: ['TENANT_ADMIN'],
            overridePolicy: [
                'mode' => $overrideMode,
                'can_override' => $overrideMode === 'SINGLE_OWNER_ALLOWED',
                'requires_pin_and_reason' => $overrideMode === 'SINGLE_OWNER_ALLOWED',
                'notifies_auditor_email' => $overrideMode === 'SINGLE_OWNER_ALLOWED',
            ],
            auditMetadata: ['source' => 'RlsAndSodTestHarness'],
        );

        $serialized = $payload->toArray();

        expect(array_keys($serialized))->toBe([
            'rule_code',
            'response_category',
            'i18n_key',
            'user_message',
            'next_step_actor',
            'next_step_actor_candidates',
            'override_policy',
            'audit_metadata',
        ]);

        expect($serialized['rule_code'])->toBe($code->value)
            ->and($serialized['override_policy']['mode'])->toBe($overrideMode);

        return $serialized;
    }
}
