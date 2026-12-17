<?php

declare(strict_types=1);

use App\Actions\Sales\ApplyCustomerCreditAction;
use App\Models\ApprovalItem;
use App\Models\AssetMaintenanceTicket;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\DebitNote;
use App\Models\FixedAsset;
use App\Models\Product;
use App\Models\Project;
use App\Models\ProjectMilestone;
use App\Models\PurchaseRequisition;
use App\Models\PurchaseRequisitionLine;
use App\Models\Role;
use App\Models\SalesInvoice;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Assets\AssetSerializer;
use App\Services\Projects\ProjectSerializer;
use App\Services\Sod\RoleCombinationEvaluator;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function lvl2_bootstrapWorkspace(mixed $test, string $tag = 'lvl2'): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "ta-{$tag}-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'TA Level2',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
            'company_name' => "PT Level2 {$tag} {$run}",
        ]);
    $signup->assertCreated();

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower("lvl2-{$tag}-".substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT Level2 {$tag} {$run}",
            'display_name' => "PT Level2 {$tag} {$run}",
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertOk();

    $buId = (string) $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ])
        ->assertOk()
        ->json('business_unit.id');

    $branch1Id = (string) $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang JKT',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])
        ->assertOk()
        ->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'CRM', 'PROJECTS', 'ASSET_MAINTENANCE'],
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'ACCOUNTANT', 'WAREHOUSE_STAFF', 'SALES_STAFF', 'PROJECT_STAFF'],
        ])
        ->assertOk();

    $step5 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertOk();

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['subscription_tier' => 'BUSINESS', 'status' => 'ACTIVE']);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    $branch2 = Branch::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'name' => 'Cabang SBY',
        'code' => 'SBY-01',
        'timezone' => 'Asia/Jakarta',
        'is_active' => true,
        'is_sample_data' => false,
    ]);

    return [
        'tenant_id' => $tenantId,
        'ta_id' => $taUserId,
        'ta_email' => $adminEmail,
        'bu_id' => $buId,
        'branch1_id' => $branch1Id,
        'branch2_id' => $branch2->id,
        'step5_rules' => $step5->json('approval_rules'),
    ];
}

function lvl2_createUser(string $tenantId, string $branchId, string $roleCode, string $email, string $name): User
{
    $role = Role::query()->where('tenant_id', $tenantId)->where('code', $roleCode)->firstOrFail();
    $user = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => $name,
        'email' => $email,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $user->roles()->attach($role->id, ['tenant_id' => $tenantId]);

    return $user;
}

function lvl2_loginAs(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout', []);
    $test->flushSession();
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])
        ->assertOk();
}

it('provisions 8 canonical approval rule categories, exposes scope metadata, and resolves level 2 aliases & tightening', function (): void {
    $ctx = lvl2_bootstrapWorkspace($this, 'rules8');
    $run = bin2hex(random_bytes(3));
    $purchaser = lvl2_createUser($ctx['tenant_id'], $ctx['branch1_id'], 'PURCHASING', "pur-{$run}@japra-test.id", 'Purchasing JKT');

    expect($ctx['step5_rules'])->toHaveCount(8);

    // Controls overview lists all 8 categories with governed_subject_types & scope_summary
    $controls = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/controls')
        ->assertOk();

    $rules = collect($controls->json('approval_rules'));
    expect($rules)->toHaveCount(8);
    expect($rules->pluck('transaction_type')->all())->toEqualCanonicalizing([
        'PURCHASE_ORDER',
        'SUPPLIER_BILL',
        'B2B_SALES',
        'POS_VOID',
        'STOCK_ADJUSTMENT',
        'FINANCE_JOURNAL',
        'CUSTOMER_REFUND',
        'PROJECTS_ASSETS',
    ]);

    $poRule = $rules->firstWhere('transaction_type', 'PURCHASE_ORDER');
    expect($poRule['governed_subject_types'])->toContain('PO', 'PURCHASE_REQUISITION', 'DEBIT_NOTE', 'SUPPLIER_BANK_CHANGE');
    expect((string) $poRule['scope_summary'])->not->toBe('');

    // Verify resolveRule maps Level 2 aliases onto canonical buckets instead of alphabetical B2B_SALES fallback
    /** @var ApprovalWorkflowService $workflow */
    $workflow = app(ApprovalWorkflowService::class);
    expect($workflow->resolveRule($ctx['tenant_id'], 'PURCHASE_REQUISITION')?->transaction_type)->toBe('PURCHASE_ORDER');
    expect($workflow->resolveRule($ctx['tenant_id'], 'DEBIT_NOTE')?->transaction_type)->toBe('PURCHASE_ORDER');
    expect($workflow->resolveRule($ctx['tenant_id'], 'MANUAL_JOURNAL')?->transaction_type)->toBe('FINANCE_JOURNAL');
    expect($workflow->resolveRule($ctx['tenant_id'], 'PERIOD_LOCK')?->transaction_type)->toBe('FINANCE_JOURNAL');
    expect($workflow->resolveRule($ctx['tenant_id'], 'CUSTOMER_REFUND')?->transaction_type)->toBe('CUSTOMER_REFUND');
    expect($workflow->resolveRule($ctx['tenant_id'], 'PROJECT_MILESTONE_BILLING')?->transaction_type)->toBe('PROJECTS_ASSETS');
    expect($workflow->resolveRule($ctx['tenant_id'], 'ASSET_DISPOSAL')?->transaction_type)->toBe('PROJECTS_ASSETS');

    // Submit a Tier 1 PURCHASE_REQUISITION item worth Rp 4,000,000 (below 10M limit)
    $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
    $branch1 = Branch::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($ctx['branch1_id']);
    lvl2_createUser($ctx['tenant_id'], $ctx['branch1_id'], 'BRANCH_MANAGER', "bm-{$run}@japra-test.id", 'BM JKT');

    $submit = $workflow->submit($tenant, $purchaser, $branch1, [
        'subject_type' => 'PURCHASE_REQUISITION',
        'subject_id' => Uuid::v7()->toRfc4122(),
        'subject_reference' => 'PR-TIGHTEN-01',
        'subject_summary' => 'Requisition pending before tightening',
        'amount' => 4000000.0,
    ]);
    expect($submit['ok'])->toBeTrue();
    /** @var ApprovalItem $prItem */
    $prItem = $submit['item'];
    expect((int) $prItem->tier_level)->toBe(1);
    expect($prItem->status)->toBe('PENDING');

    // Tightening PURCHASE_ORDER limit from 10M to 2M auto-escalates the pending PURCHASE_REQUISITION item
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/controls/approval-rules/{$poRule['id']}", [
            'manager_limit' => 2000000,
            'hard_cap' => 10000000,
            'branch_sla_business_days' => 1,
            'ta_sla_business_days' => 1,
        ])
        ->assertOk()
        ->assertJsonPath('in_flight_escalated_count', 1);

    $prItem->refresh();
    expect((int) $prItem->tier_level)->toBe(2);
    expect($prItem->status)->toBe('ESCALATED');
});

it('blocks bulk approval on zero-amount SUPPLIER_BANK_CHANGE and PERIOD_LOCK, enforces deputy grant_bank_settlement, and flags PROJECT_STAFF SoD pairs', function (): void {
    $ctx = lvl2_bootstrapWorkspace($this, 'sodgov');
    $run = bin2hex(random_bytes(3));
    $purchaser = lvl2_createUser($ctx['tenant_id'], $ctx['branch1_id'], 'PURCHASING', "pur2-{$run}@japra-test.id", 'Purchasing JKT');
    $deputyEmail = "dep-{$run}@japra-test.id";
    $deputyBm = lvl2_createUser($ctx['tenant_id'], $ctx['branch2_id'], 'BRANCH_MANAGER', $deputyEmail, 'BM SBY Deputy');

    // Appoint BM SBY as Deputy WITHOUT grant_bank_settlement
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/deputies', [
            'deputy_user_id' => $deputyBm->id,
            'starts_at' => now()->subMinute()->toIso8601String(),
            'ends_at' => now()->addHours(4)->toIso8601String(),
            'grant_payroll_final' => false,
            'grant_bank_settlement' => false,
            'online_pin' => '739154',
        ])
        ->assertCreated();

    $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
    $branch1 = Branch::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($ctx['branch1_id']);
    /** @var ApprovalWorkflowService $workflow */
    $workflow = app(ApprovalWorkflowService::class);

    // 1. Submit zero-amount SUPPLIER_BANK_CHANGE and PERIOD_LOCK items
    $bankRes = $workflow->submit($tenant, $purchaser, $branch1, [
        'subject_type' => 'SUPPLIER_BANK_CHANGE',
        'subject_id' => Uuid::v7()->toRfc4122(),
        'subject_reference' => 'SUP-BANK-01',
        'subject_summary' => 'Change supplier bank account',
        'amount' => 0.0,
    ]);
    expect($bankRes['ok'])->toBeTrue();
    /** @var ApprovalItem $bankItem */
    $bankItem = $bankRes['item'];

    $lockRes = $workflow->submit($tenant, $purchaser, $branch1, [
        'subject_type' => 'PERIOD_LOCK',
        'subject_id' => Uuid::v7()->toRfc4122(),
        'subject_reference' => '2026-11',
        'subject_summary' => 'Lock Nov 2026',
        'amount' => 0.0,
    ]);
    expect($lockRes['ok'])->toBeTrue();
    /** @var ApprovalItem $lockItem */
    $lockItem = $lockRes['item'];

    // Ensure evaluateBulkEligibility returns false for both despite amount === 0
    expect($workflow->evaluateBulkEligibility($bankItem, 10000000.0)['eligible'])->toBeFalse();
    expect($workflow->evaluateBulkEligibility($lockItem, 10000000.0)['eligible'])->toBeFalse();

    // Also verify SQL BULK_ELIGIBLE filter excludes both and bulk-approve skips both
    $inboxBulk = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=needs_decision&filter=BULK_ELIGIBLE')
        ->assertOk();
    expect($inboxBulk->json('items'))->toHaveCount(0);

    $bulkPost = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => "lvl2-bulk-{$run}",
    ])->postJson('https://app.japra.com/api/approvals/bulk-approve', [
        'items' => [
            ['id' => $bankItem->id, 'version' => (int) $bankItem->version],
            ['id' => $lockItem->id, 'version' => (int) $lockItem->version],
        ],
        'decision_notes' => 'Attempting bulk approve on zero-amount high-risk items',
    ])->assertOk();
    expect((int) $bulkPost->json('approved_count'))->toBe(0);
    expect((int) $bulkPost->json('skipped_count'))->toBe(2);

    // 2. Deputy without grant_bank_settlement gets can_approve=false & 403 on SUPPLIER_BANK_CHANGE, AP_SETTLEMENT, CUSTOMER_REFUND
    $apItem = $workflow->submit($tenant, $purchaser, $branch1, [
        'subject_type' => 'AP_SETTLEMENT',
        'subject_id' => Uuid::v7()->toRfc4122(),
        'subject_reference' => 'AP-PAY-01',
        'subject_summary' => 'AP transfer',
        'amount' => 250000.0,
    ])['item'];

    $refundItem = $workflow->submit($tenant, $purchaser, $branch1, [
        'subject_type' => 'CUSTOMER_REFUND',
        'subject_id' => Uuid::v7()->toRfc4122(),
        'subject_reference' => 'RFD-01',
        'subject_summary' => 'Customer bank refund',
        'amount' => 250000.0,
    ])['item'];

    lvl2_loginAs($this, $deputyEmail);
    foreach ([$bankItem, $apItem, $refundItem] as $restrictedItem) {
        $show = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/approvals/{$restrictedItem->id}")
            ->assertOk();
        expect($show->json('item.can_approve'))->toBeFalse();

        $this->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => "dep-blk-{$restrictedItem->id}",
        ])->postJson("https://app.japra.com/api/approvals/{$restrictedItem->id}/approve", [
            'version' => (int) $restrictedItem->version,
            'decision_notes' => 'Deputy trying without settlement grant',
        ])->assertForbidden()->assertJsonPath('rule_code', 'DEPUTY_CONFLICT_OF_INTEREST');
    }

    // 3. RoleCombinationEvaluator flags PROJECT_STAFF + ACCOUNTANT and PROJECT_STAFF + BRANCH_MANAGER
    /** @var RoleCombinationEvaluator $evaluator */
    $evaluator = app(RoleCombinationEvaluator::class);
    $accEval = $evaluator->evaluateRoleCodes(['PROJECT_STAFF', 'ACCOUNTANT'], 'STRICT');
    expect($accEval['status'])->toBe('WARNING');
    expect($accEval['conflicts'][0]['pair'])->toEqual(['PROJECT_STAFF', 'ACCOUNTANT']);

    $bmEval = $evaluator->evaluateRoleCodes(['PROJECT_STAFF', 'BRANCH_MANAGER'], 'STRICT');
    expect($bmEval['status'])->toBe('WARNING');
    expect($bmEval['conflicts'][0]['pair'])->toEqual(['PROJECT_STAFF', 'BRANCH_MANAGER']);
});

it('blocks maker self-application on ApplyCustomerCreditAction with 403 SOD_SELF_APPROVAL and exposes trace/SLA across PR, DN, Projects, and Assets', function (): void {
    $ctx = lvl2_bootstrapWorkspace($this, 'tracesla');
    $run = bin2hex(random_bytes(3));
    $accountant = lvl2_createUser($ctx['tenant_id'], $ctx['branch1_id'], 'ACCOUNTANT', "acc-{$run}@japra-test.id", 'Accountant JKT');
    $purchaser = lvl2_createUser($ctx['tenant_id'], $ctx['branch1_id'], 'PURCHASING', "pur3-{$run}@japra-test.id", 'Purchasing JKT');

    $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
    $branch1 = Branch::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($ctx['branch1_id']);

    // 1. Self-approval block on ApplyCustomerCreditAction
    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'code' => "CUST-{$run}",
        'name' => 'PT Klien',
        'payment_terms_days' => 30,
        'credit_limit' => '10000000.0000',
    ]);
    $invoice = SalesInvoice::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch1_id'],
        'customer_id' => $customer->id,
        'invoice_number' => "INV-{$run}",
        'status' => 'ISSUED',
        'subtotal' => '100000.0000',
        'tax_amount' => '11000.0000',
        'total_amount' => '111000.0000',
        'paid_amount' => '0.0000',
        'credited_amount' => '0.0000',
        'due_date' => now()->addDays(14)->toDateString(),
        'created_by' => $accountant->id,
    ]);

    /** @var ApplyCustomerCreditAction $applyCredit */
    $applyCredit = app(ApplyCustomerCreditAction::class);
    $selfRes = $applyCredit->execute($tenant, $branch1, $accountant, $invoice, ['amount' => 50000]);
    expect($selfRes['ok'])->toBeFalse();
    expect($selfRes['status'])->toBe(403);
    expect($selfRes['block']->ruleCode->value)->toBe('SOD_SELF_APPROVAL');

    // 2. Purchase Requisition & Debit Note trace + SLA payloads
    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'business_unit_id' => $ctx['bu_id'],
        'sku' => "SKU-{$run}",
        'name' => 'Printer Ink',
        'category' => 'GOODS',
        'base_uom' => 'PCS',
        'cost_price' => '50000.0000',
        'sell_price' => '90000.0000',
        'is_active' => true,
        'is_sample_data' => false,
    ]);
    $supplier = Supplier::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'code' => "SUP-{$run}",
        'name' => 'PT Pemasok',
        'payment_terms_days' => 14,
    ]);

    /** @var ApprovalWorkflowService $workflow */
    $workflow = app(ApprovalWorkflowService::class);

    $pr = PurchaseRequisition::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch1_id'],
        'pr_number' => "PR-{$run}",
        'status' => 'PENDING_APPROVAL',
        'priority' => 'NORMAL',
        'estimated_total' => '500000.0000',
        'requested_by' => $purchaser->id,
        'submitted_at' => now(),
    ]);
    PurchaseRequisitionLine::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'purchase_requisition_id' => $pr->id,
        'product_id' => $product->id,
        'qty_requested' => '10.0000',
        'estimated_unit_price' => '50000.0000',
        'estimated_line_total' => '500000.0000',
        'preferred_supplier_id' => $supplier->id,
    ]);
    $workflow->submit($tenant, $purchaser, $branch1, [
        'subject_type' => 'PURCHASE_REQUISITION',
        'subject_id' => $pr->id,
        'subject_reference' => $pr->pr_number,
        'subject_summary' => 'PR SLA check',
        'amount' => 500000.0,
    ]);

    $dn = DebitNote::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch1_id'],
        'supplier_id' => $supplier->id,
        'dn_number' => "DN-{$run}",
        'return_type' => 'PRICE_ADJUSTMENT',
        'reason' => 'Damaged carton discount',
        'status' => 'PENDING_APPROVAL',
        'subtotal' => '250000.0000',
        'tax_amount' => '0.0000',
        'total_amount' => '250000.0000',
        'created_by' => $purchaser->id,
    ]);
    $workflow->submit($tenant, $purchaser, $branch1, [
        'subject_type' => 'DEBIT_NOTE',
        'subject_id' => $dn->id,
        'subject_reference' => $dn->dn_number,
        'subject_summary' => 'DN SLA check',
        'amount' => 250000.0,
    ]);

    // TA is already logged in from lvl2_bootstrapWorkspace
    $prShow = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/requisitions/{$pr->id}")
        ->assertOk();
    expect($prShow->json('data.trace.flow_key'))->toBe('purchase_requisition');
    expect($prShow->json('data.trace.sla.subject_type'))->toBe('PURCHASE_REQUISITION');

    $dnShow = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/debit-notes/{$dn->id}")
        ->assertOk();
    expect($dnShow->json('data.trace.flow_key'))->toBe('purchasing_debit_note');
    expect($dnShow->json('data.trace.sla.subject_type'))->toBe('DEBIT_NOTE');

    // 3. Project Milestone & Asset Maintenance serializers emit approval_sla
    $project = Project::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch1_id'],
        'customer_id' => $customer->id,
        'project_code' => "PRJ-{$run}",
        'name' => 'ERP Rollout',
        'budget_hours' => 100,
        'contract_value' => 5000000,
        'default_hourly_rate' => 250000,
        'status' => 'PROJECT_ACTIVE',
        'created_by' => $purchaser->id,
    ]);
    $msApproval = $workflow->submit($tenant, $purchaser, $branch1, [
        'subject_type' => 'PROJECT_MILESTONE_BILLING',
        'subject_id' => Uuid::v7()->toRfc4122(),
        'subject_reference' => 'MS-01',
        'subject_summary' => 'Milestone SLA',
        'amount' => 1000000.0,
    ])['item'];
    $milestone = ProjectMilestone::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch1_id'],
        'project_id' => $project->id,
        'milestone_code' => 'MS-01',
        'title' => 'Phase 1 Signoff',
        'sequence_no' => 1,
        'progress_pct' => 100,
        'billing_amount' => '1000000.0000',
        'status' => 'BILLING_REQUESTED',
        'approval_item_id' => $msApproval->id,
    ]);
    $milestone->load(['approvalItem', 'approvalItem.branch:id,timezone']);
    $msPayload = app(ProjectSerializer::class)->serializeMilestone($milestone);
    expect($msPayload['approval_sla']['subject_type'])->toBe('PROJECT_MILESTONE_BILLING');

    $asset = FixedAsset::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch1_id'],
        'asset_code' => "FA-{$run}",
        'asset_tag' => "TAG-{$run}",
        'name' => 'Espresso Machine',
        'category' => 'EQUIPMENT',
        'acquisition_date' => now()->toDateString(),
        'acquisition_cost' => '12000000.0000',
        'salvage_value' => '1000000.0000',
        'useful_life_months' => 60,
        'net_book_value' => '12000000.0000',
        'status' => 'IN_SERVICE',
        'created_by' => $purchaser->id,
    ]);
    $maintApproval = $workflow->submit($tenant, $purchaser, $branch1, [
        'subject_type' => 'ASSET_MAINTENANCE',
        'subject_id' => Uuid::v7()->toRfc4122(),
        'subject_reference' => "MNT-{$run}",
        'subject_summary' => 'Service SLA',
        'amount' => 750000.0,
    ])['item'];
    $ticket = AssetMaintenanceTicket::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch1_id'],
        'asset_id' => $asset->id,
        'ticket_number' => "MNT-{$run}",
        'title' => 'Boiler descale',
        'maintenance_type' => 'PREVENTIVE',
        'scheduled_date' => now()->toDateString(),
        'estimated_cost' => '750000.0000',
        'status' => 'PENDING_APPROVAL',
        'approval_item_id' => $maintApproval->id,
        'created_by' => $purchaser->id,
    ]);
    $ticket->load(['approvalItem', 'approvalItem.branch:id,timezone']);
    $ticketPayload = app(AssetSerializer::class)->serializeTicket($ticket);
    expect($ticketPayload['approval_sla']['subject_type'])->toBe('ASSET_MAINTENANCE');
});
