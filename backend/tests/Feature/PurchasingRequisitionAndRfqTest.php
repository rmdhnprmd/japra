<?php

declare(strict_types=1);

use App\Services\Auth\TotpService;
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

function loginPrRfqUser(mixed $test, string $email, ?string $mfaSecret = null): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])->assertStatus(200);

    if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
        $totp = app(TotpService::class);
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($mfaSecret),
            ])->assertStatus(200);
    }
}

/**
 * Bootstraps an ACTIVE BUSINESS STRICT tenant with Branch A (BM, PUR, WHS), Branch B (BM),
 * 2 Products, and 3 Suppliers.
 *
 * @return array<string, mixed>
 */
function bootstrapPrRfqWorkspace(mixed $test, string $prefix = 'prrfq'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'PR RFQ TA',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Sourcing Test',
        ])->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower($prefix.'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-1', [
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'legal_name' => 'PT Sourcing Test',
        'display_name' => 'Sourcing Test',
        'slug' => $slug,
        'default_timezone' => 'Asia/Jakarta',
        'online_pin' => '739154',
    ])->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-2', [
        'name' => 'Retail Unit',
        'unit_type' => 'RETAIL',
    ])->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-3', [
        'name' => 'Cabang Jakarta',
        'code' => 'JKT-01',
        'timezone' => 'Asia/Jakarta',
        'load_sample_data' => false,
    ])->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-4', [
        'active_modules' => ['POS'],
        'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'WAREHOUSE_STAFF'],
    ])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/onboarding/launch')->assertStatus(200);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    $totp = app(TotpService::class);
    $taMfaSecret = $totp->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taMfaSecret]);

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/branches', [
        'business_unit_id' => (string) $step2->json('business_unit.id'),
        'name' => 'Cabang Bandung',
        'code' => 'BDG-02',
        'timezone' => 'Asia/Jakarta',
    ])->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $roleIdsByCode = collect($test->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles')->assertStatus(200)->json('roles'))
        ->pluck('id', 'code')
        ->all();

    $createMember = function (string $name, string $email, string $roleCode, string $branchId) use ($test, $roleIdsByCode): void {
        $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => $name,
            'credential_method' => 'EMAIL',
            'email' => $email,
            'branch_id' => $branchId,
            'role_ids' => [$roleIdsByCode[$roleCode]],
            'password' => 'StrongPass#2026',
        ])->assertStatus(201);
    };

    $bmEmail = "{$prefix}.bm@example.test";
    $bmBEmail = "{$prefix}.bmb@example.test";
    $purEmail = "{$prefix}.pur@example.test";
    $whsEmail = "{$prefix}.whs@example.test";

    $createMember('BM JKT', $bmEmail, 'BRANCH_MANAGER', $branchAId);
    $createMember('BM BDG', $bmBEmail, 'BRANCH_MANAGER', $branchBId);
    $createMember('PUR JKT', $purEmail, 'PURCHASING', $branchAId);
    $createMember('WHS JKT', $whsEmail, 'WAREHOUSE_STAFF', $branchAId);

    loginPrRfqUser($test, $whsEmail);
    $p1 = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/inventory/products', [
        'sku' => 'PR-SKU-01',
        'name' => 'Kertas A4 80gsm',
        'base_uom' => 'Rim',
        'default_sell_price' => 65000,
        'tax_rate' => 0.11,
        'min_reorder_level' => 5,
    ])->assertStatus(201);
    $p2 = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/inventory/products', [
        'sku' => 'PR-SKU-02',
        'name' => 'Tinta Printer Hitam',
        'base_uom' => 'Botol',
        'default_sell_price' => 110000,
        'tax_rate' => 0.11,
        'min_reorder_level' => 2,
    ])->assertStatus(201);

    loginPrRfqUser($test, $purEmail);
    $makeSupplier = function (string $code, string $name) use ($test): string {
        $res = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => $code,
            'name' => $name,
            'pic_name' => 'PIC '.$name,
            'address' => 'Jl. Merdeka No. 1, Jakarta',
            'payment_terms_days' => 30,
        ])->assertStatus(201);

        return (string) $res->json('data.id');
    };

    return [
        'tenant_id' => $tenantId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'product_1_id' => (string) $p1->json('data.id'),
        'product_2_id' => (string) $p2->json('data.id'),
        'supplier_1_id' => $makeSupplier('SUP-RFQ-01', 'PT Alpha Supply'),
        'supplier_2_id' => $makeSupplier('SUP-RFQ-02', 'PT Beta Niaga'),
        'supplier_3_id' => $makeSupplier('SUP-RFQ-03', 'PT Gamma Vendor'),
        'bm_email' => $bmEmail,
        'bm_b_email' => $bmBEmail,
        'pur_email' => $purEmail,
        'whs_email' => $whsEmail,
    ];
}

test('purchase requisition full lifecycle: draft, update, approval inbox, and convert to draft PO with PDF/CSV exports', function (): void {
    $ctx = bootstrapPrRfqWorkspace($this, 'prlife');

    loginPrRfqUser($this, $ctx['pur_email']);
    $createRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/requisitions', [
        'priority' => 'HIGH',
        'needed_by_date' => now()->addDays(7)->toDateString(),
        'department_or_cost_center' => 'Operasional Gudang',
        'justification' => 'Stok menipis menjelang tutup buku',
        'lines' => [
            [
                'product_id' => $ctx['product_1_id'],
                'qty_requested' => 10,
                'estimated_unit_price' => 45000,
                'preferred_supplier_id' => $ctx['supplier_1_id'],
            ],
        ],
    ])->assertStatus(201);

    $prId = (string) $createRes->json('data.id');
    expect($createRes->json('data.status'))->toBe('DRAFT')
        ->and((float) $createRes->json('data.estimated_total'))->toBe(450000.0);

    // Update DRAFT with 2 lines
    $updateRes = $this->withHeaders(['Host' => 'app.japra.com'])->patchJson("https://app.japra.com/api/purchasing/requisitions/{$prId}", [
        'priority' => 'URGENT',
        'department_or_cost_center' => 'Operasional Cabang',
        'justification' => 'Kebutuhan mendesak cetak faktur',
        'lines' => [
            ['product_id' => $ctx['product_1_id'], 'qty_requested' => 10, 'estimated_unit_price' => 48000],
            ['product_id' => $ctx['product_2_id'], 'qty_requested' => 4, 'estimated_unit_price' => 80000],
        ],
    ])->assertStatus(200);
    expect($updateRes->json('data.priority'))->toBe('URGENT')
        ->and((float) $updateRes->json('data.estimated_total'))->toBe(800000.0);

    // Cannot convert DRAFT PR to PO
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/requisitions/{$prId}/convert-to-po", [
        'supplier_id' => $ctx['supplier_1_id'],
    ])->assertStatus(422);

    // Submit PR to Approval Inbox
    $submitRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/requisitions/{$prId}/submit")->assertStatus(200);
    $approvalItemId = (string) $submitRes->json('approval_item_id');
    expect($submitRes->json('data.status'))->toBe('PENDING_APPROVAL');

    // Maker SoD: Purchasing maker cannot approve their own PR
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$approvalItemId}/approve", ['version' => 1])->assertStatus(403);

    // Branch Manager approves via Approval Inbox
    loginPrRfqUser($this, $ctx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/approvals/{$approvalItemId}")
        ->assertStatus(200)
        ->assertJsonPath('item.subject_details.kind', 'PURCHASE_REQUISITION');

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$approvalItemId}/approve", ['version' => 1])->assertStatus(200);

    // PUR converts APPROVED PR to DRAFT PO
    loginPrRfqUser($this, $ctx['pur_email']);
    $convertRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/requisitions/{$prId}/convert-to-po", [
        'supplier_id' => $ctx['supplier_1_id'],
        'notes' => 'Converted directly from PR',
    ])->assertStatus(200);

    expect($convertRes->json('data.status'))->toBe('CONVERTED')
        ->and($convertRes->json('purchase_order.status'))->toBe('DRAFT')
        ->and($convertRes->json('purchase_order.purchase_requisition_id'))->toBe($prId);

    $poId = (string) $convertRes->json('purchase_order.id');
    $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/orders/{$poId}")
        ->assertStatus(200)
        ->assertJsonPath('data.purchase_requisition_id', $prId);

    // PDF & CSV exports
    $pdfRes = $this->withHeaders(['Host' => 'app.japra.com'])->get("https://app.japra.com/api/purchasing/requisitions/{$prId}/pdf")->assertStatus(200);
    expect((string) $pdfRes->headers->get('content-type'))->toContain('application/pdf');

    $csvRes = $this->withHeaders(['Host' => 'app.japra.com'])->get('https://app.japra.com/api/purchasing/requisitions/export')->assertStatus(200);
    expect((string) $csvRes->headers->get('content-type'))->toContain('text/csv');
});

test('purchase requisition approval outcomes: request changes returns to draft and rejection marks cancelled', function (): void {
    $ctx = bootstrapPrRfqWorkspace($this, 'prrev');

    loginPrRfqUser($this, $ctx['pur_email']);
    $prRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/requisitions', [
        'lines' => [
            ['product_id' => $ctx['product_1_id'], 'qty_requested' => 5, 'estimated_unit_price' => 45000],
        ],
    ])->assertStatus(201);
    $prId = (string) $prRes->json('data.id');

    $sub1 = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/requisitions/{$prId}/submit")->assertStatus(200);
    $approval1 = (string) $sub1->json('approval_item_id');

    loginPrRfqUser($this, $ctx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$approval1}/request-changes", [
        'version' => 1,
        'decision_notes' => 'Kurangi jumlah pesanan',
    ])->assertStatus(200);

    loginPrRfqUser($this, $ctx['pur_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/requisitions/{$prId}")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'DRAFT');

    // Resubmit then reject
    $sub2 = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/requisitions/{$prId}/submit")->assertStatus(200);
    $approval2 = (string) $sub2->json('approval_item_id');

    loginPrRfqUser($this, $ctx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$approval2}/reject", [
        'version' => 1,
        'decision_notes' => 'Anggaran ditunda',
    ])->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/requisitions/{$prId}")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'CANCELLED');
});

test('rfq multi-vendor comparison matrix, quote recording, award to PO, double-award guard, and PDF/CSV exports', function (): void {
    $ctx = bootstrapPrRfqWorkspace($this, 'rfqflow');

    // Create & approve PR first
    loginPrRfqUser($this, $ctx['pur_email']);
    $prRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/requisitions', [
        'justification' => 'Pengadaan bulanan alat tulis',
        'lines' => [
            ['product_id' => $ctx['product_1_id'], 'qty_requested' => 20, 'estimated_unit_price' => 50000],
            ['product_id' => $ctx['product_2_id'], 'qty_requested' => 10, 'estimated_unit_price' => 90000],
        ],
    ])->assertStatus(201);
    $prId = (string) $prRes->json('data.id');
    $submit = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/requisitions/{$prId}/submit")->assertStatus(200);

    loginPrRfqUser($this, $ctx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/'.$submit->json('approval_item_id').'/approve', ['version' => 1])->assertStatus(200);

    // Create RFQ from APPROVED PR with 3 invited vendors (auto-copy lines from PR)
    loginPrRfqUser($this, $ctx['pur_email']);
    $rfqCreate = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/rfqs', [
        'purchase_requisition_id' => $prId,
        'title' => 'Tender ATK Cabang JKT',
        'submission_deadline' => now()->addDays(5)->toDateString(),
        'supplier_ids' => [$ctx['supplier_1_id'], $ctx['supplier_2_id'], $ctx['supplier_3_id']],
    ])->assertStatus(201);

    $rfqId = (string) $rfqCreate->json('data.id');
    $line1Id = (string) $rfqCreate->json('data.lines.0.id');
    $line2Id = (string) $rfqCreate->json('data.lines.1.id');
    expect($rfqCreate->json('data.status'))->toBe('DRAFT')
        ->and($rfqCreate->json('data.invited_vendor_count'))->toBe(3);

    // Open RFQ
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/rfqs/{$rfqId}/open")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'OPEN');

    // Supplier 1 quotes: (20 * 48,000) + (10 * 88,000) = 1,840,000
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/rfqs/{$rfqId}/quotes", [
        'supplier_id' => $ctx['supplier_1_id'],
        'quote_status' => 'QUOTED',
        'quote_reference' => 'QT-ALP-01',
        'lead_time_days' => 5,
        'line_quotes' => [
            ['rfq_line_id' => $line1Id, 'quoted_unit_price' => 48000],
            ['rfq_line_id' => $line2Id, 'quoted_unit_price' => 88000],
        ],
    ])->assertStatus(200)->assertJsonPath('data.status', 'EVALUATING');

    // Supplier 2 quotes lower total: (20 * 45,000) + (10 * 85,000) = 1,750,000
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/rfqs/{$rfqId}/quotes", [
        'supplier_id' => $ctx['supplier_2_id'],
        'quote_status' => 'QUOTED',
        'quote_reference' => 'QT-BET-09',
        'lead_time_days' => 3,
        'line_quotes' => [
            ['rfq_line_id' => $line1Id, 'quoted_unit_price' => 45000],
            ['rfq_line_id' => $line2Id, 'quoted_unit_price' => 85000],
        ],
    ])->assertStatus(200);

    // Supplier 3 declines
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/rfqs/{$rfqId}/quotes", [
        'supplier_id' => $ctx['supplier_3_id'],
        'quote_status' => 'DECLINED',
        'notes' => 'Stok sedang kosong',
    ])->assertStatus(200);

    // Verify comparison matrix
    $detail = $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/rfqs/{$rfqId}")->assertStatus(200);
    expect($detail->json('data.comparison.quoted_vendor_count'))->toBe(2)
        ->and($detail->json('data.comparison.lowest_total_supplier_id'))->toBe($ctx['supplier_2_id'])
        ->and((float) $detail->json('data.comparison.lowest_quoted_total'))->toBe(1750000.0)
        ->and($detail->json('data.comparison.best_lead_time_days'))->toBe(3)
        ->and($detail->json('data.comparison.lines.0.lowest_supplier_id'))->toBe($ctx['supplier_2_id']);

    // Cannot award a DECLINED supplier
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/rfqs/{$rfqId}/award", [
        'supplier_id' => $ctx['supplier_3_id'],
    ])->assertStatus(422);

    // Award winning Supplier 2
    $awardRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/rfqs/{$rfqId}/award", [
        'supplier_id' => $ctx['supplier_2_id'],
        'award_reason' => 'Harga terendah dan lead time tercepat',
    ])->assertStatus(200);

    $poId = (string) $awardRes->json('purchase_order.id');
    expect($awardRes->json('data.status'))->toBe('AWARDED')
        ->and($awardRes->json('data.awarded_supplier_id'))->toBe($ctx['supplier_2_id'])
        ->and($awardRes->json('data.awarded_purchase_order_id'))->toBe($poId)
        ->and($awardRes->json('purchase_order.status'))->toBe('DRAFT')
        ->and($awardRes->json('purchase_order.purchase_rfq_id'))->toBe($rfqId)
        ->and($awardRes->json('purchase_order.purchase_requisition_id'))->toBe($prId);

    // Linked PR is automatically marked CONVERTED
    $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/requisitions/{$prId}")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'CONVERTED');

    // Double-award is blocked
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/rfqs/{$rfqId}/award", [
        'supplier_id' => $ctx['supplier_1_id'],
    ])->assertStatus(422);

    // PDF & CSV exports
    $pdfRes = $this->withHeaders(['Host' => 'app.japra.com'])->get("https://app.japra.com/api/purchasing/rfqs/{$rfqId}/pdf")->assertStatus(200);
    expect((string) $pdfRes->headers->get('content-type'))->toContain('application/pdf');

    $csvRes = $this->withHeaders(['Host' => 'app.japra.com'])->get('https://app.japra.com/api/purchasing/rfqs/export')->assertStatus(200);
    expect((string) $csvRes->headers->get('content-type'))->toContain('text/csv');
});

test('branch isolation and RBAC enforcement for PR and RFQ endpoints', function (): void {
    $ctx = bootstrapPrRfqWorkspace($this, 'prrbac');

    loginPrRfqUser($this, $ctx['pur_email']);
    $prRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/requisitions', [
        'lines' => [
            ['product_id' => $ctx['product_1_id'], 'qty_requested' => 2, 'estimated_unit_price' => 45000],
        ],
    ])->assertStatus(201);
    $prId = (string) $prRes->json('data.id');

    $rfqRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/rfqs', [
        'title' => 'RFQ Cabang A',
        'supplier_ids' => [$ctx['supplier_1_id']],
        'lines' => [
            ['product_id' => $ctx['product_1_id'], 'qty_requested' => 2, 'target_unit_price' => 45000],
        ],
    ])->assertStatus(201);
    $rfqId = (string) $rfqRes->json('data.id');

    // Branch B manager cannot view Branch A PR or RFQ
    loginPrRfqUser($this, $ctx['bm_b_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/requisitions/{$prId}")->assertStatus(404);
    $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/rfqs/{$rfqId}")->assertStatus(404);

    // Warehouse staff without purchasing.create_po cannot create PR or RFQ
    loginPrRfqUser($this, $ctx['whs_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/requisitions', [
        'lines' => [
            ['product_id' => $ctx['product_1_id'], 'qty_requested' => 2, 'estimated_unit_price' => 45000],
        ],
    ])->assertStatus(403);

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/rfqs', [
        'title' => 'Unauthorized RFQ',
        'supplier_ids' => [$ctx['supplier_1_id']],
        'lines' => [
            ['product_id' => $ctx['product_1_id'], 'qty_requested' => 2],
        ],
    ])->assertStatus(403);
});
