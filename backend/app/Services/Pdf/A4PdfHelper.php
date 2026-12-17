<?php

declare(strict_types=1);

namespace App\Services\Pdf;

use App\Services\Rbac\DigitalSignaturePolicy;
use Carbon\CarbonInterface;
use DateTimeImmutable;
use DateTimeZone;
use Throwable;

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

    public const FONT_SANS = 'F1';

    public const FONT_SANS_BOLD = 'F2';

    public const FONT_MONO = 'F3';

    public const FONT_MONO_BOLD = 'F4';

    /** @var array<string, ?TrueTypeFont>|null */
    private ?array $embeddedFonts = null;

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
        $badgeBottomY = $topY - 24.0;
        $logoImage = $this->encodeImageAsJpeg($brand['logo_data_url'] ?? null);

        if ($logoImage !== null) {
            $pageImages[$imageKey] = $logoImage;
            $stream .= $this->drawImageCentered($logoImage, $imageKey, self::MARGIN_X, $badgeBottomY, 46.0, 36.0, true);
            $brandX = self::MARGIN_X + 46.0 + 12.0;
        } else {
            $monogram = $this->resolveMonogram($brand['brand_name']);
            $badgeSize = 36.0;
            $stream .= $this->fillAndStrokeRoundedRect(
                self::MARGIN_X,
                $badgeBottomY,
                $badgeSize,
                $badgeSize,
                6.5,
                '0.16 0.13 0.36',
                '0.26 0.22 0.52',
            );
            $stream .= $this->textCenter(
                self::MARGIN_X + ($badgeSize / 2.0),
                $badgeBottomY + 13.5,
                $monogram,
                self::FONT_MONO_BOLD,
                11.5,
                '1.00 1.00 1.00',
            );
            $brandX = self::MARGIN_X + $badgeSize + 12.0;
        }

        $leftY = $topY + 4.0;
        $stream .= $this->text($brandX, $leftY, $eyebrow, self::FONT_MONO_BOLD, 7.2, '0.39 0.33 0.78', 0.85);
        $leftY -= 15.5;

        foreach ($this->wrapTextByWidth($brand['brand_name'], self::FONT_SANS_BOLD, 14.5, 250.0) as $brandLine) {
            $stream .= $this->text($brandX, $leftY, $brandLine, self::FONT_SANS_BOLD, 14.5, '0.07 0.09 0.15');
            $leftY -= 16.5;
        }

        if ($brand['show_legal_subtitle'] && trim($brand['legal_name']) !== '') {
            foreach ($this->wrapTextByWidth($brand['legal_name'], self::FONT_SANS, 8.6, 250.0) as $legalLine) {
                $stream .= $this->text($brandX, $leftY, $legalLine, self::FONT_SANS, 8.6, '0.34 0.38 0.46');
                $leftY -= 12.5;
            }
        }

        $branchLabel = trim(($brand['branch_name'] ?? 'Main Branch').(! empty($brand['branch_code']) ? ' ('.$brand['branch_code'].')' : ''));
        foreach ($this->wrapTextByWidth($branchLabel, self::FONT_SANS_BOLD, 9.2, 250.0) as $branchLine) {
            $stream .= $this->text($brandX, $leftY, $branchLine, self::FONT_SANS_BOLD, 9.2, '0.25 0.29 0.36');
            $leftY -= 13.0;
        }

        if (! empty($brand['branch_address'])) {
            foreach ($this->wrapTextByWidth($brand['branch_address'], self::FONT_SANS, 8.2, 250.0) as $addrLine) {
                $stream .= $this->text($brandX, $leftY, $addrLine, self::FONT_SANS, 8.2, '0.40 0.44 0.52');
                $leftY -= 11.8;
            }
        }

        if (! empty($brand['branch_phone'])) {
            $stream .= $this->text($brandX, $leftY, 'Tel: '.$brand['branch_phone'], self::FONT_MONO, 7.8, '0.40 0.44 0.52');
            $leftY -= 11.8;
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
        $out = $this->hline(self::MARGIN_X, self::RIGHT_X, $footerY + 13.0, '0.86 0.88 0.92');
        $out .= $this->text(
            self::MARGIN_X,
            $footerY,
            $leftText,
            self::FONT_MONO,
            7.0,
            '0.54 0.57 0.63',
        );
        $out .= $this->textRight(
            self::RIGHT_X,
            $footerY,
            sprintf('Page %d of %d | Generated by JapraERP', $pageNumber, $totalPages),
            self::FONT_MONO,
            7.0,
            '0.54 0.57 0.63',
        );

        return $out;
    }

    public function formatStatusLabel(string $status): string
    {
        $trimmed = trim($status);
        if ($trimmed === '') {
            return '-';
        }

        $words = preg_split('/[_\s]+/', strtolower($trimmed)) ?: [];

        return implode(' ', array_map(
            static fn (string $word): string => $word !== '' ? ucfirst($word) : '',
            array_filter($words, static fn (string $w): bool => $w !== ''),
        ));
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

    public function text(
        float $x,
        float $y,
        string $text,
        string $font,
        float $size,
        string $rgb,
        float $charSpacing = 0.0,
    ): string {
        $escaped = $this->escapePdfText($text);
        $xf = number_format($x, 2, '.', '');
        $yf = number_format($y, 2, '.', '');
        $sf = number_format($size, 2, '.', '');
        $tcOp = $charSpacing !== 0.0
            ? number_format($charSpacing, 2, '.', '')." Tc\n"
            : "0 Tc\n";

        return "BT\n/{$font} {$sf} Tf\n{$tcOp}{$rgb} rg\n1 0 0 1 {$xf} {$yf} Tm\n({$escaped}) Tj\nET\n";
    }

    public function textRight(
        float $rightX,
        float $y,
        string $text,
        string $font,
        float $size,
        string $rgb,
        float $charSpacing = 0.0,
    ): string {
        $ascii = $this->toPdfSafeAscii($text);
        $width = $this->measureTextWidth($ascii, $font, $size, $charSpacing);
        $x = max(self::MARGIN_X, $rightX - $width);

        return $this->text($x, $y, $ascii, $font, $size, $rgb, $charSpacing);
    }

    public function textCenter(
        float $centerX,
        float $y,
        string $text,
        string $font,
        float $size,
        string $rgb,
        float $charSpacing = 0.0,
    ): string {
        $ascii = $this->toPdfSafeAscii($text);
        $width = $this->measureTextWidth($ascii, $font, $size, $charSpacing);
        $x = max(self::MARGIN_X, $centerX - ($width / 2.0));

        return $this->text($x, $y, $ascii, $font, $size, $rgb, $charSpacing);
    }

    public function measureTextWidth(string $text, string $font, float $size, float $charSpacing = 0.0): float
    {
        $ascii = $this->toPdfSafeAscii($text);
        $len = strlen($ascii);
        if ($len === 0) {
            return 0.0;
        }

        $fonts = $this->loadEmbeddedFonts();
        $ttf = $fonts[$font] ?? null;

        if ($ttf !== null) {
            $widths = $ttf->widths;
            $fallback = $widths[32] ?? 556;
        } elseif ($font === self::FONT_MONO || $font === self::FONT_MONO_BOLD) {
            return ($len * 0.6 * $size) + (max(0, $len - 1) * $charSpacing);
        } else {
            $widths = $font === self::FONT_SANS_BOLD ? self::HELVETICA_BOLD_WIDTHS : self::HELVETICA_WIDTHS;
            $fallback = 556;
        }

        $totalUnits = 0;
        for ($i = 0; $i < $len; $i++) {
            $code = ord($ascii[$i]);
            $totalUnits += $widths[$code] ?? $fallback;
        }

        return (($totalUnits / 1000.0) * $size) + (max(0, $len - 1) * $charSpacing);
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
    public function encodeSignatureAsJpeg(?string $dataUrl): ?array
    {
        return $this->encodeImageAsJpeg($dataUrl, trimWhitespace: true, jpegQuality: 94);
    }

    /**
     * @return array{width: int, height: int, data: string}|null
     */
    public function encodeImageAsJpeg(
        ?string $dataUrl,
        bool $trimWhitespace = false,
        int $jpegQuality = 90,
    ): ?array {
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

        $srcX = 0;
        $srcY = 0;
        $w = imagesx($src);
        $h = imagesy($src);

        if ($trimWhitespace) {
            $bounds = DigitalSignaturePolicy::detectInkBoundingBox($src);
            $srcX = $bounds['x'];
            $srcY = $bounds['y'];
            $w = $bounds['width'];
            $h = $bounds['height'];
        }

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
        imagecopy($rgb, $src, 0, 0, $srcX, $srcY, $w, $h);

        ob_start();
        $ok = imagejpeg($rgb, null, $jpegQuality);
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
     * Builds the branch display label from a resolved brand payload.
     *
     * @param  array{branch_name?: ?string, branch_code?: ?string}  $brand
     */
    public function formatBranchLabel(array $brand): string
    {
        return trim(($brand['branch_name'] ?? 'Main Branch').(! empty($brand['branch_code']) ? ' ('.$brand['branch_code'].')' : ''));
    }

    public function sanitizeFilename(string $documentNumber, string $fallback = 'document'): string
    {
        return self::sanitizePdfFilename($documentNumber, $fallback);
    }

    public static function sanitizePdfFilename(string $documentNumber, string $fallback = 'document'): string
    {
        $safeNumber = preg_replace('/[^A-Za-z0-9._-]/', '-', $documentNumber);

        return ($safeNumber !== null && $safeNumber !== '' ? $safeNumber : $fallback).'.pdf';
    }

    public static function resolveWorkspaceTimezone(?string $branchTimezone, ?string $tenantDefaultTimezone = null): string
    {
        foreach ([$branchTimezone, $tenantDefaultTimezone] as $candidate) {
            if (! is_string($candidate)) {
                continue;
            }

            $trimmed = trim($candidate);
            if ($trimmed === '') {
                continue;
            }

            try {
                new DateTimeZone($trimmed);

                return $trimmed;
            } catch (Throwable) {
                continue;
            }
        }

        return 'Asia/Jakarta';
    }

    public static function resolveTimezoneAbbreviation(string $timezone): string
    {
        return match ($timezone) {
            'Asia/Jakarta', 'Asia/Pontianak' => 'WIB',
            'Asia/Makassar', 'Asia/Ujung_Pandang' => 'WITA',
            'Asia/Jayapura' => 'WIT',
            default => (new DateTimeImmutable('now', new DateTimeZone(self::resolveWorkspaceTimezone($timezone))))->format('T'),
        };
    }

    public function formatWorkspaceTimestamp(
        ?CarbonInterface $timestamp,
        ?string $timezone = null,
        ?string $suffix = null,
        string $fallback = '-',
    ): string {
        if ($timestamp === null) {
            return $fallback;
        }

        $resolvedTz = self::resolveWorkspaceTimezone($timezone);
        $resolvedSuffix = $suffix ?? ' '.self::resolveTimezoneAbbreviation($resolvedTz);

        return $timestamp->copy()->timezone($resolvedTz)->format('d M Y, H:i').$resolvedSuffix;
    }

    public function formatJakartaTimestamp(?CarbonInterface $timestamp, string $suffix = ' WIB', string $fallback = '-'): string
    {
        return $this->formatWorkspaceTimestamp($timestamp, 'Asia/Jakarta', $suffix, $fallback);
    }

    /**
     * Renders the standard 2-tone top bar and optional diagonal status watermark.
     */
    public function beginPageStream(?string $watermark = null): string
    {
        $stream = $this->fillRect(0.0, self::PAGE_HEIGHT - 8.0, self::PAGE_WIDTH, 8.0, '0.16 0.13 0.36');
        $stream .= $this->fillRect(0.0, self::PAGE_HEIGHT - 10.5, self::PAGE_WIDTH, 2.5, '0.39 0.33 0.78');
        if ($watermark !== null && $watermark !== '') {
            $stream .= $this->drawWatermark($watermark);
        }

        return $stream;
    }

    /**
     * Renders a status pill right-aligned at `$rightX`.
     */
    public function drawStatusBadge(float $rightX, float $bottomY, string $status, string $tone = 'neutral'): string
    {
        [$fillRgb, $borderRgb, $textRgb] = match ($tone) {
            'mint' => ['0.91 0.97 0.93', '0.62 0.86 0.71', '0.07 0.42 0.23'],
            'sky' => ['0.91 0.95 0.99', '0.62 0.78 0.94', '0.10 0.34 0.62'],
            'indigo' => ['0.93 0.94 0.99', '0.73 0.76 0.93', '0.24 0.23 0.56'],
            'amber' => ['0.99 0.95 0.87', '0.94 0.79 0.48', '0.56 0.31 0.04'],
            'danger' => ['0.99 0.92 0.92', '0.93 0.70 0.70', '0.60 0.12 0.12'],
            default => ['0.94 0.95 0.97', '0.79 0.82 0.88', '0.25 0.29 0.36'],
        };

        $label = 'Status: '.$this->formatStatusLabel($status);
        $textWidth = $this->measureTextWidth($label, self::FONT_MONO_BOLD, 7.6);
        $badgeWidth = $textWidth + 23.0;
        $badgeHeight = 17.5;
        $badgeX = $rightX - $badgeWidth;

        $out = $this->fillAndStrokeRoundedRect($badgeX, $bottomY, $badgeWidth, $badgeHeight, 8.75, $fillRgb, $borderRgb);
        $out .= $this->fillCircle($badgeX + 9.0, $bottomY + ($badgeHeight / 2.0), 2.2, $textRgb);
        $out .= $this->text($badgeX + 15.0, $bottomY + 6.0, $label, self::FONT_MONO_BOLD, 7.6, $textRgb);

        return $out;
    }

    /**
     * Renders the right-aligned document heading (Title, Number, and optional Status Pill).
     *
     * @return array{stream: string, bottom_y: float}
     */
    public function drawDocumentTitleBlock(
        string $documentTitle,
        string $documentNumber,
        ?string $status,
        ?string $statusTone,
        float $topY,
    ): array {
        $metaY = $topY;
        $stream = $this->textRight(self::RIGHT_X, $metaY, $documentTitle, self::FONT_SANS_BOLD, 16.5, '0.16 0.13 0.36');
        $metaY -= 16.5;
        $stream .= $this->textRight(self::RIGHT_X, $metaY, $documentNumber, self::FONT_MONO_BOLD, 10.5, '0.07 0.09 0.15');
        if ($status !== null && trim($status) !== '') {
            $metaY -= 22.0;
            $stream .= $this->drawStatusBadge(self::RIGHT_X, $metaY, $status, $statusTone ?? 'neutral');
        }
        $metaY -= 8.0;

        return [
            'stream' => $stream,
            'bottom_y' => $metaY,
        ];
    }

    /**
     * Renders the rounded quick metadata strip evenly divided across `$cells`.
     *
     * @param  list<array{label: string, value: string, mono?: bool}>  $cells
     * @return array{stream: string, bottom_y: float}
     */
    public function drawMetadataStrip(float $topY, array $cells, float $stripHeight = 38.0): array
    {
        $stripBottomY = $topY - $stripHeight;
        $stripWidth = self::RIGHT_X - self::MARGIN_X;
        $stream = $this->fillAndStrokeRoundedRect(
            self::MARGIN_X,
            $stripBottomY,
            $stripWidth,
            $stripHeight,
            5.5,
            '0.960 0.965 0.978',
            '0.84 0.86 0.91',
        );

        $cellCount = max(1, count($cells));
        $cellWidth = $stripWidth / $cellCount;
        foreach ($cells as $cellIdx => $cell) {
            $cellX = self::MARGIN_X + ($cellIdx * $cellWidth);
            if ($cellIdx > 0) {
                $stream .= $this->vline($cellX, $stripBottomY + 5.5, $stripBottomY + $stripHeight - 5.5, '0.84 0.86 0.91');
            }
            $stream .= $this->text($cellX + 10.5, $stripBottomY + 24.5, $cell['label'], self::FONT_MONO_BOLD, 6.5, '0.42 0.46 0.54', 0.4);
            $isMono = (bool) ($cell['mono'] ?? false);
            $stream .= $this->text(
                $cellX + 10.5,
                $stripBottomY + 10.0,
                $cell['value'],
                $isMono ? self::FONT_MONO_BOLD : self::FONT_SANS_BOLD,
                $isMono ? 8.2 : 8.6,
                '0.10 0.12 0.18',
            );
        }

        return [
            'stream' => $stream,
            'bottom_y' => $stripBottomY,
        ];
    }

    /**
     * Builds wrapped contact text specs for Customer / Supplier bento info cards.
     *
     * @return list<array{text: string, font: string, size: float, color: string, step: float}>
     */
    public function buildPartyContactLines(
        ?string $name,
        ?string $code,
        ?string $address,
        ?string $email,
        ?string $phone,
        ?string $npwp,
        float $maxWidth,
        string $fallbackName = 'Customer',
        bool $includeAddress = true,
        ?string $picName = null,
    ): array {
        $displayName = trim(($name ?? $fallbackName).($code ? ' ['.$code.']' : ''));
        $lines = [];
        foreach ($this->wrapTextByWidth($displayName, self::FONT_SANS_BOLD, 9.8, $maxWidth) as $chunk) {
            $lines[] = ['text' => $chunk, 'font' => self::FONT_SANS_BOLD, 'size' => 9.8, 'color' => '0.07 0.09 0.15', 'step' => 14.5];
        }

        $trimmedPic = $picName !== null ? trim($picName) : '';
        if ($trimmedPic !== '') {
            foreach ($this->wrapTextByWidth('PIC / Attn: '.$trimmedPic, self::FONT_SANS, 8.6, $maxWidth) as $chunk) {
                $lines[] = ['text' => $chunk, 'font' => self::FONT_SANS, 'size' => 8.6, 'color' => '0.20 0.24 0.30', 'step' => 13.0];
            }
        }

        if ($includeAddress) {
            $addrText = ($address && trim($address) !== '') ? trim($address) : '-';
            foreach ($this->wrapTextByWidth($addrText, self::FONT_SANS, 8.6, $maxWidth) as $chunk) {
                $lines[] = ['text' => $chunk, 'font' => self::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
            }
        }

        foreach ($this->wrapTextByWidth('Email: '.($email ?: '-'), self::FONT_SANS, 8.6, $maxWidth) as $chunk) {
            $lines[] = ['text' => $chunk, 'font' => self::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }

        $lines[] = ['text' => 'Phone / WA: '.($phone ?: '-'), 'font' => self::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        $lines[] = ['text' => 'NPWP: '.($npwp ?: '-'), 'font' => self::FONT_MONO, 'size' => 7.8, 'color' => '0.28 0.32 0.38', 'step' => 13.0];

        return $lines;
    }

    /**
     * Wraps a single prefixed key/value line into uniform styled line specs.
     *
     * @param  list<array{text: string, font: string, size: float, color: string, step: float}>  $lines
     */
    public function appendWrappedInfoLine(
        array &$lines,
        string $text,
        float $maxWidth,
        string $font = self::FONT_SANS,
        float $size = 8.6,
        string $color = '0.28 0.32 0.38',
        float $step = 13.0,
    ): void {
        foreach ($this->wrapTextByWidth($text, $font, $size, $maxWidth) as $chunk) {
            $lines[] = ['text' => $chunk, 'font' => $font, 'size' => $size, 'color' => $color, 'step' => $step];
        }
    }

    /**
     * Renders a pair of equal-height side-by-side bento info cards across the page grid.
     *
     * @param  list<array{text: string, font: string, size: float, color: string, step: float}>  $leftLines
     * @param  list<array{text: string, font: string, size: float, color: string, step: float}>  $rightLines
     * @return array{stream: string, bottom_y: float, col_width: float, left_x: float, right_x: float}
     */
    public function drawTwoColumnInfoCards(
        float $topY,
        string $leftTitle,
        array $leftLines,
        string $rightTitle,
        array $rightLines,
        float $colGap = 13.28,
    ): array {
        $stripWidth = self::RIGHT_X - self::MARGIN_X;
        $colWidth = ($stripWidth - $colGap) / 2.0;
        $leftCardX = self::MARGIN_X;
        $rightCardX = self::MARGIN_X + $colWidth + $colGap;

        $leftContentHeight = array_sum(array_column($leftLines, 'step'));
        $rightContentHeight = array_sum(array_column($rightLines, 'step'));
        $cardHeaderBand = 22.0;
        $cardHeight = $cardHeaderBand + 14.0 + max($leftContentHeight, $rightContentHeight) + 6.0;
        $cardBottomY = $topY - $cardHeight;

        $stream = '';
        foreach ([[$leftCardX, $leftTitle, $leftLines], [$rightCardX, $rightTitle, $rightLines]] as [$cardX, $cardTitle, $cardLines]) {
            $stream .= $this->drawHeaderBentoCardChrome($cardX, $topY, $colWidth, $cardHeight, $cardTitle, $cardHeaderBand);
            $cursorY = $topY - $cardHeaderBand - 15.0;
            foreach ($cardLines as $lineSpec) {
                $stream .= $this->text($cardX + 12.0, $cursorY, $lineSpec['text'], $lineSpec['font'], $lineSpec['size'], $lineSpec['color']);
                $cursorY -= $lineSpec['step'];
            }
        }

        return [
            'stream' => $stream,
            'bottom_y' => $cardBottomY,
            'col_width' => $colWidth,
            'left_x' => $leftCardX,
            'right_x' => $rightCardX,
        ];
    }

    /**
     * Draws a rounded white bento card with the signature indigo-accented header band.
     */
    public function drawHeaderBentoCardChrome(
        float $x,
        float $topY,
        float $width,
        float $height,
        string $title,
        float $headerBandHeight = 22.0,
    ): string {
        $bottomY = $topY - $height;
        $out = $this->fillAndStrokeRoundedRect($x, $bottomY, $width, $height, 5.5, '1.00 1.00 1.00', '0.85 0.87 0.91');
        $out .= $this->fillTopRoundedBand($x, $topY - $headerBandHeight, $width, $headerBandHeight, 5.5, '0.945 0.950 0.968', '0.85 0.87 0.91');
        $out .= $this->fillRect($x + 11.0, $topY - 14.8, 2.8, 8.0, '0.39 0.33 0.78');
        $out .= $this->text($x + 18.5, $topY - 13.8, $title, self::FONT_MONO_BOLD, 7.0, '0.22 0.25 0.34', 0.45);

        return $out;
    }

    /**
     * Renders a multi-page commercial line-items table with dark header bar, zebra rows,
     * wrapped item description + optional SKU badge, right-aligned numeric columns, and pagination.
     *
     * @param  list<array{label: string, align?: 'left'|'right', x: float}>  $columns
     * @param  list<array{title: string, sku?: ?string, cells: list<array{x: float, text: string, font: string, size?: float, color?: string}>}>  $rows
     */
    public function drawLineItemsTable(
        string $documentNumber,
        array $columns,
        array $rows,
        float $descWrapWidth,
        float $minRowBottomY,
        string &$stream,
        float &$y,
        callable $onPageBreak,
        float $titleX = self::MARGIN_X + 34.0,
    ): void {
        $drawTableHeader = function () use (&$stream, &$y, $columns): void {
            $barHeight = 25.0;
            $barBottom = $y - $barHeight;
            $stream .= $this->fillTopRoundedBand(
                self::MARGIN_X,
                $barBottom,
                self::RIGHT_X - self::MARGIN_X,
                $barHeight,
                5.5,
                '0.15 0.14 0.28',
                '0.15 0.14 0.28',
            );
            $headerBaseline = $barBottom + 9.2;
            foreach ($columns as $col) {
                $stream .= ($col['align'] ?? 'right') === 'left'
                    ? $this->text($col['x'], $headerBaseline, $col['label'], self::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4)
                    : $this->textRight($col['x'], $headerBaseline, $col['label'], self::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            }
            $y = $barBottom;
        };

        $drawTableHeader();

        foreach ($rows as $idx => $row) {
            $wrappedTitle = $this->wrapTextByWidth($row['title'], self::FONT_SANS_BOLD, 8.8, $descWrapWidth);
            $rawSku = isset($row['sku']) && is_string($row['sku']) && trim($row['sku']) !== ''
                ? trim($row['sku'])
                : null;
            $skuBadge = $rawSku !== null ? '['.$rawSku.']' : null;
            $totalItemLines = count($wrappedTitle) + ($skuBadge !== null ? 1 : 0);
            $rowHeight = max(29.0, ($totalItemLines * 12.5) + 14.0);

            if ($y - $rowHeight < $minRowBottomY) {
                $onPageBreak();
                $stream .= $this->text(self::MARGIN_X, $y, $documentNumber.' (Continued)', self::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
                $y -= 15.0;
                $drawTableHeader();
            }

            $rowBottomY = $y - $rowHeight;
            if ($idx % 2 === 1) {
                $stream .= $this->fillRect(self::MARGIN_X, $rowBottomY, self::RIGHT_X - self::MARGIN_X, $rowHeight, '0.976 0.980 0.988');
            }

            $firstLineBaseline = $y - 15.0;
            $stream .= $this->text(self::MARGIN_X + 10.0, $firstLineBaseline, str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT), self::FONT_MONO_BOLD, 7.8, '0.42 0.46 0.54');

            $itemCursorY = $firstLineBaseline;
            foreach ($wrappedTitle as $chunk) {
                $stream .= $this->text($titleX, $itemCursorY, $chunk, self::FONT_SANS_BOLD, 8.8, '0.08 0.10 0.16');
                $itemCursorY -= 12.5;
            }
            if ($skuBadge !== null) {
                $stream .= $this->text($titleX, $itemCursorY + 0.5, 'SKU: '.$skuBadge, self::FONT_MONO, 7.2, '0.36 0.32 0.65');
            }

            foreach ($row['cells'] as $cell) {
                $stream .= $this->textRight(
                    $cell['x'],
                    $firstLineBaseline,
                    $cell['text'],
                    $cell['font'],
                    $cell['size'] ?? 7.8,
                    $cell['color'] ?? '0.18 0.21 0.27',
                );
            }

            $stream .= $this->vline(self::MARGIN_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->vline(self::RIGHT_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->hline(self::MARGIN_X, self::RIGHT_X, $rowBottomY, '0.85 0.87 0.91');
            $y = $rowBottomY;
        }
    }

    /**
     * Renders paired Notes (left) and Financial Summary (right) cards with equal height.
     *
     * @param  list<string>  $wrappedNotes
     * @param  list<array{label: string, value: string, color?: string}>  $summaryRows
     * @return array{stream: string, bottom_y: float}
     */
    public function drawNotesAndFinancialCards(
        float $topY,
        float $notesWidth,
        float $summaryX,
        float $summaryWidth,
        string $notesTitle,
        array $wrappedNotes,
        array $summaryRows,
        string $grandLabel,
        string $grandValue,
        float $rowStep = 17.5,
        float $minHeight = 78.0,
    ): array {
        $grandBandHeight = 29.0;
        $minTotalsHeight = $grandBandHeight + 18.0 + (count($summaryRows) * $rowStep) + 6.0;
        $notesContentHeight = 32.0 + (count($wrappedNotes) * 12.8) + 12.0;
        $boxHeight = max($minTotalsHeight, $minHeight, $notesContentHeight);
        $boxBottomY = $topY - $boxHeight;

        $stream = $this->drawHeaderBentoCardChrome(self::MARGIN_X, $topY, $notesWidth, $boxHeight, $notesTitle);
        $notesCursorY = $topY - 36.0;
        foreach ($wrappedNotes as $noteLine) {
            $stream .= $this->text(self::MARGIN_X + 12.0, $notesCursorY, $noteLine, self::FONT_SANS, 8.5, '0.22 0.25 0.32');
            $notesCursorY -= 12.8;
        }

        $stream .= $this->fillAndStrokeRoundedRect($summaryX, $boxBottomY, $summaryWidth, $boxHeight, 5.5, '1.00 1.00 1.00', '0.85 0.87 0.91');
        $stream .= $this->fillBottomRoundedBand($summaryX, $boxBottomY, $summaryWidth, $grandBandHeight, 5.5, '0.935 0.932 0.985', '0.80 0.78 0.92');

        $totalsRightX = $summaryX + $summaryWidth - 12.0;
        $rowY = $topY - 17.5;
        foreach ($summaryRows as $row) {
            $stream .= $this->text($summaryX + 12.0, $rowY, $row['label'], self::FONT_SANS, 9.0, '0.32 0.36 0.43');
            $stream .= $this->textRight($totalsRightX, $rowY, $row['value'], self::FONT_MONO_BOLD, 8.4, $row['color'] ?? '0.12 0.15 0.20');
            $rowY -= $rowStep;
        }

        $grandBaseline = $boxBottomY + 10.5;
        $stream .= $this->text($summaryX + 12.0, $grandBaseline, $grandLabel, self::FONT_SANS_BOLD, 9.8, '0.16 0.13 0.36');
        $stream .= $this->textRight($totalsRightX, $grandBaseline, $grandValue, self::FONT_MONO_BOLD, 10.2, '0.16 0.13 0.36');

        return [
            'stream' => $stream,
            'bottom_y' => $boxBottomY,
        ];
    }

    /**
     * Renders a horizontal row of 2 or 3 framed signature cards (automatically handling
     * page overflow before drawing the row and embedding JPEG signature XObjects).
     *
     * @param  list<array{
     *   title: string,
     *   signer: string,
     *   caption: string,
     *   image?: ?array{width: int, height: int, data: string},
     *   image_key?: ?string,
     *   stamp?: ?array{label: string, sublabel?: ?string, tone?: string}
     * }>  $cards
     * @param  array<string, array{width: int, height: int, data: string}>  $pageImages
     * @return array{stream: string, bottom_y: float}
     */
    public function drawSignatureCardsRow(
        array $cards,
        float $desiredTopY,
        float &$y,
        string $continuationHeader,
        callable $onPageBreak,
        array &$pageImages,
        float $cardHeight = 126.0,
    ): array {
        $stream = '';
        $sigTopY = $desiredTopY;
        if ($sigTopY - $cardHeight < 52.0) {
            $onPageBreak();
            $stream .= $this->text(self::MARGIN_X, $y, $continuationHeader, self::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
            $sigTopY = $y - 16.0;
        }

        $count = max(1, count($cards));
        $gap = $count >= 3 ? 12.0 : 13.28;
        $stripWidth = self::RIGHT_X - self::MARGIN_X;
        $colWidth = ($stripWidth - ($gap * ($count - 1))) / $count;

        foreach ($cards as $idx => $card) {
            $cardX = self::MARGIN_X + ($idx * ($colWidth + $gap));
            $image = $card['image'] ?? null;
            $imageKey = $card['image_key'] ?? null;
            if ($image !== null && $imageKey !== null) {
                $pageImages[$imageKey] = $image;
            }
            $stream .= $this->drawSignatureCard(
                x: $cardX,
                topY: $sigTopY,
                width: $colWidth,
                height: $cardHeight,
                title: $card['title'],
                signerName: $card['signer'],
                caption: $card['caption'],
                image: $image,
                imageKey: $imageKey,
                compact: $count >= 3,
                stamp: $card['stamp'] ?? null,
            );
        }

        return [
            'stream' => $stream,
            'bottom_y' => $sigTopY - $cardHeight,
        ];
    }

    /**
     * @param  array{width: int, height: int, data: string}|null  $image
     * @param  array{label: string, sublabel?: ?string, tone?: string}|null  $stamp
     */
    public function drawSignatureCard(
        float $x,
        float $topY,
        float $width,
        float $height,
        string $title,
        string $signerName,
        string $caption,
        ?array $image,
        ?string $imageKey,
        bool $compact = false,
        ?array $stamp = null,
    ): string {
        $bottomY = $topY - $height;
        $lineY = $bottomY + ($height >= 106.0 ? 34.0 : 33.0);
        $slotTopY = $topY - 22.0;
        $slotHeight = max(24.0, $slotTopY - $lineY);
        $innerWidth = $width - ($compact ? 18.0 : 24.0);
        $titleSize = $compact ? 6.8 : 7.0;
        $signerSize = $compact ? 8.6 : 9.2;
        $captionSize = $compact ? 6.3 : 6.8;
        $imageInset = $compact ? 10.0 : 16.0;
        $ruleInset = $compact ? 12.0 : 20.0;
        $maxImageH = min($slotHeight - 8.0, $compact ? 58.0 : 62.0);
        $imageBoxY = $lineY + (($slotHeight - $maxImageH) / 2.0);

        $out = $this->fillAndStrokeRoundedRect($x, $bottomY, $width, $height, 5.5, '1.00 1.00 1.00', '0.85 0.87 0.91');
        $out .= $this->fillTopRoundedBand($x, $slotTopY, $width, 22.0, 5.5, '0.945 0.950 0.968', '0.85 0.87 0.91');
        $out .= $this->textCenter($x + ($width / 2.0), $topY - 13.8, $title, self::FONT_MONO_BOLD, $titleSize, '0.28 0.32 0.42', $compact ? 0.35 : 0.45);

        if ($image !== null && $imageKey !== null) {
            $out .= $this->drawImageCentered($image, $imageKey, $x + $imageInset, $imageBoxY, $width - ($imageInset * 2.0), $maxImageH, true);
        } elseif ($stamp !== null && trim($stamp['label']) !== '') {
            $out .= $this->drawSignatureStamp(
                centerX: $x + ($width / 2.0),
                centerY: $lineY + (($slotTopY - $lineY) / 2.0),
                maxWidth: $width - ($compact ? 22.0 : 30.0),
                label: $stamp['label'],
                sublabel: $stamp['sublabel'] ?? null,
                tone: $stamp['tone'] ?? 'mint',
                compact: $compact,
            );
        }

        $out .= $this->hline($x + $ruleInset, $x + $width - $ruleInset, $lineY, '0.78 0.81 0.86');

        $fittedName = $this->fitSingleLine($signerName, self::FONT_SANS_BOLD, $signerSize, $innerWidth);
        $fittedCaption = $this->fitSingleLine($caption, self::FONT_MONO, $captionSize, $innerWidth);

        $out .= $this->textCenter($x + ($width / 2.0), $lineY - 13.5, $fittedName, self::FONT_SANS_BOLD, $signerSize, '0.08 0.10 0.16');
        $out .= $this->textCenter($x + ($width / 2.0), $lineY - 24.5, $fittedCaption, self::FONT_MONO, $captionSize, '0.45 0.49 0.56');

        return $out;
    }

    /**
     * Renders a centered double-bordered digital verification stamp inside a signature card slot.
     */
    public function drawSignatureStamp(
        float $centerX,
        float $centerY,
        float $maxWidth,
        string $label,
        ?string $sublabel = null,
        string $tone = 'mint',
        bool $compact = false,
    ): string {
        [$fillRgb, $outerBorderRgb, $innerBorderRgb, $textRgb, $subtextRgb] = match ($tone) {
            'mint' => ['0.93 0.98 0.95', '0.48 0.79 0.60', '0.74 0.90 0.80', '0.07 0.42 0.23', '0.20 0.52 0.34'],
            'sky' => ['0.92 0.96 0.99', '0.52 0.74 0.92', '0.74 0.86 0.96', '0.10 0.34 0.62', '0.24 0.46 0.70'],
            default => ['0.95 0.96 0.98', '0.72 0.76 0.84', '0.84 0.87 0.92', '0.25 0.29 0.36', '0.42 0.46 0.54'],
        };

        $hasSublabel = $sublabel !== null && trim($sublabel) !== '';
        $labelSize = $compact ? 7.2 : 7.8;
        $labelSpacing = $compact ? 0.5 : 0.6;
        $sublabelSize = $compact ? 5.6 : 6.0;
        $sublabelSpacing = 0.35;

        $labelText = strtoupper(trim($label));
        $sublabelText = $hasSublabel ? strtoupper(trim((string) $sublabel)) : '';

        $labelWidth = $this->measureTextWidth($labelText, self::FONT_MONO_BOLD, $labelSize, $labelSpacing);
        $sublabelWidth = $hasSublabel
            ? $this->measureTextWidth($sublabelText, self::FONT_MONO, $sublabelSize, $sublabelSpacing)
            : 0.0;

        $stampWidth = min($maxWidth, max($labelWidth, $sublabelWidth) + 22.0);
        $stampHeight = $hasSublabel ? 28.0 : 20.0;
        $stampX = $centerX - ($stampWidth / 2.0);
        $stampY = $centerY - ($stampHeight / 2.0);

        $out = $this->fillAndStrokeRoundedRect($stampX, $stampY, $stampWidth, $stampHeight, 4.0, $fillRgb, $outerBorderRgb);
        $out .= $this->fillAndStrokeRoundedRect($stampX + 2.5, $stampY + 2.5, $stampWidth - 5.0, $stampHeight - 5.0, 2.2, $fillRgb, $innerBorderRgb);

        if ($hasSublabel) {
            $out .= $this->textCenter($centerX, $stampY + 15.8, $labelText, self::FONT_MONO_BOLD, $labelSize, $textRgb, $labelSpacing);
            $out .= $this->textCenter($centerX, $stampY + 7.2, $sublabelText, self::FONT_MONO, $sublabelSize, $subtextRgb, $sublabelSpacing);
        } else {
            $out .= $this->textCenter($centerX, $centerY - ($labelSize * 0.34), $labelText, self::FONT_MONO_BOLD, $labelSize, $textRgb, $labelSpacing);
        }

        return $out;
    }

    public function fitSingleLine(string $text, string $font, float $size, float $maxWidth): string
    {
        $chunks = $this->wrapTextByWidth($text, $font, $size, $maxWidth);
        if (count($chunks) <= 1) {
            return $chunks[0] ?? '-';
        }

        $first = $chunks[0];
        while (strlen($first) > 3 && $this->measureTextWidth($first.'...', $font, $size) > $maxWidth) {
            $first = substr($first, 0, -1);
        }

        return rtrim($first).'...';
    }

    /**
     * Stamps uniform page footers across all generated pages.
     *
     * @param  list<array{stream: string, images: array<string, array{width: int, height: int, data: string}>}>  $pages
     */
    public function stampPageFooters(array &$pages, string $footerLeft): void
    {
        $totalPages = count($pages);
        foreach ($pages as $pageIdx => &$pageData) {
            $pageData['stream'] .= $this->drawPageFooter($footerLeft, $pageIdx + 1, $totalPages);
        }
        unset($pageData);
    }

    /**
     * @return array<string, ?TrueTypeFont>
     */
    private function loadEmbeddedFonts(): array
    {
        if ($this->embeddedFonts !== null) {
            return $this->embeddedFonts;
        }

        $fontsDir = dirname(__DIR__, 3).'/resources/fonts';

        $this->embeddedFonts = [
            self::FONT_SANS => TrueTypeFont::load($fontsDir.'/Urbanist-Regular.ttf', 'Urbanist-Regular', false, false),
            self::FONT_SANS_BOLD => TrueTypeFont::load($fontsDir.'/Urbanist-Bold.ttf', 'Urbanist-Bold', true, false),
            self::FONT_MONO => TrueTypeFont::load($fontsDir.'/JetBrainsMono-Regular.ttf', 'JetBrainsMono-Regular', false, true),
            self::FONT_MONO_BOLD => TrueTypeFont::load($fontsDir.'/JetBrainsMono-Bold.ttf', 'JetBrainsMono-Bold', true, true),
        ];

        return $this->embeddedFonts;
    }

    /**
     * @param  list<array{stream: string, images: array<string, array{width: int, height: int, data: string}>}>  $pages
     */
    public function compilePdf(
        array $pages,
        float $pageWidth = self::PAGE_WIDTH,
        float $pageHeight = self::PAGE_HEIGHT,
        ?string $userPassword = null,
        ?string $ownerPassword = null,
    ): string {
        $objects = [];
        $pageObjectIds = [];
        $streamBodies = [];

        // 1: Catalog, 2: Pages
        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';

        $nextObjId = 3;
        $fontResourceRefs = [];
        $fallbackType1 = [
            self::FONT_SANS => 'Helvetica',
            self::FONT_SANS_BOLD => 'Helvetica-Bold',
            self::FONT_MONO => 'Courier',
            self::FONT_MONO_BOLD => 'Courier-Bold',
        ];

        foreach ($this->loadEmbeddedFonts() as $fontKey => $ttf) {
            $fontObjId = $nextObjId++;
            $fontResourceRefs[] = sprintf('/%s %d 0 R', $fontKey, $fontObjId);

            if ($ttf !== null) {
                $descriptorObjId = $nextObjId++;
                $fontFileObjId = $nextObjId++;

                $widthsList = [];
                for ($code = 32; $code <= 126; $code++) {
                    $widthsList[] = (string) ($ttf->widths[$code] ?? 556);
                }

                $objects[$fontObjId] = sprintf(
                    '<< /Type /Font /Subtype /TrueType /BaseFont /%s /FirstChar 32 /LastChar 126 /Widths [%s] /FontDescriptor %d 0 R /Encoding /WinAnsiEncoding >>',
                    $ttf->baseFont,
                    implode(' ', $widthsList),
                    $descriptorObjId,
                );

                $objects[$descriptorObjId] = sprintf(
                    '<< /Type /FontDescriptor /FontName /%s /Flags %d /FontBBox [%d %d %d %d] /ItalicAngle 0 /Ascent %d /Descent %d /CapHeight %d /StemV %d /FontFile2 %d 0 R >>',
                    $ttf->baseFont,
                    $ttf->flags,
                    $ttf->bbox[0],
                    $ttf->bbox[1],
                    $ttf->bbox[2],
                    $ttf->bbox[3],
                    $ttf->ascent,
                    $ttf->descent,
                    $ttf->capHeight,
                    $ttf->stemV,
                    $fontFileObjId,
                );

                $streamBodies[$fontFileObjId] = [
                    'header' => sprintf('/Length1 %d /Filter /FlateDecode', $ttf->rawLength),
                    'data' => $ttf->compressedData,
                ];
                $objects[$fontFileObjId] = '';
            } else {
                $objects[$fontObjId] = sprintf(
                    '<< /Type /Font /Subtype /Type1 /BaseFont /%s >>',
                    $fallbackType1[$fontKey] ?? 'Helvetica',
                );
            }
        }

        $fontDict = implode(' ', $fontResourceRefs);

        foreach ($pages as $page) {
            $pageObjId = $nextObjId++;
            $contentObjId = $nextObjId++;
            $pageObjectIds[] = $pageObjId;

            $xObjectRefs = [];
            foreach ($page['images'] as $imageName => $image) {
                $imageObjId = $nextObjId++;
                $xObjectRefs[] = sprintf('/%s %d 0 R', $imageName, $imageObjId);
                $streamBodies[$imageObjId] = [
                    'header' => sprintf('/Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode', $image['width'], $image['height']),
                    'data' => $image['data'],
                ];
                $objects[$imageObjId] = '';
            }

            $xObjectDict = $xObjectRefs !== []
                ? ' /XObject << '.implode(' ', $xObjectRefs).' >>'
                : '';

            $objects[$pageObjId] = sprintf(
                '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2F %.2F] /Resources << /Font << %s >>%s >> /Contents %d 0 R >>',
                $pageWidth,
                $pageHeight,
                $fontDict,
                $xObjectDict,
                $contentObjId,
            );
            $streamBodies[$contentObjId] = [
                'header' => '',
                'data' => $page['stream'],
            ];
            $objects[$contentObjId] = '';
        }

        $kids = implode(' ', array_map(static fn (int $id): string => "{$id} 0 R", $pageObjectIds));
        $objects[2] = '<< /Type /Pages /Kids ['.$kids.'] /Count '.count($pageObjectIds).' >>';

        $encryptObjId = null;
        $encryptionParams = null;
        if ($userPassword !== null && $userPassword !== '') {
            $encryptionParams = PdfEncryptionHelper::deriveParameters($userPassword, $ownerPassword);
            $encryptObjId = $nextObjId++;
            $objects[$encryptObjId] = PdfEncryptionHelper::buildEncryptDictionary(
                $encryptionParams['o_hex'],
                $encryptionParams['u_hex'],
                $encryptionParams['permissions'],
            );
        }

        foreach ($streamBodies as $objId => $spec) {
            $payload = $encryptionParams !== null
                ? PdfEncryptionHelper::cryptObjectData($objId, $encryptionParams['encryption_key'], $spec['data'])
                : $spec['data'];
            $extra = $spec['header'] !== '' ? ' '.$spec['header'] : '';
            $objects[$objId] = sprintf("<< /Length %d%s >>\nstream\n%s\nendstream", strlen($payload), $extra, $payload);
        }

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

        $encryptTrailer = ($encryptObjId !== null && $encryptionParams !== null)
            ? sprintf(' /Encrypt %d 0 R /ID [<%s> <%s>]', $encryptObjId, $encryptionParams['file_id_hex'], $encryptionParams['file_id_hex'])
            : '';

        $pdf .= "trailer\n<< /Size ".($maxId + 1)." /Root 1 0 R{$encryptTrailer} >>\n";
        $pdf .= "startxref\n{$xrefOffset}\n%%EOF\n";

        return $pdf;
    }
}
