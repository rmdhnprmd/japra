<?php

declare(strict_types=1);

use App\Models\Tenant;
use App\Models\TenantNotification;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

/**
 * Bootstraps an active BUSINESS tenant with 2 branches and operational staff for Branch Transfer Document Trace tests.
 *
 * @return array{
 *   tenant: Tenant,
 *   unit_id: string,
 *   branch_a_id: string,
 *   branch_b_id: string,
 *   ta: User,
 *   bm_a: User,
 *   warehouse_a: User,
 *   bm_b: User,
 *   warehouse_b: User,
 *   product_id: string
 * }
 */
function bootstrapTransferTraceFixture(mixed $test): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin Transfer Trace',
            'email' => 'ta.trf@example.test',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Transfer Trace',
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
            'legal_name' => 'PT Transfer Trace',
            'display_name' => 'Transfer Trace',
            'slug' => 'trf-'.substr($tenantId, 0, 6),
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
    $unitId = (string) $step2->json('business_unit.id');

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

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

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'name' => 'Cabang Bandung',
            'code' => 'BDG-01',
            'timezone' => 'Asia/Jakarta',
        ]);
    $branchBRes->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createUser = static function (string $name, string $email, string $branchId, string $roleCode) use ($test, $roleIdsByCode): User {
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

    $bmA = $createUser('Manager JKT', 'bm.jkt.trf@example.test', $branchAId, 'BRANCH_MANAGER');
    $warehouseA = $createUser('Warehouse JKT', 'wh.jkt.trf@example.test', $branchAId, 'WAREHOUSE_STAFF');
    $bmB = $createUser('Manager BDG', 'bm.bdg.trf@example.test', $branchBId, 'BRANCH_MANAGER');
    $warehouseB = $createUser('Warehouse BDG', 'wh.bdg.trf@example.test', $branchBId, 'WAREHOUSE_STAFF');

    /** @var Tenant $tenant */
    $tenant = Tenant::on('pgsql_super_admin')->findOrFail($tenantId);
    /** @var User $ta */
    $ta = User::on('pgsql_super_admin')->findOrFail($taId);

    Sanctum::actingAs($warehouseA);
    $prodRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'KOPI-TRACE-1KG',
            'name' => 'Kopi Arabika Trace 1kg',
            'base_uom' => 'Bag',
            'default_sell_price' => 150000,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $branchAId)
        ->where('product_id', $productId)
        ->update(['on_hand_qty' => '25.0000', 'avg_unit_cost' => '80000.0000']);

    return [
        'tenant' => $tenant,
        'unit_id' => $unitId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'ta' => $ta,
        'bm_a' => $bmA,
        'warehouse_a' => $warehouseA,
        'bm_b' => $bmB,
        'warehouse_b' => $warehouseB,
        'product_id' => $productId,
    ];
}

it('builds standalone branch transfer document trace across DRAFT, IN_TRANSIT, and RECEIVED with SoD responsibility, GL links, and reminders', function (): void {
    $fx = bootstrapTransferTraceFixture($this);

    // 1. Warehouse A creates INTERNAL_UNIT transfer (starts in DRAFT)
    Sanctum::actingAs($fx['warehouse_a']);
    $createRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/transfers', [
            'destination_branch_id' => $fx['branch_b_id'],
            'transfer_scope' => 'INTERNAL_UNIT',
            'lines' => [['product_id' => $fx['product_id'], 'requested_qty' => 5]],
        ]);
    $createRes->assertStatus(201)
        ->assertJsonPath('data.status', 'DRAFT');

    $transferId = (string) $createRes->json('data.id');
    $lineId = (string) $createRes->json('data.lines.0.id');

    // View detail as Destination BM B -> sees standalone trace awaiting Origin Dispatch, can send reminder
    Sanctum::actingAs($fx['bm_b']);
    $draftShow = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/transfers/{$transferId}");
    $draftShow->assertStatus(200)
        ->assertJsonPath('data.trace.flow_key', 'inventory_branch_transfer')
        ->assertJsonPath('data.trace.flow_variant', 'standalone')
        ->assertJsonPath('data.trace.current_stage_key', 'dispatch')
        ->assertJsonPath('data.trace.current_document_id', $transferId);

    $draftSteps = collect($draftShow->json('data.trace.steps'))->keyBy('key');
    expect($draftSteps->keys()->all())->toBe(['request', 'dispatch', 'receive']);
    expect($draftSteps->get('request')['status'])->toBe('completed');
    expect($draftSteps->get('dispatch')['status'])->toBe('active');
    expect($draftSteps->get('dispatch')['next_responsibility']['action_label'])->toBe('Dispatch Transfer');
    expect(collect($draftSteps->get('dispatch')['next_responsibility']['eligible_users'])->pluck('id')->all())
        ->toContain($fx['warehouse_a']->id);
    expect($draftSteps->get('dispatch')['reminder']['can_remind'])->toBeTrue();
    expect($draftSteps->get('dispatch')['reminder']['document_type'])->toBe('BRANCH_TRANSFER');
    expect($draftSteps->get('receive')['status'])->toBe('pending');

    // Send reminder for dispatch stage
    $remindDispatch = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'BRANCH_TRANSFER',
            'document_id' => $transferId,
            'stage_key' => 'dispatch',
        ]);
    $remindDispatch->assertStatus(200)
        ->assertJsonPath('data.reminder.can_remind', false);
    expect($remindDispatch->json('data.recipient_count'))->toBeGreaterThanOrEqual(1);

    // Repeat dispatch reminder immediately -> 429 cooldown active
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'BRANCH_TRANSFER',
            'document_id' => $transferId,
            'stage_key' => 'dispatch',
        ])
        ->assertStatus(429)
        ->assertJsonPath('error', 'REMINDER_COOLDOWN_ACTIVE');

    // 2. Origin Warehouse A dispatches -> IN_TRANSIT + Dispatch GL link + Anti-Self-Receive SoD on receive stage
    Sanctum::actingAs($fx['warehouse_a']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/transfers/{$transferId}/dispatch")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'IN_TRANSIT');

    $transitShow = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/transfers/{$transferId}");
    $transitShow->assertStatus(200)
        ->assertJsonPath('data.trace.current_stage_key', 'receive');

    $transitSteps = collect($transitShow->json('data.trace.steps'))->keyBy('key');
    $dispatchStep = $transitSteps->get('dispatch');
    $receiveStep = $transitSteps->get('receive');

    expect($dispatchStep['status'])->toBe('completed');
    expect($dispatchStep['documents'])->toHaveCount(1);
    expect($dispatchStep['documents'][0]['meta'])->toBe('Dispatch GL');
    expect($dispatchStep['documents'][0]['href'])->toStartWith('/finance/journals/');

    expect($receiveStep['status'])->toBe('active');
    expect($receiveStep['next_responsibility']['action_label'])->toBe('Receive Transfer');
    $receiveEligibleIds = collect($receiveStep['next_responsibility']['eligible_users'])->pluck('id')->all();
    expect($receiveEligibleIds)->toContain($fx['warehouse_b']->id);
    expect($receiveEligibleIds)->not->toContain($fx['warehouse_a']->id);

    // Origin Warehouse A reminds Destination team on receive stage
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'BRANCH_TRANSFER',
            'document_id' => $transferId,
            'stage_key' => 'receive',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.reminder.stage_key', 'receive');

    $notif = TenantNotification::on('pgsql_super_admin')
        ->where('tenant_id', $fx['tenant']->id)
        ->where('user_id', $fx['warehouse_b']->id)
        ->where('category', 'APPROVAL')
        ->where('target_id', $transferId)
        ->latest('created_at')
        ->first();
    expect($notif)->not->toBeNull();
    expect($notif?->action_url)->toBe("/inventory/transfers/{$transferId}");
    expect($notif?->metadata['kind'] ?? null)->toBe('document_reminder');

    // 3. Destination Warehouse B receives in full -> 100% progress + Receipt GL link
    Sanctum::actingAs($fx['warehouse_b']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/transfers/{$transferId}/receive", [
            'lines' => [['line_id' => $lineId, 'received_qty' => 5]],
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'RECEIVED');

    $receivedShow = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/transfers/{$transferId}");
    $receivedShow->assertStatus(200)
        ->assertJsonPath('data.trace.progress_percent', 100)
        ->assertJsonPath('data.trace.current_stage_key', 'receive');

    $finalReceiveStep = collect($receivedShow->json('data.trace.steps'))->keyBy('key')->get('receive');
    expect($finalReceiveStep['status'])->toBe('completed');
    expect($finalReceiveStep['status_label'])->toBe('Received');
    expect($finalReceiveStep['documents'])->toHaveCount(1);
    expect($finalReceiveStep['documents'][0]['meta'])->toBe('Receipt GL');
    expect($finalReceiveStep['documents'][0]['href'])->toStartWith('/finance/journals/');
});

it('builds standard approval-gated branch transfer trace with SLA and maker exclusion when submit_for_approval is enabled', function (): void {
    $fx = bootstrapTransferTraceFixture($this);

    Sanctum::actingAs($fx['warehouse_a']);
    $createRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/transfers', [
            'destination_branch_id' => $fx['branch_b_id'],
            'transfer_scope' => 'INTERNAL_UNIT',
            'submit_for_approval' => true,
            'lines' => [['product_id' => $fx['product_id'], 'requested_qty' => 4]],
        ]);
    $createRes->assertStatus(201)
        ->assertJsonPath('data.status', 'PENDING_APPROVAL');

    $transferId = (string) $createRes->json('data.id');

    $showRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/transfers/{$transferId}");
    $showRes->assertStatus(200)
        ->assertJsonPath('data.trace.flow_variant', 'standard')
        ->assertJsonPath('data.trace.current_stage_key', 'approval');

    expect($showRes->json('data.trace.sla'))->not->toBeNull();

    $steps = collect($showRes->json('data.trace.steps'))->keyBy('key');
    expect($steps->keys()->all())->toBe(['request', 'approval', 'dispatch', 'receive']);

    $approvalStep = $steps->get('approval');
    expect($approvalStep['status'])->toBe('active');
    expect($approvalStep['documents'])->toHaveCount(1);
    expect($approvalStep['documents'][0]['href'])->toStartWith('/approvals/');
    expect($approvalStep['next_action']['label'])->toBe('Review Approval');
    expect($approvalStep['next_responsibility']['action_label'])->toBe('Approve Branch Transfer');
    expect(collect($approvalStep['next_responsibility']['eligible_users'])->pluck('id')->all())
        ->not->toContain($fx['warehouse_a']->id);

    expect($steps->get('dispatch')['status'])->toBe('pending');
    expect($steps->get('receive')['status'])->toBe('pending');
});
