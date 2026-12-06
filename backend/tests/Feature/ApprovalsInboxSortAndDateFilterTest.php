<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

it('supports smart tab default sorts, explicit server-side sort, and date-range filtering on approvals inbox', function (): void {
    $signup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Owner Sort QA',
            'email' => 'owner.sort@japra.test',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Sort Approval QA',
        ]);
    $signup->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $userId = (string) $signup->json('user.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'CV',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Sort Approval QA',
            'display_name' => 'PT Sort Approval QA',
            'slug' => 'pt-sort-qa-'.substr($tenantId, 0, 6),
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Unit Utama',
            'unit_type' => 'RETAIL',
        ])
        ->assertStatus(200);

    $step3 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Pusat',
            'code' => 'HQ-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchId = (string) $step3->json('branch.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF'],
        ])
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', [
            'preset' => 'MODERATE',
        ])
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    $now = now()->utc();

    // Seed 2 pending items (different amounts and SLA due times) and 2 history items (different decided_at dates)
    DB::connection('pgsql_super_admin')->table('approval_items')->insert([
        [
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'subject_type' => 'SALES_ORDER',
            'subject_id' => Uuid::v7()->toRfc4122(),
            'subject_reference' => 'SO-SMALL-LATE',
            'subject_summary' => 'Small amount, later SLA',
            'maker_user_id' => $userId,
            'amount' => '1500000.0000',
            'tier_level' => 1,
            'status' => 'PENDING',
            'resubmit_count' => 0,
            'version' => 1,
            'first_submitted_at' => $now->copy()->subHours(2),
            'sla_due_at' => $now->copy()->addHours(12),
            'decided_by' => null,
            'decided_at' => null,
            'timeline' => json_encode([]),
            'is_sample_data' => false,
            'created_at' => $now->copy()->subHours(2),
            'updated_at' => $now->copy()->subHours(2),
        ],
        [
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'subject_type' => 'SALES_ORDER',
            'subject_id' => Uuid::v7()->toRfc4122(),
            'subject_reference' => 'SO-BIG-URGENT',
            'subject_summary' => 'Big amount, urgent SLA',
            'maker_user_id' => $userId,
            'amount' => '9500000.0000',
            'tier_level' => 1,
            'status' => 'PENDING',
            'resubmit_count' => 0,
            'version' => 1,
            'first_submitted_at' => $now->copy()->subHours(5),
            'sla_due_at' => $now->copy()->addHours(2),
            'decided_by' => null,
            'decided_at' => null,
            'timeline' => json_encode([]),
            'is_sample_data' => false,
            'created_at' => $now->copy()->subHours(5),
            'updated_at' => $now->copy()->subHours(5),
        ],
        [
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'subject_type' => 'PURCHASE_ORDER',
            'subject_id' => Uuid::v7()->toRfc4122(),
            'subject_reference' => 'PO-HIST-OLD',
            'subject_summary' => 'Older decided history item',
            'maker_user_id' => $userId,
            'amount' => '3000000.0000',
            'tier_level' => 1,
            'status' => 'APPROVED',
            'resubmit_count' => 0,
            'version' => 2,
            'first_submitted_at' => $now->copy()->subDays(20),
            'sla_due_at' => $now->copy()->subDays(19),
            'decided_by' => $userId,
            'decided_at' => $now->copy()->subDays(18),
            'timeline' => json_encode([]),
            'is_sample_data' => false,
            'created_at' => $now->copy()->subDays(20),
            'updated_at' => $now->copy()->subDays(18),
        ],
        [
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'subject_type' => 'PURCHASE_ORDER',
            'subject_id' => Uuid::v7()->toRfc4122(),
            'subject_reference' => 'PO-HIST-NEW',
            'subject_summary' => 'Recent decided history item',
            'maker_user_id' => $userId,
            'amount' => '1000000.0000',
            'tier_level' => 1,
            'status' => 'REJECTED',
            'resubmit_count' => 0,
            'version' => 2,
            'first_submitted_at' => $now->copy()->subDays(2),
            'sla_due_at' => $now->copy()->subDay(),
            'decided_by' => $userId,
            'decided_at' => $now->copy()->subDay(),
            'timeline' => json_encode([]),
            'is_sample_data' => false,
            'created_at' => $now->copy()->subDays(2),
            'updated_at' => $now->copy()->subDay(),
        ],
    ]);

    // 1. Pending default sort: SLA ASC (urgent first)
    $pendingDefault = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=pending')
        ->assertStatus(200);
    expect(collect($pendingDefault->json('items'))->pluck('subject_reference')->all())
        ->toBe(['SO-BIG-URGENT', 'SO-SMALL-LATE']);

    // 2. Pending explicit amount ASC
    $pendingAmountAsc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=pending&sort=amount&dir=asc')
        ->assertStatus(200);
    expect(collect($pendingAmountAsc->json('items'))->pluck('subject_reference')->all())
        ->toBe(['SO-SMALL-LATE', 'SO-BIG-URGENT']);

    // 3. Pending explicit date DESC (newest submitted first)
    $pendingDateDesc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=pending&sort=date&dir=desc')
        ->assertStatus(200);
    expect(collect($pendingDateDesc->json('items'))->pluck('subject_reference')->all())
        ->toBe(['SO-SMALL-LATE', 'SO-BIG-URGENT']);

    // 4. History default sort: decided_at DESC (newest decided first — fixes B-06)
    $historyDefault = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=history')
        ->assertStatus(200);
    expect(collect($historyDefault->json('items'))->pluck('subject_reference')->all())
        ->toBe(['PO-HIST-NEW', 'PO-HIST-OLD']);

    // 5. History explicit amount DESC
    $historyAmountDesc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=history&sort=amount&dir=desc')
        ->assertStatus(200);
    expect(collect($historyAmountDesc->json('items'))->pluck('subject_reference')->all())
        ->toBe(['PO-HIST-OLD', 'PO-HIST-NEW']);

    // 6. History date_from filter excludes 18-day-old record and keeps filter_counts aligned
    $dateFrom = $now->copy()->timezone('Asia/Jakarta')->subDays(7)->format('Y-m-d');
    $historyLast7d = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/approvals?tab=history&date_from={$dateFrom}")
        ->assertStatus(200);
    expect(collect($historyLast7d->json('items'))->pluck('subject_reference')->all())
        ->toBe(['PO-HIST-NEW']);
    expect($historyLast7d->json('filter_counts.ALL'))->toBe(1);
    expect($historyLast7d->json('filter_counts.REJECTED'))->toBe(1);
    expect($historyLast7d->json('filter_counts.APPROVED'))->toBe(0);

    // 7. Explicit document, party, submitter, and status sorts on pending & history
    $pendingDocDesc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=pending&sort=document&dir=desc')
        ->assertStatus(200);
    expect(collect($pendingDocDesc->json('items'))->pluck('subject_reference')->all())
        ->toBe(['SO-SMALL-LATE', 'SO-BIG-URGENT']);

    $historyStatusAsc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=history&sort=status&dir=asc')
        ->assertStatus(200);
    expect(collect($historyStatusAsc->json('items'))->pluck('subject_reference')->all())
        ->toBe(['PO-HIST-OLD', 'PO-HIST-NEW']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=my_submissions&sort=submitter&dir=asc')
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=pending&sort=party&dir=asc')
        ->assertStatus(200);

    // 8. Invalid date params are safely ignored without 500
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=history&date_from=not-a-date&date_to=2026-99-99')
        ->assertStatus(200);
});
