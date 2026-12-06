<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Purchase Order document with embedded
 * Urbanist and JetBrains Mono TrueType fonts.
 */
final class PurchaseOrderPdfGenerator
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
     * Generates raw %PDF-1.4 bytes for the given PurchaseOrder.
     */
    public function generate(Tenant $tenant, PurchaseOrder $po): string
    {
        $relations = ['branch.businessUnit', 'supplier', 'lines.product'];
        if ($po->exists) {
            $relations[] = 'creator.roles:id,code,name,base_built_in_code';
            $relations[] = 'approver.roles:id,code,name,base_built_in_code';
        } else {
            $relations[] = 'creator';
            $relations[] = 'approver';
        }
        $po->loadMissing($relations);

        $brand = $this->brandResolver->resolve($tenant, $po->branch?->businessUnit, $po->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 788.0;

        $startPage = function () use (&$stream, &$pageImages, &$y, $po): void {
            $pageImages = [];
            $y = 788.0;
            $stream = $this->pdf->beginPageStream($this->resolveWatermarkText($po->status));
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
        $header = $this->pdf->drawBrandHeader($brand, 'COMMERCIAL PROCUREMENT', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            'PURCHASE ORDER',
            $po->po_number,
            $po->status,
            $this->resolveStatusTone($po->status),
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        // 2. Quick Metadata Strip
        $deliveryLabel = $po->expected_delivery_date ? $po->expected_delivery_date->format('d M Y') : 'As Scheduled';
        $termsDays = $po->supplier?->payment_terms_days ?? 30;
        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'PO NUMBER', 'value' => $po->po_number, 'mono' => true],
            ['label' => 'ISSUE DATE', 'value' => $this->pdf->formatJakartaTimestamp($po->created_at)],
            ['label' => 'TARGET DELIVERY', 'value' => $deliveryLabel],
            ['label' => 'PAYMENT TERMS', 'value' => 'Net '.$termsDays.' Days'],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        // 3. Side-by-Side Bento Cards: Vendor & Terms/Authorization
        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $supplier = $po->supplier;
        $supplierLines = $this->pdf->buildPartyContactLines(
            name: $supplier?->name,
            code: $supplier?->code,
            address: null,
            email: $supplier?->contact_email,
            phone: $supplier?->phone_number,
            npwp: $supplier?->tax_id_npwp,
            maxWidth: $innerMaxWidth,
            fallbackName: 'Supplier',
            includeAddress: false,
        );

        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($po->creator, 'Staff');
        $approverFallback = ($po->status === 'DRAFT' || $po->status === 'PENDING_APPROVAL') ? 'Pending Approval' : '-';
        $approverLabel = PermissionCatalog::formatUserDisplayWithRole($po->approver, $approverFallback);

        $authLines = [];
        $this->pdf->appendWrappedInfoLine($authLines, 'Ship To: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 14.5);
        $authLines[] = ['text' => 'Payment Terms: Net '.$termsDays.' days', 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        $this->pdf->appendWrappedInfoLine($authLines, 'Prepared By: '.$preparedByDisplay, $innerMaxWidth);
        $this->pdf->appendWrappedInfoLine($authLines, 'Approved By: '.$approverLabel, $innerMaxWidth);

        $cards = $this->pdf->drawTwoColumnInfoCards(
            $y,
            'VENDOR / SUPPLIER',
            $supplierLines,
            'TERMS & AUTHORIZATION',
            $authLines,
            $colGap,
        );
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        // 4. Line Items Table
        $subtotal = 0.0;
        $rows = [];
        foreach ($po->lines as $line) {
            $qty = (float) $line->ordered_qty;
            $unitPrice = (float) $line->unit_price;
            $taxRate = (float) $line->tax_rate;
            $lineTotal = (float) $line->line_total;
            $subtotal += $qty * $unitPrice;

            $rows[] = [
                'title' => trim((string) ($line->product?->name ?? 'Product')),
                'sku' => $line->product?->sku,
                'cells' => [
                    ['x' => 338.0, 'text' => $this->pdf->formatQty($qty).' '.$line->uom_name, 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 422.0, 'text' => $this->pdf->formatIdr($unitPrice), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 464.0, 'text' => number_format($taxRate * 100, 0).'%', 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.35 0.39 0.46'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr($lineTotal), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            $po->po_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'SKU / ITEM DESCRIPTION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'QTY', 'align' => 'right', 'x' => 338.0],
                ['label' => 'UNIT PRICE', 'align' => 'right', 'x' => 422.0],
                ['label' => 'PPN', 'align' => 'right', 'x' => 464.0],
                ['label' => 'LINE TOTAL', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
            ],
            $rows,
            198.0,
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

        $totalAmount = (float) $po->total_amount;
        $taxAmount = max(0.0, round($totalAmount - $subtotal, 2));

        // 5. Notes & Financial Summary
        $noteText = ($po->notes && trim($po->notes) !== '')
            ? trim($po->notes)
            : 'No additional notes. Please attach original invoice and delivery order upon goods receipt.';

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'NOTES & DELIVERY INSTRUCTIONS',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'Subtotal', 'value' => $this->pdf->formatIdr($subtotal), 'color' => '0.12 0.15 0.20'],
                ['label' => 'PPN / Tax', 'value' => $this->pdf->formatIdr($taxAmount), 'color' => '0.12 0.15 0.20'],
            ],
            grandLabel: 'GRAND TOTAL',
            grandValue: $this->pdf->formatIdr($totalAmount),
        );
        $stream .= $midCards['stream'];

        // 6. Framed Signature Cards
        $creatorImage = $this->pdf->encodeImageAsJpeg(
            DigitalSignaturePolicy::resolveCreatorSignature($po->creator_signature, $po->status, $po->creator),
        );
        $approverImage = $this->pdf->encodeImageAsJpeg(
            DigitalSignaturePolicy::resolveApproverSignature($po->approver_signature, $po->status, $po->approver),
        );

        $creatorName = PermissionCatalog::formatUserDisplayWithRole($po->creator, 'Purchasing Staff');
        $creatorMeta = $po->creator_signed_at
            ? 'Digitally Signed | '.$this->pdf->formatJakartaTimestamp($po->creator_signed_at)
            : 'Purchasing Authorization';
        $approverMeta = $po->approved_at
            ? 'Approved | '.$this->pdf->formatJakartaTimestamp($po->approved_at)
            : 'Management Approval';

        $sigRow = $this->pdf->drawSignatureCardsRow(
            cards: [
                [
                    'title' => 'PREPARED BY',
                    'signer' => $creatorName,
                    'caption' => $creatorMeta,
                    'image' => $creatorImage,
                    'image_key' => $creatorImage !== null ? 'ImCreator' : null,
                ],
                [
                    'title' => 'AUTHORIZED & APPROVED BY',
                    'signer' => $approverLabel,
                    'caption' => $approverMeta,
                    'image' => $approverImage,
                    'image_key' => $approverImage !== null ? 'ImApprover' : null,
                ],
            ],
            desiredTopY: $midCards['bottom_y'] - 15.0,
            y: $y,
            continuationHeader: $po->po_number.' (Authorization & Signatures)',
            onPageBreak: static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
            pageImages: $pageImages,
        );
        $stream .= $sigRow['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Official Purchase Order '.$po->po_number);

        return $this->pdf->compilePdf($pages);
    }

    private function resolveStatusTone(string $status): string
    {
        return match ($status) {
            'APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED' => 'mint',
            'PENDING_APPROVAL' => 'amber',
            'CANCELLED' => 'danger',
            default => 'neutral',
        };
    }

    private function resolveWatermarkText(string $status): ?string
    {
        return match ($status) {
            'DRAFT' => 'DRAFT',
            'PENDING_APPROVAL' => 'PENDING APPROVAL',
            'CANCELLED' => 'CANCELLED',
            default => null,
        };
    }
}
