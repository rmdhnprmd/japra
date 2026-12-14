<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\CreditNote;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Credit Note document with embedded
 * Urbanist and JetBrains Mono TrueType fonts.
 */
final class CreditNotePdfGenerator
{
    private readonly A4PdfHelper $pdf;

    private readonly BrandIdentityResolver $brandResolver;

    private readonly CreditNotePdfLayoutHelper $layout;

    public function __construct(
        ?A4PdfHelper $pdf = null,
        ?BrandIdentityResolver $brandResolver = null,
        ?CreditNotePdfLayoutHelper $layout = null,
    ) {
        $this->pdf = $pdf ?? new A4PdfHelper;
        $this->brandResolver = $brandResolver ?? new BrandIdentityResolver;
        $this->layout = $layout ?? new CreditNotePdfLayoutHelper;
    }

    /**
     * Generates raw %PDF-1.4 bytes for the given CreditNote.
     */
    public function generate(Tenant $tenant, CreditNote $cn): string
    {
        $relations = ['branch.businessUnit', 'salesInvoice.customer', 'lines.product'];
        if ($cn->exists) {
            $relations[] = 'creator.roles:id,code,name,base_built_in_code';
            $relations[] = 'approver.roles:id,code,name,base_built_in_code';
        } else {
            $relations[] = 'creator';
            $relations[] = 'approver';
        }
        $cn->loadMissing($relations);

        $brand = $this->brandResolver->resolve($tenant, $cn->branch?->businessUnit, $cn->branch);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($cn->branch?->timezone, $tenant->default_timezone);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 788.0;

        $startPage = function () use (&$stream, &$pageImages, &$y, $cn): void {
            $pageImages = [];
            $y = 788.0;
            $stream = $this->pdf->beginPageStream($this->resolveWatermarkText($cn->status));
        };

        $flushPage = function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = [
                    'stream' => $stream,
                    'images' => $pageImages,
                ];
                $stream = '';
                $pageImages = [];
            }
        };

        $onPageBreak = static function () use ($flushPage, $startPage): void {
            $flushPage();
            $startPage();
        };

        $startPage();
        $stream .= $this->layout->renderHeaderAndCards($this->pdf, $cn, $brand, $timezone, $y, $pageImages);
        $subtotal = $this->layout->renderLineItems($this->pdf, $cn, $stream, $y, $onPageBreak);
        $this->layout->renderNotesAndTotals($this->pdf, $cn, $subtotal, $stream, $y, $onPageBreak);
        $flushPage();

        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Credit Note '.$cn->cn_number);

        return $this->pdf->compilePdf($pages);
    }

    private function resolveWatermarkText(string $status): ?string
    {
        return match ($status) {
            'DRAFT' => 'DRAFT',
            'PENDING_APPROVAL' => 'PENDING',
            'REJECTED' => 'REJECTED',
            'CANCELLED' => 'CANCELLED',
            default => null,
        };
    }
}
