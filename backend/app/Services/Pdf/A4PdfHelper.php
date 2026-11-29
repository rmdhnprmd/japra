<?php

declare(strict_types=1);

namespace App\Services\Pdf;

/**
 * Pure PDF-1.4 A4 drawing primitives, layout helpers, and shared brand header rendering
 * without external binary dependencies.
 */
final class A4PdfHelper
{
    public const PAGE_WIDTH = 595.28;

    public const PAGE_HEIGHT = 841.89;

    public const MARGIN_X = 42.0;

    public const RIGHT_X = 553.28;

    /**
     * Standard Adobe Type1 Helvetica (F1) glyph widths in 1/1000 em units (ASCII 32..126).
     *
     * @var array<int, int>
     */
    private const HELVETICA_WIDTHS = [
        32 => 278, 33 => 278, 34 => 355, 35 => 556, 36 => 556, 37 => 889, 38 => 667, 39 => 191,
        40 => 333, 41 => 333, 42 => 389, 43 => 584, 44 => 278, 45 => 333, 46 => 278, 47 => 278,
        48 => 556, 49 => 556, 50 => 556, 51 => 556, 52 => 556, 53 => 556, 54 => 556, 55 => 556,
        56 => 556, 57 => 556, 58 => 278, 59 => 278, 60 => 584, 61 => 584, 62 => 584, 63 => 556,
        64 => 1015, 65 => 667, 66 => 667, 67 => 722, 68 => 722, 69 => 667, 70 => 611, 71 => 778,
        72 => 722, 73 => 278, 74 => 500, 75 => 667, 76 => 556, 77 => 833, 78 => 722, 79 => 778,
        80 => 667, 81 => 778, 82 => 722, 83 => 667, 84 => 611, 85 => 722, 86 => 667, 87 => 944,
        88 => 667, 89 => 667, 90 => 611, 91 => 278, 92 => 278, 93 => 278, 94 => 469, 95 => 556,
        96 => 333, 97 => 556, 98 => 556, 99 => 500, 100 => 556, 101 => 556, 102 => 278, 103 => 556,
        104 => 556, 105 => 222, 106 => 222, 107 => 500, 108 => 222, 109 => 833, 110 => 556, 111 => 556,
        112 => 556, 113 => 556, 114 => 333, 115 => 500, 116 => 278, 117 => 556, 118 => 500, 119 => 722,
        120 => 500, 121 => 500, 122 => 500, 123 => 334, 124 => 260, 125 => 334, 126 => 584,
    ];

    /**
     * Standard Adobe Type1 Helvetica-Bold (F2) glyph widths in 1/1000 em units (ASCII 32..126).
     *
     * @var array<int, int>
     */
    private const HELVETICA_BOLD_WIDTHS = [
        32 => 278, 33 => 333, 34 => 474, 35 => 556, 36 => 556, 37 => 889, 38 => 722, 39 => 238,
        40 => 333, 41 => 333, 42 => 389, 43 => 584, 44 => 278, 45 => 333, 46 => 278, 47 => 278,
        48 => 556, 49 => 556, 50 => 556, 51 => 556, 52 => 556, 53 => 556, 54 => 556, 55 => 556,
        56 => 556, 57 => 556, 58 => 333, 59 => 333, 60 => 584, 61 => 584, 62 => 584, 63 => 611,
        64 => 975, 65 => 722, 66 => 722, 67 => 722, 68 => 722, 69 => 667, 70 => 611, 71 => 778,
        72 => 722, 73 => 278, 74 => 556, 75 => 722, 76 => 611, 77 => 833, 78 => 722, 79 => 778,
        80 => 667, 81 => 778, 82 => 722, 83 => 667, 84 => 611, 85 => 722, 86 => 667, 87 => 944,
        88 => 667, 89 => 667, 90 => 611, 91 => 333, 92 => 278, 93 => 333, 94 => 584, 95 => 556,
        96 => 333, 97 => 556, 98 => 611, 99 => 556, 100 => 611, 101 => 556, 102 => 333, 103 => 611,
        104 => 611, 105 => 278, 106 => 278, 107 => 556, 108 => 278, 109 => 889, 110 => 611, 111 => 611,
        112 => 611, 113 => 611, 114 => 389, 115 => 556, 116 => 333, 117 => 611, 118 => 556, 119 => 778,
        120 => 556, 121 => 556, 122 => 500, 123 => 389, 124 => 280, 125 => 389, 126 => 584,
    ];

    /**
     * Renders the left-hand corporate/brand logo (or monogram fallback), brand title,
     * optional legal entity subtitle, and branch address/phone lines.
     *
     * @param  array{
     *   brand_name: string,
     *   legal_name: string,
     *   show_legal_subtitle: bool,
     *   logo_data_url: ?string,
     *   branch_name: ?string,
     *   branch_code: ?string,
     *   branch_address: ?string,
     *   branch_phone: ?string
     * }  $brand
     * @param  array<string, array{width: int, height: int, data: string}>  $pageImages
     * @return array{stream: string, bottom_y: float}
     */
    public function drawBrandHeader(
        array $brand,
        string $eyebrow,
        float $topY,
        array &$pageImages,
        string $imageKey = 'ImBrandLogo',
    ): array {
        $stream = '';
        $badgeBottomY = $topY - 22.0;
        $logoImage = $this->encodeImageAsJpeg($brand['logo_data_url'] ?? null);

        if ($logoImage !== null) {
            $pageImages[$imageKey] = $logoImage;
            $stream .= $this->drawImageCentered($logoImage, $imageKey, self::MARGIN_X, $badgeBottomY, 44.0, 34.0, true);
            $brandX = self::MARGIN_X + 44.0 + 11.0;
        } else {
            $monogram = $this->resolveMonogram($brand['brand_name']);
            $badgeSize = 34.0;
            $stream .= $this->fillAndStrokeRoundedRect(
                self::MARGIN_X,
                $badgeBottomY,
                $badgeSize,
                $badgeSize,
                6.0,
                '0.16 0.13 0.36',
                '0.26 0.22 0.52',
            );
            $stream .= $this->textCenter(
                self::MARGIN_X + ($badgeSize / 2.0),
                $badgeBottomY + 12.5,
                $monogram,
                'F2',
                12.5,
                '1.00 1.00 1.00',
            );
            $brandX = self::MARGIN_X + $badgeSize + 11.0;
        }

        $leftY = $topY + 3.0;
        $stream .= $this->text($brandX, $leftY, $eyebrow, 'F2', 7.0, '0.39 0.33 0.78');
        $leftY -= 13.5;

        foreach ($this->wrapTextByWidth($brand['brand_name'], 'F2', 13.5, 250.0) as $brandLine) {
            $stream .= $this->text($brandX, $leftY, $brandLine, 'F2', 13.5, '0.07 0.09 0.15');
            $leftY -= 15.0;
        }

        if ($brand['show_legal_subtitle'] && trim($brand['legal_name']) !== '') {
            foreach ($this->wrapTextByWidth($brand['legal_name'], 'F1', 8.2, 250.0) as $legalLine) {
                $stream .= $this->text($brandX, $leftY, $legalLine, 'F1', 8.2, '0.34 0.38 0.46');
                $leftY -= 11.0;
            }
        }

        $branchLabel = trim(($brand['branch_name'] ?? 'Main Branch').(! empty($brand['branch_code']) ? ' ('.$brand['branch_code'].')' : ''));
        foreach ($this->wrapTextByWidth($branchLabel, 'F2', 9.0, 250.0) as $branchLine) {
            $stream .= $this->text($brandX, $leftY, $branchLine, 'F2', 9.0, '0.25 0.29 0.36');
            $leftY -= 11.5;
        }

        if (! empty($brand['branch_address'])) {
            foreach ($this->wrapTextByWidth($brand['branch_address'], 'F1', 8.0, 250.0) as $addrLine) {
                $stream .= $this->text($brandX, $leftY, $addrLine, 'F1', 8.0, '0.40 0.44 0.52');
                $leftY -= 10.5;
            }
        }

        if (! empty($brand['branch_phone'])) {
            $stream .= $this->text($brandX, $leftY, 'Tel: '.$brand['branch_phone'], 'F1', 8.0, '0.40 0.44 0.52');
            $leftY -= 10.5;
        }

        return [
            'stream' => $stream,
            'bottom_y' => min($leftY, $badgeBottomY),
        ];
    }

    public function resolveMonogram(string $companyName): string
    {
        $clean = preg_replace('/^(PT|CV|UD|PD)\.?\s+/i', '', trim($this->toPdfSafeAscii($companyName))) ?? $companyName;
        $words = preg_split('/\s+/', trim($clean)) ?: [];
        $letters = '';
        foreach ($words as $word) {
            if ($word !== '' && ctype_alpha($word[0])) {
                $letters .= strtoupper($word[0]);
                if (strlen($letters) === 2) {
                    break;
                }
            }
        }

        return $letters !== '' ? $letters : 'JP';
    }

    public function fillAndStrokeRoundedRect(
        float $x,
        float $y,
        float $width,
        float $height,
        float $radius,
        string $fillRgb,
        string $strokeRgb,
    ): string {
        $r = min($radius, $width / 2.0, $height / 2.0);
        $k = 0.55228475 * $r;
        $x2 = $x + $width;
        $y2 = $y + $height;

        return sprintf(
            "q\n%s rg\n%s RG\n0.6 w\n"
            ."%.2F %.2F m\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."h\nB\nQ\n",
            $fillRgb,
            $strokeRgb,
            $x + $r,
            $y,
            $x2 - $r,
            $y,
            $x2 - $r + $k,
            $y,
            $x2,
            $y + $r - $k,
            $x2,
            $y + $r,
            $x2,
            $y2 - $r,
            $x2,
            $y2 - $r + $k,
            $x2 - $r + $k,
            $y2,
            $x2 - $r,
            $y2,
            $x + $r,
            $y2,
            $x + $r - $k,
            $y2,
            $x,
            $y2 - $r + $k,
            $x,
            $y2 - $r,
            $x,
            $y + $r,
            $x,
            $y + $r - $k,
            $x + $r - $k,
            $y,
            $x + $r,
            $y,
        );
    }

    public function fillTopRoundedBand(
        float $x,
        float $y,
        float $width,
        float $height,
        float $radius,
        string $fillRgb,
        string $strokeRgb,
    ): string {
        $r = min($radius, $width / 2.0, $height);
        $k = 0.55228475 * $r;
        $x2 = $x + $width;
        $y2 = $y + $height;

        return sprintf(
            "q\n%s rg\n%s RG\n0.6 w\n"
            ."%.2F %.2F m\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."h\nB\nQ\n",
            $fillRgb,
            $strokeRgb,
            $x,
            $y,
            $x2,
            $y,
            $x2,
            $y2 - $r,
            $x2,
            $y2 - $r + $k,
            $x2 - $r + $k,
            $y2,
            $x2 - $r,
            $y2,
            $x + $r,
            $y2,
            $x + $r - $k,
            $y2,
            $x,
            $y2 - $r + $k,
            $x,
            $y2 - $r,
        );
    }

    public function fillBottomRoundedBand(
        float $x,
        float $y,
        float $width,
        float $height,
        float $radius,
        string $fillRgb,
        string $strokeRgb,
    ): string {
        $r = min($radius, $width / 2.0, $height);
        $k = 0.55228475 * $r;
        $x2 = $x + $width;
        $y2 = $y + $height;

        return sprintf(
            "q\n%s rg\n%s RG\n0.6 w\n"
            ."%.2F %.2F m\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."h\nB\nQ\n",
            $fillRgb,
            $strokeRgb,
            $x + $r,
            $y,
            $x2 - $r,
            $y,
            $x2 - $r + $k,
            $y,
            $x2,
            $y + $r - $k,
            $x2,
            $y + $r,
            $x2,
            $y2,
            $x,
            $y2,
            $x,
            $y + $r,
            $x,
            $y + $r - $k,
            $x + $r - $k,
            $y,
            $x + $r,
            $y,
        );
    }

    public function fillCircle(float $cx, float $cy, float $r, string $fillRgb): string
    {
        $k = 0.55228475 * $r;

        return sprintf(
            "q\n%s rg\n"
            ."%.2F %.2F m\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."f\nQ\n",
            $fillRgb,
            $cx,
            $cy + $r,
            $cx + $k,
            $cy + $r,
            $cx + $r,
            $cy + $k,
            $cx + $r,
            $cy,
            $cx + $r,
            $cy - $k,
            $cx + $k,
            $cy - $r,
            $cx,
            $cy - $r,
            $cx - $k,
            $cy - $r,
            $cx - $r,
            $cy - $k,
            $cx - $r,
            $cy,
            $cx - $r,
            $cy + $k,
            $cx - $k,
            $cy + $r,
            $cx,
            $cy + $r,
        );
    }

    public function drawPageFooter(string $leftText, int $pageNumber, int $totalPages): string
    {
        $footerY = 28.0;
        $out = $this->hline(self::MARGIN_X, self::RIGHT_X, $footerY + 12.0, '0.86 0.88 0.92');
        $out .= $this->text(
            self::MARGIN_X,
            $footerY,
            $leftText,
            'F1',
            7.5,
            '0.48 0.52 0.58',
        );
        $out .= $this->textRight(
            self::RIGHT_X,
            $footerY,
            sprintf('Page %d of %d | Generated by JapraERP', $pageNumber, $totalPages),
            'F1',
            7.5,
            '0.48 0.52 0.58',
        );

        return $out;
    }

    public function vline(float $x, float $y1, float $y2, string $rgb): string
    {
        return sprintf(
            "q\n%s RG\n0.6 w\n%.2F %.2F m\n%.2F %.2F l\nS\nQ\n",
            $rgb,
            $x,
            $y1,
            $x,
            $y2,
        );
    }

    public function drawWatermark(string $label): string
    {
        $escaped = $this->escapePdfText($label);
        $fontSize = strlen($label) > 10 ? 46.0 : 60.0;
        $textWidth = $this->measureTextWidth($label, 'F2', $fontSize);
        $cos = 0.7071;
        $sin = 0.7071;
        $centerX = self::PAGE_WIDTH / 2.0;
        $centerY = self::PAGE_HEIGHT / 2.0;
        $baselineOffset = $fontSize * 0.35;
        $originX = $centerX - ($textWidth * 0.5 * $cos) + ($baselineOffset * $sin);
        $originY = $centerY - ($textWidth * 0.5 * $sin) - ($baselineOffset * $cos);

        return sprintf(
            "q\n0.88 0.89 0.92 rg\nBT\n/F2 %.2F Tf\n%.4F %.4F %.4F %.4F %.2F %.2F Tm\n(%s) Tj\nET\nQ\n",
            $fontSize,
            $cos,
            $sin,
            -$sin,
            $cos,
            $originX,
            $originY,
            $escaped,
        );
    }

    public function text(float $x, float $y, string $text, string $font, float $size, string $rgb): string
    {
        $escaped = $this->escapePdfText($text);
        $xf = number_format($x, 2, '.', '');
        $yf = number_format($y, 2, '.', '');
        $sf = number_format($size, 2, '.', '');

        return "BT\n/{$font} {$sf} Tf\n{$rgb} rg\n1 0 0 1 {$xf} {$yf} Tm\n({$escaped}) Tj\nET\n";
    }

    public function textRight(float $rightX, float $y, string $text, string $font, float $size, string $rgb): string
    {
        $ascii = $this->toPdfSafeAscii($text);
        $width = $this->measureTextWidth($ascii, $font, $size);
        $x = max(self::MARGIN_X, $rightX - $width);

        return $this->text($x, $y, $ascii, $font, $size, $rgb);
    }

    public function textCenter(float $centerX, float $y, string $text, string $font, float $size, string $rgb): string
    {
        $ascii = $this->toPdfSafeAscii($text);
        $width = $this->measureTextWidth($ascii, $font, $size);
        $x = max(self::MARGIN_X, $centerX - ($width / 2.0));

        return $this->text($x, $y, $ascii, $font, $size, $rgb);
    }

    public function measureTextWidth(string $text, string $font, float $size): float
    {
        $ascii = $this->toPdfSafeAscii($text);
        $widths = $font === 'F2' ? self::HELVETICA_BOLD_WIDTHS : self::HELVETICA_WIDTHS;
        $totalUnits = 0;
        $len = strlen($ascii);
        for ($i = 0; $i < $len; $i++) {
            $code = ord($ascii[$i]);
            $totalUnits += $widths[$code] ?? 556;
        }

        return ($totalUnits / 1000.0) * $size;
    }

    public function hline(float $x1, float $x2, float $y, string $rgb): string
    {
        return sprintf(
            "q\n%s RG\n0.6 w\n%.2F %.2F m\n%.2F %.2F l\nS\nQ\n",
            $rgb,
            $x1,
            $y,
            $x2,
            $y,
        );
    }

    public function fillRect(float $x, float $y, float $width, float $height, string $rgb): string
    {
        return sprintf(
            "q\n%s rg\n%.2F %.2F %.2F %.2F re\nf\nQ\n",
            $rgb,
            $x,
            $y,
            $width,
            $height,
        );
    }

    public function fillAndStrokeRect(
        float $x,
        float $y,
        float $width,
        float $height,
        string $fillRgb,
        string $strokeRgb,
    ): string {
        return sprintf(
            "q\n%s rg\n%s RG\n0.6 w\n%.2F %.2F %.2F %.2F re\nB\nQ\n",
            $fillRgb,
            $strokeRgb,
            $x,
            $y,
            $width,
            $height,
        );
    }

    /**
     * @return list<string>
     */
    public function wrapTextByWidth(string $text, string $font, float $size, float $maxWidth): array
    {
        $normalized = preg_replace('/\s+/', ' ', trim($this->toPdfSafeAscii($text))) ?? '';
        if ($normalized === '') {
            return ['-'];
        }

        $words = explode(' ', $normalized);
        $lines = [];
        $current = '';

        foreach ($words as $word) {
            if ($word === '') {
                continue;
            }
            $candidate = $current === '' ? $word : $current.' '.$word;
            if ($this->measureTextWidth($candidate, $font, $size) <= $maxWidth) {
                $current = $candidate;

                continue;
            }

            if ($current !== '') {
                $lines[] = $current;
                $current = '';
            }

            if ($this->measureTextWidth($word, $font, $size) <= $maxWidth) {
                $current = $word;

                continue;
            }

            // Hard-break single word exceeding maxWidth
            $chunk = '';
            $wordLen = strlen($word);
            for ($i = 0; $i < $wordLen; $i++) {
                $nextChunk = $chunk.$word[$i];
                if ($chunk !== '' && $this->measureTextWidth($nextChunk, $font, $size) > $maxWidth) {
                    $lines[] = $chunk;
                    $chunk = $word[$i];
                } else {
                    $chunk = $nextChunk;
                }
            }
            $current = $chunk;
        }

        if ($current !== '') {
            $lines[] = $current;
        }

        return $lines !== [] ? $lines : ['-'];
    }

    /**
     * @return list<string>
     */
    public function wrapMultilineTextByWidth(string $text, string $font, float $size, float $maxWidth): array
    {
        $ascii = str_replace(["\r\n", "\r"], "\n", $this->toPdfSafeAscii($text));
        $paragraphs = explode("\n", trim($ascii));
        $lines = [];

        foreach ($paragraphs as $paragraph) {
            $trimmed = trim($paragraph);
            if ($trimmed === '') {
                $lines[] = '';

                continue;
            }
            foreach ($this->wrapTextByWidth($trimmed, $font, $size, $maxWidth) as $wrappedLine) {
                $lines[] = $wrappedLine;
            }
        }

        return $lines !== [] ? $lines : ['-'];
    }

    public function toPdfSafeAscii(string $text): string
    {
        $converted = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $text);
        $clean = is_string($converted) && $converted !== '' ? $converted : $text;

        return preg_replace('/[^\x20-\x7E]/', ' ', $clean) ?? '';
    }

    public function escapePdfText(string $text): string
    {
        $ascii = $this->toPdfSafeAscii($text);

        return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $ascii);
    }

    public function formatIdr(float $amount): string
    {
        return 'Rp '.number_format($amount, 0, ',', '.');
    }

    public function formatQty(float $qty): string
    {
        if (abs($qty - round($qty)) < 0.0001) {
            return number_format($qty, 0, ',', '.');
        }

        return rtrim(rtrim(number_format($qty, 4, ',', '.'), '0'), ',');
    }

    /**
     * @return array{width: int, height: int, data: string}|null
     */
    public function encodeImageAsJpeg(?string $dataUrl): ?array
    {
        if (! is_string($dataUrl) || trim($dataUrl) === '' || ! function_exists('imagecreatefromstring')) {
            return null;
        }

        if (! preg_match('/^data:image\/(?:png|jpeg|jpg|webp);base64,([A-Za-z0-9+\/=]+)$/i', trim($dataUrl), $matches)) {
            return null;
        }

        $binary = base64_decode($matches[1], true);
        if (! is_string($binary) || $binary === '') {
            return null;
        }

        $src = @imagecreatefromstring($binary);
        if ($src === false) {
            return null;
        }

        $w = imagesx($src);
        $h = imagesy($src);
        $rgb = imagecreatetruecolor($w, $h);
        if ($rgb === false) {
            unset($src);

            return null;
        }

        $white = imagecolorallocate($rgb, 255, 255, 255);
        if ($white !== false) {
            imagefilledrectangle($rgb, 0, 0, $w - 1, $h - 1, $white);
        }
        imagealphablending($rgb, true);
        imagecopy($rgb, $src, 0, 0, 0, 0, $w, $h);

        ob_start();
        $ok = imagejpeg($rgb, null, 90);
        $jpegBytes = ob_get_clean();

        unset($rgb, $src);

        if (! $ok || ! is_string($jpegBytes) || $jpegBytes === '') {
            return null;
        }

        return [
            'width' => $w,
            'height' => $h,
            'data' => $jpegBytes,
        ];
    }

    /**
     * @param  array{width: int, height: int, data: string}  $image
     */
    public function drawImageCentered(
        array $image,
        string $name,
        float $boxX,
        float $boxY,
        float $boxWidth,
        float $boxHeight,
        bool $centerVertically = false,
    ): string {
        $scale = min($boxWidth / max(1, $image['width']), $boxHeight / max(1, $image['height']));
        $drawW = $image['width'] * $scale;
        $drawH = $image['height'] * $scale;
        $x = $boxX + (($boxWidth - $drawW) / 2.0);
        $y = $centerVertically
            ? $boxY + (($boxHeight - $drawH) / 2.0)
            : $boxY;

        return sprintf(
            "q\n%.2F 0 0 %.2F %.2F %.2F cm\n/%s Do\nQ\n",
            $drawW,
            $drawH,
            $x,
            $y,
            $name,
        );
    }

    /**
     * @param  list<array{stream: string, images: array<string, array{width: int, height: int, data: string}>}>  $pages
     */
    public function compilePdf(array $pages): string
    {
        $objects = [];
        $pageObjectIds = [];

        // 1: Catalog, 2: Pages, 3: Helvetica Regular, 4: Helvetica Bold
        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        $objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
        $objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';

        $nextObjId = 5;
        foreach ($pages as $page) {
            $pageObjId = $nextObjId++;
            $contentObjId = $nextObjId++;
            $pageObjectIds[] = $pageObjId;

            $xObjectRefs = [];
            foreach ($page['images'] as $imageName => $image) {
                $imageObjId = $nextObjId++;
                $xObjectRefs[] = sprintf('/%s %d 0 R', $imageName, $imageObjId);
                $objects[$imageObjId] = sprintf(
                    "<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %d >>\nstream\n%s\nendstream",
                    $image['width'],
                    $image['height'],
                    strlen($image['data']),
                    $image['data'],
                );
            }

            $xObjectDict = $xObjectRefs !== []
                ? ' /XObject << '.implode(' ', $xObjectRefs).' >>'
                : '';

            $objects[$pageObjId] = sprintf(
                '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2F %.2F] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>%s >> /Contents %d 0 R >>',
                self::PAGE_WIDTH,
                self::PAGE_HEIGHT,
                $xObjectDict,
                $contentObjId,
            );
            $stream = $page['stream'];
            $objects[$contentObjId] = '<< /Length '.strlen($stream)." >>\nstream\n{$stream}\nendstream";
        }

        $kids = implode(' ', array_map(static fn (int $id): string => "{$id} 0 R", $pageObjectIds));
        $objects[2] = '<< /Type /Pages /Kids ['.$kids.'] /Count '.count($pageObjectIds).' >>';

        ksort($objects);

        $pdf = "%PDF-1.4\n";
        $offsets = [];
        foreach ($objects as $id => $body) {
            $offsets[$id] = strlen($pdf);
            $pdf .= "{$id} 0 obj\n{$body}\nendobj\n";
        }

        $xrefOffset = strlen($pdf);
        $maxId = max(array_keys($objects));
        $pdf .= "xref\n0 ".($maxId + 1)."\n";
        $pdf .= "0000000000 65535 f \n";
        for ($i = 1; $i <= $maxId; $i++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$i] ?? 0);
        }

        $pdf .= "trailer\n<< /Size ".($maxId + 1)." /Root 1 0 R >>\n";
        $pdf .= "startxref\n{$xrefOffset}\n%%EOF\n";

        return $pdf;
    }
}
