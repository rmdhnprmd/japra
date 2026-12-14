<?php

declare(strict_types=1);

use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\TenantNotification;
use App\Models\User;
use App\Services\Purchasing\PurchasingStageResponsibilityResolver;
use App\Services\Shared\Documents\DocumentResponsibilityResolver;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

/**
 * Bootstraps a STRICT-profile tenant with 2 branches and operational users
 * (TA, BM A, Purchasing A, Warehouse A, Accountant A, BM B, Purchasing B).
 *
 * @return array{
 *   tenant: Tenant,
 *   branch_a_id: string,
 *   branch_b_id: string,
 *   ta: User,
 *   bm_a: User,
 *   purchasing_a: User,
 *   warehouse_a: User,
 *   accountant_a: User,
 *   bm_b: User,
 *   purchasing_b: User,
 *   supplier_id: string
 * }
 */
function bootstrapDocumentReminderFixture(mixed $test): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin Strict',
            'email' => 'ta.trace@example.test',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Trace Reminder',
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
            'legal_name' => 'PT Trace Reminder',
            'display_name' => 'Trace Reminder',
            'slug' => 'trace-'.substr($tenantId, 0, 6),
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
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
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'WAREHOUSE_STAFF', 'ACCOUNTANT', 'HR_PAYROLL'],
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

    $createUser = static function (string $name, string $email, string $branchId, string $roleCode) use ($test, $roleIdsByCode): string {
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

        return (string) $res->json('member.id');
    };

    $supplierId = Uuid::v7()->toRfc4122();
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, static function ($conn) use ($tenantId, $supplierId): void {
        $conn->table('suppliers')->insert([
            'id' => $supplierId,
            'tenant_id' => $tenantId,
            'code' => 'SUP-001',
            'name' => 'PT Vendor Utama',
            'payment_terms_days' => 30,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    });

    $bmAId = $createUser('Budi Manager JKT', 'bm.jkt@example.test', $branchAId, 'BRANCH_MANAGER');
    $purchasingAId = $createUser('Siti Purchasing JKT', 'pur.jkt@example.test', $branchAId, 'PURCHASING');
    $warehouseAId = $createUser('Agus Warehouse JKT', 'wh.jkt@example.test', $branchAId, 'WAREHOUSE_STAFF');
    $accountantAId = $createUser('Dewi Accountant JKT', 'acc.jkt@example.test', $branchAId, 'ACCOUNTANT');
    $bmBId = $createUser('Rudi Manager BDG', 'bm.bdg@example.test', $branchBId, 'BRANCH_MANAGER');
    $purchasingBId = $createUser('Rina Purchasing BDG', 'pur.bdg@example.test', $branchBId, 'PURCHASING');
    $hrAId = $createUser('Sari HR JKT', 'hr.jkt@example.test', $branchAId, 'HR_PAYROLL');

    /** @var Tenant $tenant */
    $tenant = Tenant::on('pgsql_super_admin')->findOrFail($tenantId);

    $users = [
        'ta' => User::on('pgsql_super_admin')->findOrFail($taId),
        'bm_a' => User::on('pgsql_super_admin')->findOrFail($bmAId),
        'purchasing_a' => User::on('pgsql_super_admin')->findOrFail($purchasingAId),
        'warehouse_a' => User::on('pgsql_super_admin')->findOrFail($warehouseAId),
        'accountant_a' => User::on('pgsql_super_admin')->findOrFail($accountantAId),
        'bm_b' => User::on('pgsql_super_admin')->findOrFail($bmBId),
        'purchasing_b' => User::on('pgsql_super_admin')->findOrFail($purchasingBId),
        'hr_a' => User::on('pgsql_super_admin')->findOrFail($hrAId),
    ];

    auth('web')->logout();

    return [
        'tenant' => $tenant,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'ta' => $users['ta'],
        'bm_a' => $users['bm_a'],
        'purchasing_a' => $users['purchasing_a'],
        'warehouse_a' => $users['warehouse_a'],
        'accountant_a' => $users['accountant_a'],
        'bm_b' => $users['bm_b'],
        'purchasing_b' => $users['purchasing_b'],
        'hr_a' => $users['hr_a'],
        'supplier_id' => $supplierId,
    ];
}

it('resolves purchasing trace responsibility with SoD parity, sends reminders, and enforces 4-hour cooldown', function (): void {
    $fx = bootstrapDocumentReminderFixture($this);
    $tenantId = $fx['tenant']->id;
    $poId = Uuid::v7()->toRfc4122();
    $billId = Uuid::v7()->toRfc4122();

    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, static function ($conn) use ($fx, $tenantId, $poId, $billId): void {
        $conn->table('purchase_orders')->insert([
            'id' => $poId,
            'tenant_id' => $tenantId,
            'branch_id' => $fx['branch_a_id'],
            'supplier_id' => $fx['supplier_id'],
            'po_number' => 'PO-202612-0001',
            'status' => 'FULLY_RECEIVED',
            'total_amount' => 1110000,
            'created_by' => $fx['purchasing_a']->id,
            'approved_by' => $fx['bm_a']->id,
            'approved_at' => now()->subHour(),
            'created_at' => now()->subHours(2),
        ]);

        $conn->table('supplier_bills')->insert([
            'id' => $billId,
            'tenant_id' => $tenantId,
            'branch_id' => $fx['branch_a_id'],
            'supplier_id' => $fx['supplier_id'],
            'purchase_order_id' => $poId,
            'bill_number' => 'BILL-202612-0001',
            'status' => 'PENDING_VERIFICATION',
            'due_date' => now()->addDays(30)->toDateString(),
            'total_amount' => 1110000,
            'paid_amount' => 0,
            'created_by' => $fx['purchasing_a']->id,
            'submitted_at' => now()->subMinutes(30),
            'created_at' => now()->subMinutes(40),
        ]);
    });

    // 1. Purchasing A views Supplier Bill -> bill stage awaits Accountant A for 3-Way Verification
    Sanctum::actingAs($fx['purchasing_a']);
    $billRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/bills/{$billId}");
    $billRes->assertStatus(200);

    $steps = collect($billRes->json('data.trace.steps'))->keyBy('key');
    $billStep = $steps->get('bill');

    expect($billStep['next_responsibility']['action_label'])->toBe('3-Way Verification');
    expect($billStep['next_responsibility']['role_labels'])->toContain('Accountant');
    expect($billStep['next_responsibility']['is_viewer_eligible'])->toBeFalse();
    expect($billStep['next_responsibility']['sod_restricted'])->toBeTrue();
    expect(collect($billStep['next_responsibility']['eligible_users'])->pluck('id')->all())
        ->toBe([$fx['accountant_a']->id]);

    expect($billStep['next_action'])->toBeNull();
    expect($billStep['reminder']['can_remind'])->toBeTrue();
    expect($billStep['reminder']['document_type'])->toBe('SUPPLIER_BILL');
    expect($billStep['reminder']['document_id'])->toBe($billId);
    expect($billStep['reminder']['stage_key'])->toBe('bill');
    expect($billStep['reminder']['cooldown_minutes'])->toBe(240);
    expect($billStep['reminder']['next_available_at'])->toBeNull();

    // 2. Accountant A views the same bill -> sees "Your action required", Finance AP handoff CTA, and cannot remind themselves
    Sanctum::actingAs($fx['accountant_a']);
    $accRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/bills/{$billId}");
    $accRes->assertStatus(200);
    $accBillStep = collect($accRes->json('data.trace.steps'))->keyBy('key')->get('bill');

    expect($accBillStep['next_responsibility']['is_viewer_eligible'])->toBeTrue();
    expect($accBillStep['next_action'])->toBe([
        'label' => 'Verify 3-Way Match',
        'href' => "/finance/ap/{$billId}",
    ]);
    expect($accBillStep['reminder']['can_remind'])->toBeFalse();

    // Sole eligible user attempting to remind themselves -> 422
    Sanctum::actingAs($fx['accountant_a']);
    $selfRemind = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'SUPPLIER_BILL',
            'document_id' => $billId,
            'stage_key' => 'bill',
        ]);
    $selfRemind->assertStatus(422)
        ->assertJsonPath('error', 'NO_ELIGIBLE_RECIPIENTS');

    // 3. S-02 Anti-Existence-Oracle: cross-branch user (Purchasing B) receives 404 (not 403)
    // identically for valid Branch A UUIDs and random non-existent UUIDs; unauthorized HR role
    // receives 403 before DB lookup identically for valid and non-existent UUIDs.
    $missingId = Uuid::v7()->toRfc4122();
    foreach ([
        ['SUPPLIER_BILL', $billId, 'bill'],
        ['SUPPLIER_BILL', $missingId, 'bill'],
        ['PURCHASE_ORDER', $poId, 'po'],
        ['PURCHASE_ORDER', $missingId, 'po'],
    ] as [$docType, $docId, $stageKey]) {
        Sanctum::actingAs($fx['purchasing_b']);
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/documents/reminders', [
                'document_type' => $docType,
                'document_id' => $docId,
                'stage_key' => $stageKey,
            ])
            ->assertStatus(404)
            ->assertJsonPath('error', 'DOCUMENT_NOT_FOUND');
    }

    foreach ([
        ['SUPPLIER_BILL', $billId, 'bill'],
        ['SUPPLIER_BILL', $missingId, 'bill'],
        ['PURCHASE_ORDER', $poId, 'po'],
        ['PURCHASE_ORDER', $missingId, 'po'],
    ] as [$docType, $docId, $stageKey]) {
        Sanctum::actingAs($fx['hr_a']);
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/documents/reminders', [
                'document_type' => $docType,
                'document_id' => $docId,
                'stage_key' => $stageKey,
            ])
            ->assertStatus(403)
            ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');
    }

    // 4. Tenant Admin in STRICT View-Only mode CAN send reminder (oversight, isMutation: false)
    Sanctum::actingAs($fx['ta']);
    $remindOk = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'SUPPLIER_BILL',
            'document_id' => $billId,
            'stage_key' => 'bill',
        ]);
    $remindOk->assertStatus(200)
        ->assertJsonPath('data.recipient_count', 1)
        ->assertJsonPath('data.reminder.can_remind', false)
        ->assertJsonPath('data.reminder.last_reminded_by', 'Admin Strict');

    expect($remindOk->json('data.reminder.next_available_at'))->not->toBeNull();

    // Verify notification row persisted with category=APPROVAL and metadata.kind=document_reminder
    $notif = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, static function () use ($tenantId, $billId, $fx): ?TenantNotification {
        return TenantNotification::query()
            ->where('tenant_id', $tenantId)
            ->where('user_id', $fx['accountant_a']->id)
            ->where('target_type', 'SUPPLIER_BILL')
            ->where('target_id', $billId)
            ->first();
    });

    expect($notif)->not->toBeNull();
    expect($notif?->category)->toBe('APPROVAL');
    expect($notif?->action_url)->toBe("/finance/ap/{$billId}");
    expect($notif?->metadata['kind'] ?? null)->toBe('document_reminder');
    expect($notif?->metadata['stage_key'] ?? null)->toBe('bill');

    /** @var PurchasingStageResponsibilityResolver $stageResolver */
    $stageResolver = app(PurchasingStageResponsibilityResolver::class);
    $draftBill = new SupplierBill;
    $draftBill->id = Uuid::v7()->toRfc4122();
    $draftBill->tenant_id = $tenantId;
    $draftBill->branch_id = $fx['branch_a_id'];
    $draftBill->bill_number = 'BILL-DRAFT-URL';
    $draftBill->status = 'DRAFT';

    $resolvedDraftStage = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, static function () use ($stageResolver, $fx, $draftBill): ?array {
        return $stageResolver->resolveBillStage($fx['tenant'], null, $draftBill, 'active', $fx['purchasing_a']);
    });
    expect($resolvedDraftStage['action_url'] ?? null)->toBe("/purchasing/bills/{$draftBill->id}");

    // 5. Immediate duplicate reminder by Purchasing A -> 429 cooldown active
    Sanctum::actingAs($fx['purchasing_a']);
    $duplicate = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'SUPPLIER_BILL',
            'document_id' => $billId,
            'stage_key' => 'bill',
        ]);
    $duplicate->assertStatus(429)
        ->assertJsonPath('error', 'REMINDER_COOLDOWN_ACTIVE');
    expect($duplicate->json('next_available_at'))->not->toBeNull();

    // 6. PATH_1_STANDARD Payment Settlement parity: when bill is APPROVED after Accountant A verified it,
    // Accountant A MUST remain eligible to pay it (verified_by is NOT excluded on PATH_1_STANDARD)
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, static function ($conn) use ($billId, $fx): void {
        $conn->table('supplier_bills')
            ->where('id', $billId)
            ->update([
                'status' => 'APPROVED',
                'verified_by' => $fx['accountant_a']->id,
                'verified_at' => now()->subMinutes(10),
                'approved_by' => $fx['bm_a']->id,
                'approved_at' => now()->subMinutes(5),
            ]);
    });

    Sanctum::actingAs($fx['purchasing_a']);
    $approvedRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/bills/{$billId}");
    $approvedRes->assertStatus(200);
    $paymentStep = collect($approvedRes->json('data.trace.steps'))->keyBy('key')->get('payment');

    expect($paymentStep['next_responsibility']['action_label'])->toBe('AP Payment Settlement');
    expect(collect($paymentStep['next_responsibility']['eligible_users'])->pluck('id')->all())
        ->toContain($fx['accountant_a']->id);
});

it('excludes home-branch Active Deputies from Tier 2 approval responsibility per deputyConflictGuard', function (): void {
    $fx = bootstrapDocumentReminderFixture($this);
    $tenantId = $fx['tenant']->id;

    // Assign BM A (home branch A) and BM B (home branch B) as Active Deputies
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, static function ($conn) use ($tenantId, $fx): void {
        foreach ([$fx['bm_a']->id, $fx['bm_b']->id] as $deputyId) {
            $conn->table('deputy_assignments')->insert([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'delegator_admin_id' => $fx['ta']->id,
                'deputy_user_id' => $deputyId,
                'status' => 'ACTIVE',
                'starts_at' => now()->subHour(),
                'ends_at' => now()->addDays(3),
                'created_at' => now(),
            ]);
        }
    });

    /** @var DocumentResponsibilityResolver $resolver */
    $resolver = app(DocumentResponsibilityResolver::class);

    $result = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, static function () use ($resolver, $fx) {
        return $resolver->resolve(
            tenant: $fx['tenant'],
            branchId: $fx['branch_a_id'],
            actionLabel: 'Tier 2 PO Approval',
            approvalTier: 2,
            excludedUserIds: [$fx['purchasing_a']->id],
            viewer: $fx['purchasing_a'],
        );
    });

    // TA + BM B (from Branch B) are eligible; BM A (home branch A) is excluded by deputyConflictGuard
    expect($result->eligibleUserIds)->toContain($fx['ta']->id);
    expect($result->eligibleUserIds)->toContain($fx['bm_b']->id);
    expect($result->eligibleUserIds)->not->toContain($fx['bm_a']->id);
    expect($result->roleLabels)->toContain('Tenant Admin');
    expect($result->roleLabels)->toContain('Active Deputy');
});
