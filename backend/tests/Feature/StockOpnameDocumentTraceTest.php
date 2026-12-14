<?php

declare(strict_types=1);

use App\Models\Tenant;
use App\Models\TenantNotification;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function loginOpnameTraceUser(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])
        ->assertStatus(200);
}

/**
 * Bootstraps an active BUSINESS tenant with branch staff for Stock Opname Document Trace tests.
 *
 * @return array{
 *   tenant: Tenant,
 *   branch_id: string,
 *   ta: User,
 *   bm: User,
 *   warehouse: User,
 *   product_id: string
 * }
 */
function bootstrapOpnameTraceFixture(mixed $test): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin Opname Trace',
            'email' => 'ta.opn@example.test',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Opname Trace',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taId = (string) $signup->json('user.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Opname Trace',
            'display_name' => 'Opname Trace',
            'slug' => 'opn-'.substr($tenantId, 0, 6),
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Retail Unit',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'WAREHOUSE_STAFF', 'ACCOUNTANT'],
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS', 'sod_profile' => 'STRICT']);

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createUser = static function (string $name, string $email, string $roleCode) use ($test, $branchId, $roleIdsByCode): User {
        $res = $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $name,
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ]);
        $res->assertStatus(201);

        return User::on('pgsql_super_admin')->findOrFail((string) $res->json('member.id'));
    };

    $bm = $createUser('Manager JKT', 'bm.jkt.opn@example.test', 'BRANCH_MANAGER');
    $warehouse = $createUser('Warehouse JKT', 'wh.jkt.opn@example.test', 'WAREHOUSE_STAFF');

    /** @var Tenant $tenant */
    $tenant = Tenant::on('pgsql_super_admin')->findOrFail($tenantId);
    /** @var User $ta */
    $ta = User::on('pgsql_super_admin')->findOrFail($taId);

    loginOpnameTraceUser($test, 'wh.jkt.opn@example.test');
    $prodRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'KOPI-OPN-1KG',
            'name' => 'Kopi Arabika Opname 1kg',
            'base_uom' => 'Bag',
            'default_sell_price' => 150000,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $branchId)
        ->where('product_id', $productId)
        ->update(['on_hand_qty' => '20.0000', 'avg_unit_cost' => '50000.0000']);

    return [
        'tenant' => $tenant,
        'branch_id' => $branchId,
        'ta' => $ta,
        'bm' => $bm,
        'warehouse' => $warehouse,
        'product_id' => $productId,
    ];
}

it('builds stock opname document trace across IN_PROGRESS, PENDING_APPROVAL, and APPROVED with SLA, SoD, reminders, and Adjustment GL links', function (): void {
    $fx = bootstrapOpnameTraceFixture($this);

    // 1. Warehouse starts an IN_PROGRESS Stock Opname
    loginOpnameTraceUser($this, 'wh.jkt.opn@example.test');
    $startRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/opnames', [
            'branch_id' => $fx['branch_id'],
            'notes' => 'Cycle count December',
        ]);
    $startRes->assertStatus(201)
        ->assertJsonPath('data.status', 'IN_PROGRESS');

    $opnameId = (string) $startRes->json('data.id');

    // View detail as Branch Manager while IN_PROGRESS -> count step active, reminder allowed
    loginOpnameTraceUser($this, 'bm.jkt.opn@example.test');
    $inProgressShow = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/opnames/{$opnameId}");
    $inProgressShow->assertStatus(200)
        ->assertJsonPath('data.trace.flow_key', 'inventory_stock_opname')
        ->assertJsonPath('data.trace.flow_variant', 'standard')
        ->assertJsonPath('data.trace.current_stage_key', 'count')
        ->assertJsonPath('data.trace.current_document_id', $opnameId);

    $inProgressSteps = collect($inProgressShow->json('data.trace.steps'))->keyBy('key');
    expect($inProgressSteps->keys()->all())->toBe(['count', 'approval', 'posting']);
    expect($inProgressSteps->get('count')['status'])->toBe('active');
    expect($inProgressSteps->get('count')['next_responsibility']['action_label'])->toBe('Complete & Submit Stock Opname');
    expect(collect($inProgressSteps->get('count')['next_responsibility']['eligible_users'])->pluck('id')->all())
        ->toContain($fx['warehouse']->id);
    expect($inProgressSteps->get('count')['reminder']['can_remind'])->toBeTrue();
    expect($inProgressSteps->get('count')['reminder']['document_type'])->toBe('STOCK_OPNAME');
    expect($inProgressSteps->get('approval')['status'])->toBe('pending');
    expect($inProgressSteps->get('posting')['status'])->toBe('pending');

    // Send reminder for count stage -> 200, then repeat -> 429 cooldown active
    $remindCount = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'STOCK_OPNAME',
            'document_id' => $opnameId,
            'stage_key' => 'count',
        ]);
    $remindCount->assertStatus(200)
        ->assertJsonPath('data.reminder.can_remind', false);
    expect($remindCount->json('data.recipient_count'))->toBeGreaterThanOrEqual(1);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'STOCK_OPNAME',
            'document_id' => $opnameId,
            'stage_key' => 'count',
        ])
        ->assertStatus(429)
        ->assertJsonPath('error', 'REMINDER_COOLDOWN_ACTIVE');

    // 2. Warehouse records variance line (-2 bags = -Rp 100.000) and submits for approval
    loginOpnameTraceUser($this, 'wh.jkt.opn@example.test');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opnameId}/lines", [
            'lines' => [
                ['product_id' => $fx['product_id'], 'counted_qty' => 18, 'notes' => '2 damaged bags'],
            ],
        ])
        ->assertStatus(200);

    $submitRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opnameId}/submit");
    $submitRes->assertStatus(200)
        ->assertJsonPath('data.status', 'PENDING_APPROVAL');
    $approvalId = (string) $submitRes->json('approval_item_id');

    $pendingShow = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/opnames/{$opnameId}");
    $pendingShow->assertStatus(200)
        ->assertJsonPath('data.trace.current_stage_key', 'approval');
    expect($pendingShow->json('data.trace.sla'))->not->toBeNull();

    $pendingSteps = collect($pendingShow->json('data.trace.steps'))->keyBy('key');
    expect($pendingSteps->get('count')['status'])->toBe('completed');

    $approvalStep = $pendingSteps->get('approval');
    expect($approvalStep['status'])->toBe('active');
    expect($approvalStep['documents'])->toHaveCount(1);
    expect($approvalStep['documents'][0]['href'])->toBe("/approvals/{$approvalId}");
    expect($approvalStep['next_action']['label'])->toBe('Review Approval');
    expect($approvalStep['next_responsibility']['action_label'])->toBe('Approve Stock Opname');

    $approvalEligibleIds = collect($approvalStep['next_responsibility']['eligible_users'])->pluck('id')->all();
    expect($approvalEligibleIds)->toContain($fx['bm']->id);
    expect($approvalEligibleIds)->not->toContain($fx['warehouse']->id);

    // Warehouse reminds approvers on approval stage
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'STOCK_OPNAME',
            'document_id' => $opnameId,
            'stage_key' => 'approval',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.reminder.stage_key', 'approval');

    $notif = TenantNotification::on('pgsql_super_admin')
        ->where('tenant_id', $fx['tenant']->id)
        ->where('user_id', $fx['bm']->id)
        ->where('category', 'APPROVAL')
        ->where('target_id', $opnameId)
        ->latest('created_at')
        ->first();
    expect($notif)->not->toBeNull();
    expect($notif?->action_url)->toBe("/approvals/{$approvalId}");
    expect($notif?->metadata['kind'] ?? null)->toBe('document_reminder');

    // 3. Branch Manager approves -> APPROVED, 100% progress, Adjustment GL link
    loginOpnameTraceUser($this, 'bm.jkt.opn@example.test');
    $approveRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Variance verified on shelf',
        ]);
    expect($approveRes->status())->toBe(200, (string) $approveRes->getContent());

    $approvedShow = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/opnames/{$opnameId}");
    $approvedShow->assertStatus(200)
        ->assertJsonPath('data.status', 'APPROVED')
        ->assertJsonPath('data.trace.progress_percent', 100)
        ->assertJsonPath('data.trace.current_stage_key', 'posting');

    $approvedSteps = collect($approvedShow->json('data.trace.steps'))->keyBy('key');
    expect($approvedSteps->get('approval')['status'])->toBe('completed');
    $postingStep = $approvedSteps->get('posting');
    expect($postingStep['status'])->toBe('completed');
    expect($postingStep['status_label'])->toBe('Posted');
    expect($postingStep['documents'])->toHaveCount(1);
    expect($postingStep['documents'][0]['meta'])->toBe('Adjustment GL');
    expect($postingStep['documents'][0]['href'])->toStartWith('/finance/journals/');
});

it('marks stock opname approval and posting stages as cancelled without GL link when rejected', function (): void {
    $fx = bootstrapOpnameTraceFixture($this);

    loginOpnameTraceUser($this, 'wh.jkt.opn@example.test');
    $startRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/opnames', [
            'branch_id' => $fx['branch_id'],
        ])
        ->assertStatus(201);
    $opnameId = (string) $startRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opnameId}/lines", [
            'lines' => [
                ['product_id' => $fx['product_id'], 'counted_qty' => 17],
            ],
        ])
        ->assertStatus(200);

    $submitRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opnameId}/submit")
        ->assertStatus(200);
    $approvalId = (string) $submitRes->json('approval_item_id');

    loginOpnameTraceUser($this, 'bm.jkt.opn@example.test');
    $rejectRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/reject", [
            'version' => 1,
            'decision_notes' => 'Recount mismatch exceeds threshold',
        ]);
    expect($rejectRes->status())->toBe(200, (string) $rejectRes->getContent());

    $rejectedShow = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/opnames/{$opnameId}");
    $rejectedShow->assertStatus(200)
        ->assertJsonPath('data.status', 'REJECTED')
        ->assertJsonPath('data.trace.current_stage_key', 'approval');

    $steps = collect($rejectedShow->json('data.trace.steps'))->keyBy('key');
    expect($steps->get('count')['status'])->toBe('completed');
    expect($steps->get('approval')['status'])->toBe('cancelled');
    expect($steps->get('approval')['status_label'])->toBe('Rejected');
    expect($steps->get('posting')['status'])->toBe('cancelled');
    expect($steps->get('posting')['status_label'])->toBe('Not Posted');
    expect($steps->get('posting')['documents'])->toBe([]);
});
