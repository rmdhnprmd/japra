<?php

declare(strict_types=1);

namespace App\Services\Rbac;

use App\Models\Role;
use App\Models\User;

/**
 * Resolves which roles/users require digital signatures for Purchase Order & Approval authorization,
 * and normalizes uploaded or canvas-drawn signature images safely into compact transparent PNGs.
 */
final class DigitalSignaturePolicy
{
    /** @var list<string> */
    public const REQUIRED_PERMISSION_CODES = [
        'purchasing.create_po',
        'approvals.approve_level1',
        'approvals.approve_executive',
        'approvals.payroll_final',
    ];

    /** @var list<string> */
    public const REQUIRED_ROLE_CODES = [
        'TENANT_ADMIN',
        'CO_ADMIN',
        'BRANCH_MANAGER',
        'PURCHASING',
    ];

    private const MAX_DECODED_BYTES = 1_048_576; // 1 MB

    private const MAX_OUTPUT_WIDTH = 420;

    private const MAX_OUTPUT_HEIGHT = 160;

    /**
     * @param  list<string>|null  $permissionCodes
     */
    public function userRequiresSignature(
        User $user,
        bool $hasActiveDeputy = false,
        ?array $permissionCodes = null,
    ): bool {
        if ($hasActiveDeputy) {
            return true;
        }

        $user->loadMissing('roles.permissions');

        foreach ($user->roleCodes() as $code) {
            if (in_array(strtoupper($code), self::REQUIRED_ROLE_CODES, true)) {
                return true;
            }
        }

        $resolvedPerms = $permissionCodes ?? $user->roles
            ->flatMap(static fn (Role $role) => $role->permissions->pluck('code'))
            ->unique()
            ->values()
            ->all();

        foreach ($resolvedPerms as $perm) {
            if (in_array($perm, self::REQUIRED_PERMISSION_CODES, true)) {
                return true;
            }
        }

        return false;
    }

    public function roleRequiresSignature(Role $role): bool
    {
        if (in_array(strtoupper($role->code), self::REQUIRED_ROLE_CODES, true)) {
            return true;
        }

        $role->loadMissing('permissions');

        foreach ($role->permissionCodes() as $perm) {
            if (in_array($perm, self::REQUIRED_PERMISSION_CODES, true)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Validates a base64 image data URL (PNG, JPEG, WEBP) and normalizes it into a compact
     * transparent PNG data URL capped at 420x160px.
     */
    public function normalizeSignatureDataUrl(string $rawDataUrl): ?string
    {
        $trimmed = trim($rawDataUrl);
        if (! preg_match('/^data:image\/(?:png|jpeg|jpg|webp);base64,([A-Za-z0-9+\/=]+)$/i', $trimmed, $matches)) {
            return null;
        }

        $binary = base64_decode($matches[1], true);
        if (! is_string($binary) || $binary === '' || strlen($binary) > self::MAX_DECODED_BYTES) {
            return null;
        }

        $source = @imagecreatefromstring($binary);
        if ($source === false) {
            return null;
        }

        $srcW = imagesx($source);
        $srcH = imagesy($source);
        if ($srcW < 10 || $srcH < 10 || $srcW > 2500 || $srcH > 1500) {
            unset($source);

            return null;
        }

        $scale = min(1.0, self::MAX_OUTPUT_WIDTH / $srcW, self::MAX_OUTPUT_HEIGHT / $srcH);
        $dstW = max(1, (int) round($srcW * $scale));
        $dstH = max(1, (int) round($srcH * $scale));

        $canvas = imagecreatetruecolor($dstW, $dstH);
        if ($canvas === false) {
            unset($source);

            return null;
        }

        imagealphablending($canvas, false);
        imagesavealpha($canvas, true);
        $transparent = imagecolorallocatealpha($canvas, 0, 0, 0, 127);
        if ($transparent !== false) {
            imagefilledrectangle($canvas, 0, 0, $dstW - 1, $dstH - 1, $transparent);
        }

        imagecopyresampled($canvas, $source, 0, 0, 0, 0, $dstW, $dstH, $srcW, $srcH);

        ob_start();
        $ok = imagepng($canvas, null, 6);
        $pngBytes = ob_get_clean();

        unset($canvas, $source);

        if (! $ok || ! is_string($pngBytes) || $pngBytes === '') {
            return null;
        }

        return 'data:image/png;base64,'.base64_encode($pngBytes);
    }
}
