<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Commercial Sales Quotation document with embedded
 * Urbanist and JetBrains Mono TrueType fonts.
 */
final class SalesQuotationPdfGenerator
{
    private readonly A4PdfHelper $pdf;

    private readonly BrandIdentityResolver $brandResolver;

    public function __construct(
        ?A4PdfHelper $pdf = null,
        ?BrandIdentityResolver $brandResolver = null,
    ) {
        $this->pdf = $pdf ?? new A4PdfHelper;
        $this->brandResolver = $brandResolver ?? new BrandIdentityResolver;
    }

    /**
     * Generates raw %PDF-1.4 bytes for the given SalesQuotation.
     */
    public function generate(Tenant $tenant, SalesQuotation $quotation): string
    {
        $relations = ['branch.businessUnit', 'customer', 'lines.product'];
        $relations[] = $quotation->exists ? 'creator.roles:id,code,name,base_built_in_code' : 'creator';
        $quotation->loadMissing($relations);

        $brand = $this->brandResolver->resolve($tenant, $quotation->branch?->businessUnit, $quotation->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($quotation->branch?->timezone, $tenant->default_timezone);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 788.0;

        $startPage = function () use (&$stream, &$pageImages, &$y, $quotation): void {
            $pageImages = [];
            $y = 788.0;
            $stream = $this->pdf->beginPageStream($this->resolveWatermarkText($quotation->status));
        };

        $flushPage = function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $startPage();

        // 1. Executive Header
        $header = $this->pdf->drawBrandHeader($brand, 'COMMERCIAL SALES QUOTATION', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            'SALES QUOTATION',
            $quotation->quotation_number,
            null,
            null,
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        // 2. Quick Metadata Strip
        $validUntilLabel = $quotation->valid_until ? $quotation->valid_until->format('d M Y') : '-';
        $termsDays = $quotation->customer?->payment_terms_days ?? 30;
        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'QUOTATION NO', 'value' => $quotation->quotation_number, 'mono' => true],
            ['label' => 'ISSUE DATE', 'value' => $this->pdf->formatWorkspaceTimestamp($quotation->created_at, $timezone)],
            ['label' => 'VALID UNTIL', 'value' => $validUntilLabel],
            ['label' => 'PAYMENT TERMS', 'value' => 'Net '.$termsDays.' Days'],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        // 3. Side-by-Side Bento Cards: Customer & Quotation Validity
        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $customer = $quotation->customer;
        $customerLines = $this->pdf->buildPartyContactLines(
            name: $customer?->name,
            code: null,
            address: $customer?->address,
            email: $customer?->contact_email,
            phone: $customer?->phone_number,
            npwp: $customer?->tax_id_npwp,
            maxWidth: $innerMaxWidth,
            picName: $customer?->pic_name,
        );

        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($quotation->creator, 'Sales Staff');
        $sentLabel = $this->pdf->formatWorkspaceTimestamp($quotation->sent_at, $timezone, fallback: 'Not sent yet');

        $quoteInfoLines = [];
        $this->pdf->appendWrappedInfoLine($quoteInfoLines, 'Issued From: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 14.5);
        $this->pdf->appendWrappedInfoLine($quoteInfoLines, 'Prepared By: '.$preparedByDisplay, $innerMaxWidth);
        $quoteInfoLines[] = ['text' => 'Sent At: '.$sentLabel, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        $quoteInfoLines[] = ['text' => 'Valid Until: '.$validUntilLabel, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];

        $cards = $this->pdf->drawTwoColumnInfoCards(
            $y,
            'QUOTED TO / CUSTOMER',
            $customerLines,
            'QUOTATION & VALIDITY',
            $quoteInfoLines,
            $colGap,
        );
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        // 4. Line Items Table
        $tableData = SalesDocumentPdfSupport::buildCommercialLineRows($this->pdf, $quotation->lines, static fn ($l): float => (float) $l->qty);
        $this->pdf->drawLineItemsTable(
            $quotation->quotation_number,
            SalesDocumentPdfSupport::commercialLineColumns(),
            $tableData['rows'],
            172.0,
            135.0,
            $stream,
            $y,
            static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
        );

        if ($y < 175.0) {
            $flushPage();
            $startPage();
        }
        $y -= 15.0;

        // 5. Notes & Financial Summary
        $noteText = ($quotation->notes && trim($quotation->notes) !== '')
            ? trim($quotation->notes)
            : 'Prices and availability are valid until '.$validUntilLabel.'. Please confirm approval to proceed with Sales Order processing.';
        $totalAmount = (float) $quotation->total_amount;

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'NOTES & QUOTATION TERMS',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: SalesDocumentPdfSupport::buildFinancialSummaryRows($this->pdf, $tableData['gross_subtotal'], $tableData['line_discount_total'], $totalAmount),
            grandLabel: 'QUOTED TOTAL',
            grandValue: $this->pdf->formatIdr($totalAmount),
        );
        $stream .= $midCards['stream'];

        // 6. Framed Signature Cards (Prepared By & Customer Acceptance)
        $creatorImage = $this->pdf->encodeSignatureAsJpeg(
            DigitalSignaturePolicy::resolveCreatorSignature($quotation->creator_signature, $quotation->status, $quotation->creator),
        );
        $creatorMeta = $quotation->creator_signed_at
            ? 'Digitally Signed | '.$this->pdf->formatWorkspaceTimestamp($quotation->creator_signed_at, $timezone)
            : 'Sales Quotation Representative';

        $sigRow = $this->pdf->drawSignatureCardsRow(
            cards: [
                [
                    'title' => 'PREPARED BY',
                    'signer' => $preparedByDisplay,
                    'caption' => $creatorMeta,
                    'image' => $creatorImage,
                    'image_key' => $creatorImage !== null ? 'ImCreator' : null,
                ],
                SalesDocumentPdfSupport::resolveCustomerAcceptanceCard($customer),
            ],
            desiredTopY: $midCards['bottom_y'] - 15.0,
            y: $y,
            continuationHeader: $quotation->quotation_number.' (Authorization & Confirmation)',
            onPageBreak: static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
            pageImages: $pageImages,
        );
        $stream .= $sigRow['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Official Sales Quotation '.$quotation->quotation_number);

        return $this->pdf->compilePdf($pages);
    }

    private function resolveWatermarkText(string $status): ?string
    {
        return match ($status) {
            'DRAFT' => 'DRAFT',
            'REJECTED' => 'REJECTED',
            'EXPIRED' => 'EXPIRED',
            'CANCELLED' => 'CANCELLED',
            default => null,
        };
    }
}
