<?php

declare(strict_types=1);

namespace App\Services\Inventory;

/**
 * Validates uploaded product photos (PNG, JPEG, WEBP) up to 2 MB, center-crops to 4:3,
 * resizes to 320x240px via GD, and encodes as compact WebP (or JPEG fallback) data URL
 * so offline POS IndexedDB storage stays fast and self-contained.
 */
final class ProductImageService
{
    private const MAX_DECODED_BYTES = 2_097_152; // 2 MB

    private const OUTPUT_WIDTH = 320;

    private const OUTPUT_HEIGHT = 240;

    public function normalizeProductImageDataUrl(string $rawDataUrl): ?string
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

        // Center-crop to 4:3 so catalog cards stay uniform without distortion
        $targetRatio = self::OUTPUT_WIDTH / self::OUTPUT_HEIGHT;
        $srcRatio = $srcW / $srcH;

        if ($srcRatio > $targetRatio) {
            $cropH = $srcH;
            $cropW = max(1, min($srcW, (int) round($srcH * $targetRatio)));
        } else {
            $cropW = $srcW;
            $cropH = max(1, min($srcH, (int) round($srcW / $targetRatio)));
        }

        $srcX = (int) floor(($srcW - $cropW) / 2);
        $srcY = (int) floor(($srcH - $cropH) / 2);

        $canvas = imagecreatetruecolor(self::OUTPUT_WIDTH, self::OUTPUT_HEIGHT);
        if ($canvas === false) {
            unset($source);

            return null;
        }

        $useWebp = function_exists('imagewebp');
        if ($useWebp) {
            imagealphablending($canvas, false);
            imagesavealpha($canvas, true);
            $transparent = imagecolorallocatealpha($canvas, 0, 0, 0, 127);
            if ($transparent !== false) {
                imagefilledrectangle($canvas, 0, 0, self::OUTPUT_WIDTH - 1, self::OUTPUT_HEIGHT - 1, $transparent);
            }
        } else {
            $white = imagecolorallocate($canvas, 255, 255, 255);
            if ($white !== false) {
                imagefilledrectangle($canvas, 0, 0, self::OUTPUT_WIDTH - 1, self::OUTPUT_HEIGHT - 1, $white);
            }
        }

        imagecopyresampled(
            $canvas,
            $source,
            0,
            0,
            $srcX,
            $srcY,
            self::OUTPUT_WIDTH,
            self::OUTPUT_HEIGHT,
            $cropW,
            $cropH,
        );

        ob_start();
        $ok = $useWebp
            ? imagewebp($canvas, null, 78)
            : imagejpeg($canvas, null, 80);
        $encoded = ob_get_clean();

        unset($canvas, $source);

        if (! $ok || ! is_string($encoded) || $encoded === '') {
            return null;
        }

        $mime = $useWebp ? 'image/webp' : 'image/jpeg';

        return "data:{$mime};base64,".base64_encode($encoded);
    }
}
