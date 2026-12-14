<?php

declare(strict_types=1);

namespace App\Services\Finance\Pdf;

use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;
use Illuminate\Database\Eloquent\Model;

/**
 * Shared A4 PDF layout helpers, brand resolution, and formatting primitives
 * reused across Finance document PDF builders.
 */
final class FinancePdfSupport
{
    public const MIN_ROW_BOTTOM_Y = 72.0;

    public const CONTINUATION_TOP_Y = 788.0;

    private readonly A4PdfHelper $pdf;

    private readonly BrandIdentityResolver $brandResolver;

    public function __construct(
        ?A4PdfHelper $pdf = null,
        ?BrandIdentityResolver $brandResolver = null,
    ) {
        $this->pdf = $pdf ?? new A4PdfHelper;
        $this->brandResolver = $brandResolver ?? new BrandIdentityResolver;
    }

    public function pdf(): A4PdfHelper
    {
        return $this->pdf;
    }

    public function brandResolver(): BrandIdentityResolver
    {
        return $this->brandResolver;
    }

    public function buildFilename(string $prefix, string $identifier): string
    {
        return $this->pdf->sanitizeFilename($prefix.'-'.$identifier, $prefix);
    }

    public function ensureSpace(
        float &$y,
        float $neededHeight,
        callable $flushPage,
        callable $startPage,
        string &$stream,
        string $continuationTitle,
    ): void {
        if ($y - $neededHeight >= self::MIN_ROW_BOTTOM_Y) {
            return;
        }

        $flushPage();
        $startPage();
        $stream .= $this->pdf->text(
            A4PdfHelper::MARGIN_X,
            $y,
            $continuationTitle.' (Continued)',
            A4PdfHelper::FONT_SANS_BOLD,
            9.5,
            '0.30 0.33 0.38',
        );
        $y -= 16.0;
    }

    public function fitMeta(string $value, bool $mono): string
    {
        $font = $mono ? A4PdfHelper::FONT_MONO_BOLD : A4PdfHelper::FONT_SANS_BOLD;

        return $this->pdf->fitSingleLine($value, $font, $mono ? 8.2 : 8.6, 108.0);
    }

    public function formatSignedIdr(float $amount): string
    {
        if (abs($amount) < 0.005) {
            return 'Rp 0';
        }

        $prefix = $amount < 0 ? '-Rp ' : 'Rp ';

        return $prefix.number_format(abs($amount), 0, ',', '.');
    }

    public function formatCurrency(float $amount, string $currency): string
    {
        if (strtoupper($currency) === 'IDR') {
            return $this->formatSignedIdr($amount);
        }

        $prefix = $amount < 0 ? '-' : '';

        return $prefix.strtoupper($currency).' '.number_format(abs($amount), 2, '.', ',');
    }

    public function formatCompactAmount(float $amount, string $currency): string
    {
        if (strtoupper($currency) === 'IDR') {
            return ($amount < 0 ? '-' : '').number_format(abs($amount), 0, ',', '.');
        }

        return ($amount < 0 ? '-' : '').number_format(abs($amount), 2, '.', ',');
    }

    public function related(Model $model, string $relation): mixed
    {
        if (! $model->exists && ! $model->relationLoaded($relation)) {
            return null;
        }

        return $model->{$relation};
    }

    public function resolveStatusTone(string $status): string
    {
        return match (strtoupper($status)) {
            'POSTED', 'PAID', 'RECONCILED', 'AMENDMENT_FILED', 'BALANCED' => 'mint',
            'VERIFIED', 'APPROVED', 'MATCHED' => 'sky',
            'PENDING', 'PENDING_VERIFICATION', 'PENDING_APPROVAL', 'ESCALATED' => 'amber',
            'CANCELLED', 'REVERSED', 'REJECTED', 'UNBALANCED' => 'danger',
            default => 'neutral',
        };
    }
}
