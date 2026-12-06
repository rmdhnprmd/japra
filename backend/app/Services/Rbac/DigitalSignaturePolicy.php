<?php

declare(strict_types=1);

namespace App\Services\Rbac;

use App\Models\Role;
use App\Models\User;
use Carbon\CarbonInterface;

/**
 * Resolves which roles/users require digital signatures for Purchase Order, Sales Quotation,
 * Sales Order, and Approval authorization, and normalizes uploaded or canvas-drawn signature
 * images safely into compact transparent PNGs.
 */
final class DigitalSignaturePolicy
{
    /** @var list<string> */
    public const REQUIRED_PERMISSION_CODES = [
        'purchasing.create_po',
        'sales.create_order',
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
        'SALES_STAFF',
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

    /**
     * Resolves the effective creator signature data URL (snapshotted signature first, with
     * live creator fallback only while the document is still DRAFT).
     */
    public static function resolveCreatorSignature(?string $snapshot, string $status, ?User $creator): ?string
    {
        return $snapshot ?: ($status === 'DRAFT' ? $creator?->signature_data_url : null);
    }

    /**
     * Resolves the effective approver signature data URL (snapshotted signature first, with
     * live approver fallback once the document has moved past pending/cancelled states).
     *
     * @param  list<string>  $inactiveStatuses
     */
    public static function resolveApproverSignature(
        ?string $snapshot,
        string $status,
        ?User $approver,
        array $inactiveStatuses = ['DRAFT', 'PENDING_APPROVAL', 'CANCELLED'],
    ): ?string {
        return $snapshot ?: (! in_array($status, $inactiveStatuses, true) ? $approver?->signature_data_url : null);
    }

    /**
     * Builds the creator signature stamp attributes when an eligible actor acts on a document.
     *
     * @return array{creator_signature?: string, creator_signed_at?: CarbonInterface}
     */
    public static function creatorSignatureStampUpdates(
        User $actor,
        ?string $createdBy,
        ?string $existingSignature,
        bool $allowOverwrite = true,
        ?CarbonInterface $signedAt = null,
    ): array {
        if (! $actor->signature_data_url) {
            return [];
        }

        $canStamp = ($allowOverwrite || $existingSignature === null)
            && ($actor->id === $createdBy || $existingSignature === null);

        if (! $canStamp) {
            return [];
        }

        return [
            'creator_signature' => $actor->signature_data_url,
            'creator_signed_at' => $signedAt ?? now(),
        ];
    }

    /**
     * @return array{approved_by: string, approver_signature: ?string, approved_at: CarbonInterface}
     */
    public static function approvedSignatureAttributes(User $actor, ?CarbonInterface $approvedAt = null): array
    {
        return [
            'approved_by' => $actor->id,
            'approver_signature' => $actor->signature_data_url,
            'approved_at' => $approvedAt ?? now(),
        ];
    }

    /**
     * @return array{approved_by: null, approver_signature: null, approved_at: null}
     */
    public static function clearedApproverAttributes(): array
    {
        return [
            'approved_by' => null,
            'approver_signature' => null,
            'approved_at' => null,
        ];
    }
}
