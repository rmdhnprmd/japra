<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Models\Tenant;
use App\Services\Workspace\BrandIdentityResolver;
use App\Services\Workspace\CompanyLogoService;

function makePngDataUrl(int $width, int $height, bool $withAlpha = false): string
{
    $img = imagecreatetruecolor($width, $height);
    if ($withAlpha) {
        imagealphablending($img, false);
        imagesavealpha($img, true);
        $transparent = imagecolorallocatealpha($img, 0, 0, 0, 127);
        imagefilledrectangle($img, 0, 0, $width - 1, $height - 1, $transparent);
        $red = imagecolorallocatealpha($img, 200, 40, 40, 0);
        imagefilledrectangle($img, 2, 2, max(2, $width - 3), max(2, $height - 3), $red);
    } else {
        $bg = imagecolorallocate($img, 30, 64, 175);
        imagefilledrectangle($img, 0, 0, $width - 1, $height - 1, $bg);
    }

    ob_start();
    imagepng($img);
    $bytes = ob_get_clean();
    unset($img);

    return 'data:image/png;base64,'.base64_encode((string) $bytes);
}

it('scales wide logos proportionally within 512x256 without square cropping and preserves alpha', function (): void {
    $service = new CompanyLogoService;

    $rawWide = makePngDataUrl(800, 200, withAlpha: true);
    $normalized = $service->normalizeLogoDataUrl($rawWide);

    expect($normalized)->not->toBeNull();
    expect($normalized)->toStartWith('data:image/png;base64,');

    $binary = base64_decode(substr((string) $normalized, strlen('data:image/png;base64,')), true);
    $decoded = imagecreatefromstring((string) $binary);
    expect($decoded)->not->toBeFalse();
    expect(imagesx($decoded))->toBe(512);
    expect(imagesy($decoded))->toBe(128);

    // Top-left corner pixel must remain fully transparent (alpha = 127)
    $alpha = (imagecolorat($decoded, 0, 0) >> 24) & 0x7F;
    expect($alpha)->toBe(127);
    unset($decoded);

    // Tall logo scales to max height 256 without square cropping
    $rawTall = makePngDataUrl(200, 400);
    $normalizedTall = $service->normalizeLogoDataUrl($rawTall);
    $tallBinary = base64_decode(substr((string) $normalizedTall, strlen('data:image/png;base64,')), true);
    $tallDecoded = imagecreatefromstring((string) $tallBinary);
    expect(imagesx($tallDecoded))->toBe(128);
    expect(imagesy($tallDecoded))->toBe(256);
    unset($tallDecoded);

    // Small logo is not upscaled
    $rawSmall = makePngDataUrl(120, 60);
    $normalizedSmall = $service->normalizeLogoDataUrl($rawSmall);
    $smallBinary = base64_decode(substr((string) $normalizedSmall, strlen('data:image/png;base64,')), true);
    $smallDecoded = imagecreatefromstring((string) $smallBinary);
    expect(imagesx($smallDecoded))->toBe(120);
    expect(imagesy($smallDecoded))->toBe(60);
    unset($smallDecoded);
});

it('rejects invalid, corrupt, too-small, or oversized logo inputs', function (): void {
    $service = new CompanyLogoService;

    expect($service->normalizeLogoDataUrl('not-a-data-url'))->toBeNull();
    expect($service->normalizeLogoDataUrl('data:image/svg+xml;base64,'.base64_encode('<svg></svg>')))->toBeNull();
    expect($service->normalizeLogoDataUrl('data:image/png;base64,not-valid-image-bytes'))->toBeNull();
    expect($service->normalizeLogoDataUrl(makePngDataUrl(8, 8)))->toBeNull();

    // > 2 MB payload
    $oversized = 'data:image/png;base64,'.base64_encode(str_repeat('A', 2_097_153));
    expect($service->normalizeLogoDataUrl($oversized))->toBeNull();
});

it('resolves hierarchical brand identity across unit, tenant, and branch', function (): void {
    $resolver = new BrandIdentityResolver;

    $tenant = new Tenant([
        'legal_name' => 'PT Japra Nusantara Retail',
        'display_name' => 'Japra Group',
        'logo_data_url' => 'data:image/png;base64,TENANTLOGO',
    ]);
    $unitWithOverride = new BusinessUnit([
        'name' => 'Unit Kopi',
        'brand_name' => 'Kopi Kenangan Rasa',
        'logo_data_url' => 'data:image/png;base64,UNITLOGO',
    ]);
    $branch = new Branch([
        'name' => 'Cabang Kemang',
        'code' => 'JKT-KMG',
        'address' => 'Jl. Kemang Raya No. 12',
        'phone_number' => '021-7778899',
    ]);

    $overrideResolved = $resolver->resolve($tenant, $unitWithOverride, $branch);
    expect($overrideResolved)->toBe([
        'brand_name' => 'Kopi Kenangan Rasa',
        'legal_name' => 'PT Japra Nusantara Retail',
        'show_legal_subtitle' => true,
        'logo_data_url' => 'data:image/png;base64,UNITLOGO',
        'branch_name' => 'Cabang Kemang',
        'branch_code' => 'JKT-KMG',
        'branch_address' => 'Jl. Kemang Raya No. 12',
        'branch_phone' => '021-7778899',
    ]);

    // Blank unit overrides fall back to tenant display_name and logo
    $blankUnit = new BusinessUnit([
        'name' => 'Unit Utama',
        'brand_name' => '   ',
        'logo_data_url' => '',
    ]);
    $fallbackResolved = $resolver->resolve($tenant, $blankUnit, null);
    expect($fallbackResolved)->toBe([
        'brand_name' => 'Japra Group',
        'legal_name' => 'PT Japra Nusantara Retail',
        'show_legal_subtitle' => true,
        'logo_data_url' => 'data:image/png;base64,TENANTLOGO',
        'branch_name' => null,
        'branch_code' => null,
        'branch_address' => null,
        'branch_phone' => null,
    ]);

    // show_legal_subtitle is false when brand_name matches legal_name (case-insensitively)
    $sameBrandTenant = new Tenant([
        'legal_name' => 'PT Japra Nusantara Retail',
        'display_name' => 'pt japra nusantara retail',
        'logo_data_url' => null,
    ]);
    $sameBrandResolved = $resolver->resolve($sameBrandTenant);
    expect($sameBrandResolved['brand_name'])->toBe('pt japra nusantara retail');
    expect($sameBrandResolved['legal_name'])->toBe('PT Japra Nusantara Retail');
    expect($sameBrandResolved['show_legal_subtitle'])->toBeFalse();
    expect($sameBrandResolved['logo_data_url'])->toBeNull();
});
