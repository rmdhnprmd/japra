<?php

declare(strict_types=1);

use App\Services\Auth\TotpService;
use App\Services\Inventory\ProductImageService;
use App\Services\Pos\PosDeviceAuthService;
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

function makeTestPngDataUrl(int $width = 160, int $height = 120): string
{
    $img = imagecreatetruecolor($width, $height);
    $coral = imagecolorallocate($img, 232, 93, 59);
    imagefilledrectangle($img, 0, 0, $width - 1, $height - 1, $coral);
    ob_start();
    imagepng($img);
    $raw = ob_get_clean();
    unset($img);

    return 'data:image/png;base64,'.base64_encode((string) $raw);
}

/**
 * Bootstraps an ACTIVE tenant with 1 unit, 1 branch, 1 BM, 1 Warehouse Staff, and 1 Cashier.
 *
 * @return array<string, mixed>
 */
function bootstrapCategoryTestWorkspace(mixed $test, string $prefix = 'catqa'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'TA '.$prefix,
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT '.$prefix.' Niaga',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower($prefix.'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT '.$prefix.' Niaga',
            'display_name' => $prefix.' Niaga',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Cafe & Retail Unit',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertStatus(200);
    $unitAId = (string) $step2->json('business_unit.id');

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
            'active_roles' => ['BRANCH_MANAGER', 'WAREHOUSE_STAFF', 'CASHIER'],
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

    $totp = app(TotpService::class);
    $taMfaSecret = $totp->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taMfaSecret]);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    // Create second Business Unit to verify BU scoping of POS bootstrap categories
    $unitBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/units', [
            'name' => 'Services Unit B',
            'unit_type' => 'SERVICES',
        ]);
    $unitBRes->assertStatus(201);
    $unitBId = (string) $unitBRes->json('business_unit.id');

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $bmEmail = "{$prefix}.bm@example.test";
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'BM '.$prefix,
            'credential_method' => 'EMAIL',
            'email' => $bmEmail,
            'branch_id' => $branchId,
            'role_ids' => [$roleIdsByCode['BRANCH_MANAGER']],
            'password' => 'StrongPass#2026',
            'pos_pin' => '482913',
        ])
        ->assertStatus(201);

    $cashierStaffId = 'KSR-'.strtoupper($prefix).'-01';
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Cashier '.$prefix,
            'credential_method' => 'DIRECT_STAFF_ID',
            'staff_id' => $cashierStaffId,
            'branch_id' => $branchId,
            'role_ids' => [$roleIdsByCode['CASHIER']],
            'password' => 'StrongPass#2026',
            'pos_pin' => '319472',
        ])
        ->assertStatus(201);

    return [
        'tenant_id' => $tenantId,
        'slug' => $slug,
        'unit_a_id' => $unitAId,
        'unit_b_id' => $unitBId,
        'branch_id' => $branchId,
        'ta_email' => $taEmail,
        'ta_mfa_secret' => $taMfaSecret,
        'bm_email' => $bmEmail,
        'cashier_staff_id' => $cashierStaffId,
    ];
}

function loginCatEmail(mixed $test, string $email, ?string $mfaSecret = null): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout');
    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ]);
    $res->assertStatus(200);

    if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
        $totp = app(TotpService::class);
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($mfaSecret),
            ])
            ->assertStatus(200);
    }
}

it('normalizes valid product images to 320x240 WebP/JPEG and rejects invalid or oversized payloads', function (): void {
    /** @var ProductImageService $service */
    $service = app(ProductImageService::class);

    $pngDataUrl = makeTestPngDataUrl(400, 200);
    $normalized = $service->normalizeProductImageDataUrl($pngDataUrl);

    expect($normalized)->not->toBeNull()
        ->and($normalized)->toMatch('/^data:image\/(webp|jpeg);base64,/');

    $binary = base64_decode(explode(',', (string) $normalized, 2)[1], true);
    $info = getimagesizefromstring((string) $binary);
    expect($info[0])->toBe(320)
        ->and($info[1])->toBe(240);

    // Rejects invalid format, tiny images (< 16px), and > 2 MB payloads
    expect($service->normalizeProductImageDataUrl('not-a-data-url'))->toBeNull()
        ->and($service->normalizeProductImageDataUrl(makeTestPngDataUrl(8, 8)))->toBeNull()
        ->and($service->normalizeProductImageDataUrl('data:image/png;base64,'.base64_encode(str_repeat('A', 2_200_000))))->toBeNull();
});

it('enforces product category CRUD, RLS isolation, duplicate slug 422, and ON DELETE SET NULL', function (): void {
    $envA = bootstrapCategoryTestWorkspace($this, 'cata');
    $envB = bootstrapCategoryTestWorkspace($this, 'catb');

    // STRICT TA cannot mutate categories without BM role
    loginCatEmail($this, $envA['ta_email'], $envA['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/product-categories', [
            'name' => 'Minuman',
            'icon_key' => 'drink',
        ])
        ->assertStatus(403);

    // Platform auth role has zero DB privilege on product_categories
    RlsAndSodTestHarness::assertQueryFailsWith(
        fn () => DB::connection('pgsql_platform_auth')->table('product_categories')->count(),
        'permission denied'
    );

    // BM creates categories in Tenant A
    loginCatEmail($this, $envA['bm_email']);
    $createMinuman = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/product-categories', [
            'name' => 'Minuman Segar',
            'icon_key' => 'drink',
            'sort_order' => 1,
        ]);
    $createMinuman->assertStatus(201)
        ->assertJsonPath('data.slug', 'minuman-segar')
        ->assertJsonPath('data.icon_key', 'drink');
    $minumanId = (string) $createMinuman->json('data.id');

    // Duplicate slug returns 422 DUPLICATE_CATEGORY
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/product-categories', [
            'name' => 'Minuman Segar',
            'icon_key' => 'coffee',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'DUPLICATE_CATEGORY');

    // Create product linked to category
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'DRK-001',
            'name' => 'Es Teh Leci',
            'category_id' => $minumanId,
            'short_description' => 'Teh melati dingin dengan buah leci segar.',
            'image_data_url' => makeTestPngDataUrl(240, 180),
            'base_uom' => 'Cup',
            'default_sell_price' => 18000,
        ]);
    $prodRes->assertStatus(201)
        ->assertJsonPath('data.category_id', $minumanId)
        ->assertJsonPath('data.category_name', 'Minuman Segar')
        ->assertJsonPath('data.category_icon_key', 'drink')
        ->assertJsonPath('data.short_description', 'Teh melati dingin dengan buah leci segar.');
    $productId = (string) $prodRes->json('data.id');
    expect((string) $prodRes->json('data.image_data_url'))->toMatch('/^data:image\/(webp|jpeg);base64,/');

    // Tenant B cannot see, update, or delete Tenant A's categories
    loginCatEmail($this, $envB['bm_email']);
    $listB = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/product-categories');
    $listB->assertStatus(200);
    expect($listB->json('data'))->toHaveCount(0);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/inventory/product-categories/{$minumanId}", ['name' => 'Hijack'])
        ->assertStatus(404);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/inventory/product-categories/{$minumanId}")
        ->assertStatus(404);

    // Tenant A updates category and verifies products_count, then deletes category -> ON DELETE SET NULL
    loginCatEmail($this, $envA['bm_email']);
    $listA = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/product-categories');
    $listA->assertStatus(200)
        ->assertJsonPath('data.0.products_count', 1);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/inventory/product-categories/{$minumanId}", [
            'name' => 'Kopi & Minuman',
            'icon_key' => 'coffee',
            'sort_order' => 2,
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.slug', 'kopi-minuman')
        ->assertJsonPath('data.icon_key', 'coffee');

    // Non-F&B icon key (electronics) is accepted and persisted
    $createElectronics = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/product-categories', [
            'name' => 'Elektronik & Gadget',
            'icon_key' => 'electronics',
            'sort_order' => 3,
        ]);
    $createElectronics->assertStatus(201)
        ->assertJsonPath('data.slug', 'elektronik-gadget')
        ->assertJsonPath('data.icon_key', 'electronics');
    $electronicsId = (string) $createElectronics->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/inventory/product-categories/{$electronicsId}")
        ->assertStatus(200)
        ->assertJsonPath('status', 'deleted');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/inventory/product-categories/{$minumanId}")
        ->assertStatus(200)
        ->assertJsonPath('status', 'deleted');

    $uncatRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?category_id=uncategorized');
    $uncatRes->assertStatus(200);
    $found = collect($uncatRes->json('data'))->firstWhere('id', $productId);
    expect($found)->not->toBeNull()
        ->and($found['category_id'])->toBeNull();
});

it('updates product visual fields, scopes POS bootstrap categories by business unit, and persists order metadata and line notes', function (): void {
    $env = bootstrapCategoryTestWorkspace($this, 'poscat');
    loginCatEmail($this, $env['bm_email']);

    $catDrink = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/product-categories', [
            'name' => 'Minuman',
            'icon_key' => 'drink',
            'sort_order' => 1,
        ])->assertStatus(201)->json('data.id');

    $catRetailOnly = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/product-categories', [
            'name' => 'Elektronik Unit B',
            'icon_key' => 'retail',
            'sort_order' => 2,
        ])->assertStatus(201)->json('data.id');

    // Invalid category & invalid image return 422
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'BAD-CAT',
            'name' => 'Bad Category',
            'category_id' => Uuid::v7()->toRfc4122(),
            'default_sell_price' => 10000,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_PRODUCT_CATEGORY');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'BAD-IMG',
            'name' => 'Bad Image',
            'image_data_url' => 'data:image/png;base64,invalid',
            'default_sell_price' => 10000,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_PRODUCT_IMAGE');

    // Create product in Unit A (JKT-01) without photo, then PATCH with photo & category, then clear photo
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'KOPI-LATTE',
            'name' => 'Kopi Latte',
            'base_uom' => 'Cup',
            'default_sell_price' => 28000,
            'tax_rate' => 0.11,
        ])->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    $patchRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/inventory/products/{$productId}", [
            'category_id' => $catDrink,
            'short_description' => 'Espresso double shot dengan susu segar.',
            'image_data_url' => makeTestPngDataUrl(320, 240),
        ]);
    $patchRes->assertStatus(200)
        ->assertJsonPath('data.category_id', $catDrink)
        ->assertJsonPath('data.category_icon_key', 'drink')
        ->assertJsonPath('data.short_description', 'Espresso double shot dengan susu segar.');
    expect($patchRes->json('data.image_data_url'))->not->toBeNull();

    // Create a product assigned to Unit B using $catRetailOnly so we test BU category filtering
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'business_unit_id' => $env['unit_b_id'],
            'category_id' => $catRetailOnly,
            'sku' => 'RET-UNITB-01',
            'name' => 'Kabel Charger USB-C',
            'base_uom' => 'Pcs',
            'default_sell_price' => 45000,
        ])->assertStatus(201);

    // Filter products by category_id
    $filteredRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/products?category_id={$catDrink}");
    $filteredRes->assertStatus(200);
    expect(collect($filteredRes->json('data'))->pluck('id')->all())->toBe([$productId]);

    // Pair POS device on JKT-01
    $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
    $privPem = '';
    openssl_pkey_export($key, $privPem);
    $pubPem = (string) openssl_pkey_get_details($key)['key'];

    $pairRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/pair', [
            'branch_id' => $env['branch_id'],
            'device_name' => 'POS-ZILLO-01',
            'device_fingerprint' => 'fp-zillo-qa-01',
            'device_public_key' => $pubPem,
            'manager_pin' => '482913',
        ]);
    $pairRes->assertStatus(201);
    $deviceId = (string) $pairRes->json('data.device.id');

    // Login Cashier & exchange POS handoff
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout');
    $login = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/staff', [
            'tenant_slug' => $env['slug'],
            'staff_id' => $env['cashier_staff_id'],
            'credential_mode' => 'password',
            'credential' => 'StrongPass#2026',
        ])->assertStatus(200);

    $handoff = (string) $login->json('routing.handoff_code');
    $ts = time();
    $sig = '';
    openssl_sign("POST|/api/pos/auth/exchange-handoff|{$deviceId}|{$ts}", $sig, $privPem, OPENSSL_ALGO_SHA256);
    $dpopExchange = base64_encode(json_encode(['ts' => $ts, 'sig' => base64_encode($sig)], JSON_THROW_ON_ERROR));

    $exch = $this->withHeaders([
        'Host' => 'pos.japra.com',
        'X-POS-Device-Id' => $deviceId,
        'X-POS-DPoP' => $dpopExchange,
    ])->postJson('https://pos.japra.com/api/pos/auth/exchange-handoff', [
        'handoff_code' => $handoff,
        'device_id' => $deviceId,
    ]);
    $exch->assertStatus(200);
    $token = (string) $exch->json('device_bearer_token');

    $signPos = static function (string $method, string $path) use ($privPem, $deviceId): string {
        $nowTs = time();
        $rawSig = '';
        openssl_sign(strtoupper($method).'|'.$path."|{$deviceId}|{$nowTs}", $rawSig, $privPem, OPENSSL_ALGO_SHA256);

        return base64_encode(json_encode(['ts' => $nowTs, 'sig' => base64_encode($rawSig)], JSON_THROW_ON_ERROR));
    };

    // Bootstrap returns Minuman (Unit A) and excludes Elektronik Unit B
    $boot = $this->withHeaders([
        'Host' => 'pos.japra.com',
        'Authorization' => "Bearer {$token}",
        'X-POS-Device-Id' => $deviceId,
        'X-POS-DPoP' => $signPos('GET', '/api/pos/bootstrap'),
    ])->getJson('https://pos.japra.com/api/pos/bootstrap');
    $boot->assertStatus(200)
        ->assertJsonCount(1, 'data.categories')
        ->assertJsonPath('data.categories.0.id', $catDrink)
        ->assertJsonPath('data.categories.0.name', 'Minuman')
        ->assertJsonPath('data.catalog.0.category_id', $catDrink)
        ->assertJsonPath('data.catalog.0.category_icon_key', 'drink')
        ->assertJsonPath('data.catalog.0.short_description', 'Espresso double shot dengan susu segar.');
    expect($boot->json('data.catalog.0.image_data_url'))->not->toBeNull();

    // Open POS Shift
    $shiftUuid = Uuid::v7()->toRfc4122();
    $openShift = $this->withHeaders([
        'Host' => 'pos.japra.com',
        'Authorization' => "Bearer {$token}",
        'X-POS-Device-Id' => $deviceId,
        'X-POS-DPoP' => $signPos('POST', '/api/pos/shifts/open'),
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://pos.japra.com/api/pos/shifts/open', [
        'client_generated_uuid' => $shiftUuid,
        'opening_cash_float' => 250000,
    ]);
    $openShift->assertStatus(201);
    $shiftId = (string) $openShift->json('data.id');

    // Sync batch with 2 orders: valid F&B metadata/note + invalid order_type fallback (must stay permissive, no 422!)
    $order1Uuid = Uuid::v7()->toRfc4122();
    $order2Uuid = Uuid::v7()->toRfc4122();
    $syncRes = $this->withHeaders([
        'Host' => 'pos.japra.com',
        'Authorization' => "Bearer {$token}",
        'X-POS-Device-Id' => $deviceId,
        'X-POS-DPoP' => $signPos('POST', '/api/pos/sync'),
    ])->postJson('https://pos.japra.com/api/pos/sync', [
        'batch_idempotency_key' => Uuid::v7()->toRfc4122(),
        'client_time_utc' => now()->toIso8601String(),
        'orders' => [
            [
                'client_generated_uuid' => $order1Uuid,
                'pos_shift_id' => $shiftId,
                'receipt_number' => 'POS-ZILLO-0001',
                'payment_method' => 'CASH',
                'order_type' => 'DINE_IN',
                'order_label' => 'Meja 05',
                'subtotal_amount' => 56000,
                'discount_amount' => 0,
                'tax_amount' => 6160,
                'service_charge_amount' => 0,
                'total_amount' => 62160,
                'transaction_timestamp' => now()->toIso8601String(),
                'lines' => [
                    [
                        'product_id' => $productId,
                        'uom_name' => 'Cup',
                        'qty' => 2,
                        'unit_price_snapshot' => 28000,
                        'tax_rate_snapshot' => 0.11,
                        'line_total' => 56000,
                        'note' => 'Tanpa es, gula sedikit',
                    ],
                ],
            ],
            [
                'client_generated_uuid' => $order2Uuid,
                'pos_shift_id' => $shiftId,
                'receipt_number' => 'POS-ZILLO-0002',
                'payment_method' => 'CASH',
                'order_type' => 'WEIRD_UNKNOWN_TYPE',
                'order_label' => str_repeat('X', 80),
                'subtotal_amount' => 28000,
                'discount_amount' => 0,
                'tax_amount' => 3080,
                'service_charge_amount' => 0,
                'total_amount' => 31080,
                'transaction_timestamp' => now()->toIso8601String(),
                'lines' => [
                    [
                        'product_id' => $productId,
                        'uom_name' => 'Cup',
                        'qty' => 1,
                        'unit_price_snapshot' => 28000,
                        'tax_rate_snapshot' => 0.11,
                        'line_total' => 28000,
                        'note' => str_repeat('N', 200),
                    ],
                ],
            ],
        ],
    ]);
    $syncRes->assertStatus(202);

    // Verify GET /api/pos/orders returns order_type, order_label, and lines[].note
    $ordersRes = $this->withHeaders([
        'Host' => 'pos.japra.com',
        'Authorization' => "Bearer {$token}",
        'X-POS-Device-Id' => $deviceId,
        'X-POS-DPoP' => $signPos('GET', '/api/pos/orders'),
    ])->getJson('https://pos.japra.com/api/pos/orders');
    $ordersRes->assertStatus(200);

    $orders = collect($ordersRes->json('data'));
    $o1 = $orders->firstWhere('client_generated_uuid', $order1Uuid);
    $o2 = $orders->firstWhere('client_generated_uuid', $order2Uuid);

    expect($o1['order_type'])->toBe('DINE_IN')
        ->and($o1['order_label'])->toBe('Meja 05')
        ->and($o1['lines'][0]['note'])->toBe('Tanpa es, gula sedikit')
        ->and($o2['order_type'])->toBe('DIRECT')
        ->and(mb_strlen((string) $o2['order_label']))->toBe(60)
        ->and(mb_strlen((string) $o2['lines'][0]['note']))->toBe(160);

    // Verify bootstrap shift_orders also exposes metadata & note
    $bootAfter = $this->withHeaders([
        'Host' => 'pos.japra.com',
        'Authorization' => "Bearer {$token}",
        'X-POS-Device-Id' => $deviceId,
        'X-POS-DPoP' => $signPos('GET', '/api/pos/bootstrap'),
    ])->getJson('https://pos.japra.com/api/pos/bootstrap');
    $bootAfter->assertStatus(200);
    $bootOrder1 = collect($bootAfter->json('data.shift_orders'))->firstWhere('client_generated_uuid', $order1Uuid);
    expect($bootOrder1['order_type'])->toBe('DINE_IN')
        ->and($bootOrder1['order_label'])->toBe('Meja 05')
        ->and($bootOrder1['lines'][0]['note'])->toBe('Tanpa es, gula sedikit');
});

it('paginates, filters by stock status, and sorts inventory products while preserving unpaginated mode', function (): void {
    $env = bootstrapCategoryTestWorkspace($this, 'prodpg');
    loginCatEmail($this, $env['bm_email']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B',
            'name' => 'Produk Beta',
            'base_uom' => 'Pcs',
            'default_sell_price' => 25000,
            'is_stock_tracked' => true,
        ])
        ->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-A',
            'name' => 'Produk Alpha',
            'base_uom' => 'Box',
            'default_sell_price' => 50000,
            'is_stock_tracked' => true,
        ])
        ->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SVC-01',
            'name' => 'Jasa Pengiriman',
            'base_uom' => 'Trip',
            'default_sell_price' => 15000,
            'is_stock_tracked' => false,
        ])
        ->assertStatus(201);

    // Unpaginated request stays backward-compatible (no pagination key)
    $legacyRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products');
    $legacyRes->assertStatus(200)
        ->assertJsonCount(3, 'data')
        ->assertJsonMissingPath('pagination');

    // Paginated request sorted by sell_price desc, page 1 per_page 2
    $pagedRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?page=1&per_page=2&sort=sell_price&dir=desc');
    $pagedRes->assertStatus(200)
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.sku', 'SKU-A')
        ->assertJsonPath('data.1.sku', 'SKU-B')
        ->assertJsonPath('pagination.current_page', 1)
        ->assertJsonPath('pagination.per_page', 2)
        ->assertJsonPath('pagination.total', 3)
        ->assertJsonPath('pagination.last_page', 2)
        ->assertJsonPath('pagination.has_more', true)
        ->assertJsonPath('status_counts.ALL', 3)
        ->assertJsonPath('status_counts.OUT_OF_STOCK', 2)
        ->assertJsonPath('status_counts.NON_STOCK', 1);

    // Filter by NON_STOCK status
    $nonStockRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?page=1&per_page=20&status=NON_STOCK');
    $nonStockRes->assertStatus(200)
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.sku', 'SVC-01')
        ->assertJsonPath('pagination.total', 1)
        ->assertJsonPath('status_counts.ALL', 3);

    // Filter by OUT_OF_STOCK sorted by sku asc
    $outOfStockRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?page=1&per_page=20&status=OUT_OF_STOCK&sort=sku&dir=asc');
    $outOfStockRes->assertStatus(200)
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.sku', 'SKU-A')
        ->assertJsonPath('data.1.sku', 'SKU-B');
});

it('shows a single product detail and returns 404 for unknown product IDs', function (): void {
    $env = bootstrapCategoryTestWorkspace($this, 'proddet');
    loginCatEmail($this, $env['bm_email']);

    $created = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'DET-001',
            'name' => 'Kopi Detail Roast',
            'base_uom' => 'Bag',
            'default_sell_price' => 145000,
            'is_stock_tracked' => true,
            'uoms' => [
                [
                    'uom_name' => 'Box',
                    'conversion_to_base' => 10,
                    'sell_price_override' => 1400000,
                ],
            ],
        ])
        ->assertStatus(201);

    $productId = (string) $created->json('data.id');

    $showRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/products/{$productId}");
    $showRes->assertStatus(200)
        ->assertJsonPath('data.id', $productId)
        ->assertJsonPath('data.sku', 'DET-001')
        ->assertJsonPath('data.name', 'Kopi Detail Roast')
        ->assertJsonCount(1, 'data.uoms')
        ->assertJsonCount(1, 'data.stocks');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products/not-a-uuid')
        ->assertStatus(404);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products/'.Uuid::v7()->toRfc4122())
        ->assertStatus(404);
});

it('paginates stock movements when page or per_page is provided', function (): void {
    $env = bootstrapCategoryTestWorkspace($this, 'movpag');
    loginCatEmail($this, $env['bm_email']);

    $created = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'MOV-001',
            'name' => 'Paginated Movement Bean',
            'base_uom' => 'Bag',
            'default_sell_price' => 95000,
            'is_stock_tracked' => true,
        ])
        ->assertStatus(201);

    $productId = (string) $created->json('data.id');
    $now = now();
    $rows = [];
    for ($i = 1; $i <= 12; $i++) {
        $rows[] = [
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $env['tenant_id'],
            'branch_id' => $env['branch_id'],
            'product_id' => $productId,
            'movement_type' => 'OPENING_BALANCE',
            'reference_type' => 'TEST_BATCH',
            'reference_id' => Uuid::v7()->toRfc4122(),
            'qty' => 5,
            'unit_cost' => 50000,
            'balance_after' => $i * 5,
            'occurred_at' => $now->copy()->addMinutes($i),
            'is_sample_data' => false,
            'created_at' => $now->copy()->addMinutes($i),
        ];
    }

    DB::connection('pgsql_super_admin')->table('stock_movements')->insert($rows);

    $page1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/movements?product_id={$productId}&page=1&per_page=10");
    $page1->assertStatus(200)
        ->assertJsonCount(10, 'data')
        ->assertJsonPath('pagination.current_page', 1)
        ->assertJsonPath('pagination.per_page', 10)
        ->assertJsonPath('pagination.total', 12)
        ->assertJsonPath('pagination.last_page', 2)
        ->assertJsonPath('pagination.has_more', true);

    $page2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/movements?product_id={$productId}&page=2&per_page=10");
    $page2->assertStatus(200)
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('pagination.current_page', 2)
        ->assertJsonPath('pagination.per_page', 10)
        ->assertJsonPath('pagination.total', 12)
        ->assertJsonPath('pagination.last_page', 2)
        ->assertJsonPath('pagination.has_more', false);
});

it('sorts products by rack location and stock status', function (): void {
    $env = bootstrapCategoryTestWorkspace($this, 'prodsort');
    loginCatEmail($this, $env['bm_email']);

    // 1. Out of Stock with rack R-B
    $outRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SRT-OUT',
            'name' => 'Sort Out Stock',
            'base_uom' => 'Pcs',
            'default_sell_price' => 10000,
            'is_stock_tracked' => true,
        ])
        ->assertStatus(201);

    // 2. Low Stock with rack R-A
    $lowRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SRT-LOW',
            'name' => 'Sort Low Stock',
            'base_uom' => 'Pcs',
            'default_sell_price' => 20000,
            'is_stock_tracked' => true,
        ])
        ->assertStatus(201);

    // 3. Healthy without rack (null)
    $healthyRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SRT-HLT',
            'name' => 'Sort Healthy Stock',
            'base_uom' => 'Pcs',
            'default_sell_price' => 30000,
            'is_stock_tracked' => true,
        ])
        ->assertStatus(201);

    // 4. Non-Stock without rack
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SRT-NON',
            'name' => 'Sort Non Stock',
            'base_uom' => 'Trip',
            'default_sell_price' => 40000,
            'is_stock_tracked' => false,
        ])
        ->assertStatus(201);

    $stocks = DB::connection('pgsql_super_admin')->table('branch_product_stocks');
    (clone $stocks)->where('product_id', $outRes->json('data.id'))->update([
        'on_hand_qty' => 0,
        'min_reorder_level' => 5,
        'rack_location' => 'R-B',
    ]);
    (clone $stocks)->where('product_id', $lowRes->json('data.id'))->update([
        'on_hand_qty' => 3,
        'min_reorder_level' => 5,
        'rack_location' => 'R-A',
    ]);
    (clone $stocks)->where('product_id', $healthyRes->json('data.id'))->update([
        'on_hand_qty' => 25,
        'min_reorder_level' => 5,
        'rack_location' => null,
    ]);

    // Sort by rack asc: R-A, R-B, then nulls last ordered by sku asc (SRT-HLT, SRT-NON)
    $rackAsc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?page=1&per_page=20&sort=rack&dir=asc');
    $rackAsc->assertStatus(200)
        ->assertJsonPath('data.0.sku', 'SRT-LOW')
        ->assertJsonPath('data.1.sku', 'SRT-OUT')
        ->assertJsonPath('data.2.sku', 'SRT-HLT')
        ->assertJsonPath('data.3.sku', 'SRT-NON');

    // Sort by rack desc: R-B, R-A, then nulls last ordered by sku asc (SRT-HLT, SRT-NON)
    $rackDesc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?page=1&per_page=20&sort=rack&dir=desc');
    $rackDesc->assertStatus(200)
        ->assertJsonPath('data.0.sku', 'SRT-OUT')
        ->assertJsonPath('data.1.sku', 'SRT-LOW')
        ->assertJsonPath('data.2.sku', 'SRT-HLT')
        ->assertJsonPath('data.3.sku', 'SRT-NON');

    // Sort by status asc: Out of Stock -> Low Stock -> Healthy -> Non-Stock
    $statusAsc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?page=1&per_page=20&sort=status&dir=asc');
    $statusAsc->assertStatus(200)
        ->assertJsonPath('data.0.sku', 'SRT-OUT')
        ->assertJsonPath('data.1.sku', 'SRT-LOW')
        ->assertJsonPath('data.2.sku', 'SRT-HLT')
        ->assertJsonPath('data.3.sku', 'SRT-NON');

    // Sort by status desc: Non-Stock -> Healthy -> Low Stock -> Out of Stock
    $statusDesc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?page=1&per_page=20&sort=status&dir=desc');
    $statusDesc->assertStatus(200)
        ->assertJsonPath('data.0.sku', 'SRT-NON')
        ->assertJsonPath('data.1.sku', 'SRT-HLT')
        ->assertJsonPath('data.2.sku', 'SRT-LOW')
        ->assertJsonPath('data.3.sku', 'SRT-OUT');
});

it('archives and restores a product while keeping detail view accessible', function (): void {
    $env = bootstrapCategoryTestWorkspace($this, 'prodarch');
    loginCatEmail($this, $env['bm_email']);

    $created = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'ARC-001',
            'name' => 'Archive Target Item',
            'base_uom' => 'Pcs',
            'default_sell_price' => 25000,
            'is_stock_tracked' => true,
        ])
        ->assertStatus(201);

    $productId = (string) $created->json('data.id');
    $branchId = (string) $env['branch_id'];

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/inventory/products/{$productId}?branch_id={$branchId}")
        ->assertStatus(200)
        ->assertJsonPath('status', 'archived')
        ->assertJsonPath('product_id', $productId);

    $activeList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?page=1&per_page=20');
    $activeList->assertStatus(200)
        ->assertJsonCount(0, 'data')
        ->assertJsonPath('status_counts.ALL', 0)
        ->assertJsonPath('status_counts.ARCHIVED', 1);

    $archivedList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?status=ARCHIVED&page=1&per_page=20');
    $archivedList->assertStatus(200)
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $productId);
    expect($archivedList->json('data.0.deleted_at'))->not->toBeNull();

    $detailRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/products/{$productId}");
    $detailRes->assertStatus(200)
        ->assertJsonPath('data.id', $productId);
    expect($detailRes->json('data.deleted_at'))->not->toBeNull();

    $restoreRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/products/{$productId}/restore", [
            'branch_id' => $branchId,
        ]);
    $restoreRes->assertStatus(200)
        ->assertJsonPath('status', 'restored')
        ->assertJsonPath('data.deleted_at', null);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/products?page=1&per_page=20')
        ->assertStatus(200)
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('status_counts.ALL', 1)
        ->assertJsonPath('status_counts.ARCHIVED', 0);
});

it('sorts and paginates stock movements by occurred_at, qty, sku, and branch', function (): void {
    $env = bootstrapCategoryTestWorkspace($this, 'movsort');
    loginCatEmail($this, $env['bm_email']);

    $prodARes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'MOV-AAA',
            'name' => 'Movement Product A',
            'base_uom' => 'Pcs',
            'default_sell_price' => 15000,
            'is_stock_tracked' => true,
        ])
        ->assertStatus(201);

    $prodBRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'MOV-ZZZ',
            'name' => 'Movement Product Z',
            'base_uom' => 'Pcs',
            'default_sell_price' => 25000,
            'is_stock_tracked' => true,
        ])
        ->assertStatus(201);

    $prodAId = (string) $prodARes->json('data.id');
    $prodBId = (string) $prodBRes->json('data.id');
    $now = now();

    DB::connection('pgsql_super_admin')->table('stock_movements')->insert([
        [
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $env['tenant_id'],
            'branch_id' => $env['branch_id'],
            'product_id' => $prodBId,
            'movement_type' => 'OPENING_BALANCE',
            'reference_type' => 'TEST_INIT',
            'reference_id' => Uuid::v7()->toRfc4122(),
            'qty' => 2,
            'unit_cost' => 10000,
            'balance_after' => 2,
            'occurred_at' => $now->copy()->addMinutes(1),
            'is_sample_data' => false,
            'created_at' => $now->copy()->addMinutes(1),
        ],
        [
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $env['tenant_id'],
            'branch_id' => $env['branch_id'],
            'product_id' => $prodAId,
            'movement_type' => 'GRN',
            'reference_type' => 'TEST_GRN',
            'reference_id' => Uuid::v7()->toRfc4122(),
            'qty' => 15,
            'unit_cost' => 12000,
            'balance_after' => 15,
            'occurred_at' => $now->copy()->addMinutes(5),
            'is_sample_data' => false,
            'created_at' => $now->copy()->addMinutes(5),
        ],
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/movements?page=1&per_page=10&sort=occurred_at&dir=asc')
        ->assertStatus(200)
        ->assertJsonPath('pagination.total', 2)
        ->assertJsonPath('data.0.sku', 'MOV-ZZZ')
        ->assertJsonPath('data.1.sku', 'MOV-AAA');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/movements?page=1&per_page=10&sort=qty&dir=desc')
        ->assertStatus(200)
        ->assertJsonPath('data.0.sku', 'MOV-AAA')
        ->assertJsonPath('data.1.sku', 'MOV-ZZZ');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/movements?page=1&per_page=10&sort=sku&dir=asc')
        ->assertStatus(200)
        ->assertJsonPath('data.0.sku', 'MOV-AAA')
        ->assertJsonPath('data.1.sku', 'MOV-ZZZ');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/movements?page=1&per_page=10&sort=branch&dir=asc')
        ->assertStatus(200)
        ->assertJsonPath('pagination.total', 2)
        ->assertJsonPath('data.0.sku', 'MOV-AAA');
});
