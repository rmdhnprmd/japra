<?php

declare(strict_types=1);

namespace App\Services\Workspace;

/**
 * Validates uploaded company or business-unit logos (PNG, JPEG, WEBP) and normalizes
 * them proportionally inside a 512x256 bounding box as transparent PNG data URLs.
 */
final class CompanyLogoService
{
    private const MAX_DECODED_BYTES = 2_097_152; // 2 MB

    private const MAX_WIDTH = 512;

    private const MAX_HEIGHT = 256;

    public function normalizeLogoDataUrl(string $rawDataUrl): ?string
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

        // Preserve aspect ratio within 512x256 without cropping or upscaling
        $scale = min(self::MAX_WIDTH / $srcW, self::MAX_HEIGHT / $srcH, 1.0);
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

        imagecopyresampled(
            $canvas,
            $source,
            0,
            0,
            0,
            0,
            $dstW,
            $dstH,
            $srcW,
            $srcH,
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
