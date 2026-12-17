<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Data\StructuredBlockPayload;
use App\Enums\SecurityErrorCode;
use App\Models\Tenant;
use App\Models\User;
use App\Models\WorkCalendar;
use App\Services\Auth\BuiltInRoles;
use App\Services\Auth\HandoffTicketService;
use App\Services\Security\PasswordPolicy;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Self-service 14-day Trial Signup (PRD 13 §1).
 * Enforces global 1 Email = 1 Tenant uniqueness via app_auth_lookup (409 EMAIL_ALREADY_REGISTERED_GLOBALLY)
 * and issues a 60s single-use onboarding handoff ticket.
 */
final class SignupTrialTenantAction
{
    public function __construct(
        private readonly HandoffTicketService $handoffTickets,
        private readonly PasswordPolicy $passwordPolicy,
    ) {}

    /**
     * @param  array{full_name: string, email: string, phone_number?: string|null, password: string, company_name?: string|null, selected_plan_intent?: string|null}  $input
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function execute(array $input): array
    {
        if ($passwordError = $this->passwordPolicy->validate($input['password'], isAdmin: true)) {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'status' => 'error',
                    'code' => $passwordError['code'],
                    'message' => $passwordError['message'],
                    'errors' => [
                        'password' => [$passwordError['message']],
                    ],
                ],
            ];
        }

        $normalizedEmail = strtolower(trim($input['email']));

        // 1. Pre-RLS global uniqueness check via app_auth_lookup (1 Email = 1 Tenant; explicit column for least-privilege grant)
        $emailExists = DB::connection('pgsql_auth_lookup')
            ->table('users')
            ->select(['id'])
            ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->first() !== null;

        if ($emailExists) {
            $payload = new StructuredBlockPayload(
                ruleCode: SecurityErrorCode::EMAIL_ALREADY_REGISTERED_GLOBALLY,
                responseCategory: 'BLOCK',
                i18nKey: 'auth.error.email_already_registered_globally',
                userMessage: 'This email address cannot be used for a new workspace registration. Please sign in or use a different work email.',
                nextStepActor: 'NONE',
                auditMetadata: ['reason' => 'global_email_uniqueness'],
            );

            return [
                'http_status' => Response::HTTP_CONFLICT,
                'body' => $payload->toArray(),
            ];
        }

        $companyName = trim((string) ($input['company_name'] ?? $input['full_name']));
        $slug = $this->generateUniqueSlug($companyName);
        $planIntent = strtoupper((string) ($input['selected_plan_intent'] ?? 'TRIAL'));
        if (! in_array($planIntent, ['TRIAL', 'BASIC', 'BUSINESS', 'ENTERPRISE', 'CUSTOM'], true)) {
            $planIntent = 'TRIAL';
        }

        $tenantId = Uuid::v7()->toRfc4122();
        $userId = Uuid::v7()->toRfc4122();

        $conn = DB::connection('pgsql_write');
        [$tenant, $user] = $conn->transaction(static function () use (
            $conn,
            $tenantId,
            $userId,
            $companyName,
            $slug,
            $planIntent,
            $input,
            $normalizedEmail,
        ): array {
            // Set tenant context BEFORE insert so FORCE RLS on tenants, roles, users, work_calendars succeeds
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

            $tenant = Tenant::on('pgsql_write')->create([
                'id' => $tenantId,
                'legal_name' => $companyName,
                'display_name' => $companyName,
                'slug' => $slug,
                'entity_type' => 'UMKM',
                'sod_profile' => 'LIGHT',
                'subscription_tier' => 'TRIAL',
                'selected_plan_intent' => $planIntent,
                'status' => 'TRIAL',
                'default_timezone' => 'Asia/Jakarta',
                'onboarding_step' => 1,
                'trial_ends_at' => now()->addDays(14),
            ]);

            $roleMap = BuiltInRoles::seedForTenant($tenantId);

            $user = User::on('pgsql_write')->create([
                'id' => $userId,
                'tenant_id' => $tenantId,
                'branch_id' => null,
                'full_name' => trim($input['full_name']),
                'email' => $normalizedEmail,
                'phone_number' => $input['phone_number'] ?? null,
                'password_hash' => Hash::make($input['password']),
                'is_mfa_enabled' => false,
                'email_verified_at' => now(),
                'status' => 'ACTIVE',
            ]);

            $conn->table('role_user')->insert([
                'tenant_id' => $tenantId,
                'user_id' => $userId,
                'role_id' => $roleMap['TENANT_ADMIN'],
            ]);

            WorkCalendar::on('pgsql_write')->create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'working_days' => '{1,2,3,4,5}',
                'workday_start' => '08:00:00',
                'workday_end' => '17:00:00',
            ]);

            return [$tenant, $user];
        });

        $handoffCode = $this->handoffTickets->issue('onboarding_handoff', [
            'user_id' => $user->id,
            'tenant_id' => $tenant->id,
        ]);

        return [
            'http_status' => Response::HTTP_CREATED,
            'body' => [
                'status' => 'signup_completed',
                'tenant' => [
                    'id' => $tenant->id,
                    'slug' => $tenant->slug,
                    'status' => $tenant->status,
                    'selected_plan_intent' => $tenant->selected_plan_intent,
                    'trial_ends_at' => $tenant->trial_ends_at?->toIso8601String(),
                ],
                'user' => [
                    'id' => $user->id,
                    'full_name' => $user->full_name,
                    'email' => $user->email,
                ],
                'handoff_code' => $handoffCode,
                'redirect_path' => "/onboarding?handoff_code={$handoffCode}",
            ],
        ];
    }

    private function generateUniqueSlug(string $seed): string
    {
        $base = Str::slug($seed);
        if ($base === '') {
            $base = 'workspace';
        }
        $base = substr($base, 0, 60);
        $candidate = $base;
        $attempt = 0;

        while (
            DB::connection('pgsql_auth_lookup')
                ->table('tenants')
                ->select(['id'])
                ->whereRaw('LOWER(slug) = ?', [strtolower($candidate)])
                ->first() !== null
        ) {
            $attempt++;
            $candidate = "{$base}-".random_int(100, 999);
            if ($attempt > 10) {
                $candidate = "{$base}-".substr(str_replace('-', '', Uuid::v7()->toRfc4122()), -6);
                break;
            }
        }

        return $candidate;
    }
}
