<?php

declare(strict_types=1);

namespace App\Services\Security;

/**
 * Validates uploaded profile avatar images (PNG, JPEG, WEBP) and normalizes them into
 * a square 256x256 PNG data URL while stripping metadata chunks.
 */
final class ProfileAvatarService
{
    private const MAX_DECODED_BYTES = 2_097_152; // 2 MB

    private const OUTPUT_SIZE = 256;

    public function normalizeAvatarDataUrl(string $rawDataUrl): ?string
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
        if ($srcW < 16 || $srcH < 16 || $srcW > 4096 || $srcH > 4096) {
            unset($source);

            return null;
        }

        // Center-crop to a square before scaling so avatars stay proportional in circular frames
        $cropSize = min($srcW, $srcH);
        $srcX = (int) floor(($srcW - $cropSize) / 2);
        $srcY = (int) floor(($srcH - $cropSize) / 2);

        $canvas = imagecreatetruecolor(self::OUTPUT_SIZE, self::OUTPUT_SIZE);
        if ($canvas === false) {
            unset($source);

            return null;
        }

        imagealphablending($canvas, false);
        imagesavealpha($canvas, true);
        $transparent = imagecolorallocatealpha($canvas, 0, 0, 0, 127);
        if ($transparent !== false) {
            imagefilledrectangle($canvas, 0, 0, self::OUTPUT_SIZE - 1, self::OUTPUT_SIZE - 1, $transparent);
        }

        imagecopyresampled(
            $canvas,
            $source,
            0,
            0,
            $srcX,
            $srcY,
            self::OUTPUT_SIZE,
            self::OUTPUT_SIZE,
            $cropSize,
            $cropSize,
        );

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
