<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Commercial Sales Order document with embedded
 * Urbanist and JetBrains Mono TrueType fonts, creator/approver digital signatures,
 * and customer acceptance signature block.
 */
final class SalesOrderPdfGenerator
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
     * Generates raw %PDF-1.4 bytes for the given SalesOrder.
     */
    public function generate(Tenant $tenant, SalesOrder $order): string
    {
        $relations = [
            'branch.businessUnit',
            'customer',
            'salesQuotation:id,quotation_number',
            'lines.product',
        ];
        if ($order->exists) {
            $relations[] = 'creator.roles:id,code,name,base_built_in_code';
            $relations[] = 'approver.roles:id,code,name,base_built_in_code';
        } else {
            $relations[] = 'creator';
            $relations[] = 'approver';
        }
        $order->loadMissing($relations);

        $brand = $this->brandResolver->resolve($tenant, $order->branch?->businessUnit, $order->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($order->branch?->timezone, $tenant->default_timezone);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 788.0;

        $startPage = function () use (&$stream, &$pageImages, &$y, $order): void {
            $pageImages = [];
            $y = 788.0;
            $stream = $this->pdf->beginPageStream($this->resolveWatermarkText($order->status));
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
        $header = $this->pdf->drawBrandHeader($brand, 'COMMERCIAL SALES ORDER', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            'SALES ORDER',
            $order->so_number,
            null,
            null,
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        // 2. Quick Metadata Strip
        $termsDays = $order->customer?->payment_terms_days ?? 30;
        $paymentTermsLabel = $order->payment_terms_type === 'CREDIT' ? 'Credit (Net '.$termsDays.'d)' : 'Cash';
        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'ORDER NO', 'value' => $order->so_number, 'mono' => true],
            ['label' => 'ORDER DATE', 'value' => $this->pdf->formatWorkspaceTimestamp($order->created_at, $timezone)],
            ['label' => 'PAYMENT TERMS', 'value' => $paymentTermsLabel],
            ['label' => 'SOURCE QUOTE', 'value' => $order->salesQuotation?->quotation_number ?: 'Direct Order', 'mono' => $order->salesQuotation !== null],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        // 3. Side-by-Side Bento Cards: Customer & Fulfillment/Authorization
        $colGap = 13.28;
        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $colWidth = ($stripWidth - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $customer = $order->customer;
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

        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($order->creator, 'Sales Staff');
        $isAutoConfirmed = ! in_array($order->status, ['DRAFT', 'PENDING_APPROVAL', 'CANCELLED'], true)
            && $order->approver === null
            && $order->approved_by === null;
        $approverFallback = in_array($order->status, ['DRAFT', 'PENDING_APPROVAL'], true) ? 'Pending Approval' : '-';
        $approverLabel = $isAutoConfirmed
            ? ($order->payment_terms_type === 'CASH' ? 'Auto-Confirmed (Cash Policy)' : 'Auto-Confirmed')
            : PermissionCatalog::formatUserDisplayWithRole($order->approver, $approverFallback);

        $orderInfoLines = [];
        $this->pdf->appendWrappedInfoLine($orderInfoLines, 'Fulfilled From: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 14.5);
        $termsSummary = ($order->payment_terms_type === 'CREDIT' ? 'Credit (Net '.$termsDays.' days)' : 'Cash (Immediate)')
            .($order->has_special_discount ? ' · Special Discount' : '');
        $orderInfoLines[] = ['text' => 'Payment Terms: '.$termsSummary, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        $this->pdf->appendWrappedInfoLine($orderInfoLines, 'Prepared By: '.$preparedByDisplay, $innerMaxWidth);
        $authorizationPrefix = $isAutoConfirmed ? 'Authorization: ' : 'Approved By: ';
        $this->pdf->appendWrappedInfoLine($orderInfoLines, $authorizationPrefix.$approverLabel, $innerMaxWidth);

        $cards = $this->pdf->drawTwoColumnInfoCards(
            $y,
            'ORDERED BY / CUSTOMER',
            $customerLines,
            'FULFILLMENT & AUTHORIZATION',
            $orderInfoLines,
            $colGap,
        );
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        // 4. Line Items Table
        $tableData = SalesDocumentPdfSupport::buildCommercialLineRows($this->pdf, $order->lines, static fn ($l): float => (float) $l->ordered_qty);
        $this->pdf->drawLineItemsTable(
            $order->so_number,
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
        $noteText = ($order->notes && trim($order->notes) !== '')
            ? trim($order->notes)
            : 'Goods will be dispatched according to confirmed stock allocation and agreed payment terms.';
        $effectiveDiscount = max($tableData['line_discount_total'], (float) $order->discount_amount);
        $totalAmount = (float) $order->total_amount;

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'NOTES & ORDER TERMS',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: SalesDocumentPdfSupport::buildFinancialSummaryRows($this->pdf, $tableData['gross_subtotal'], $effectiveDiscount, $totalAmount),
            grandLabel: 'ORDER TOTAL',
            grandValue: $this->pdf->formatIdr($totalAmount),
        );
        $stream .= $midCards['stream'];

        // 6. Framed 3-Column Signature Cards
        $creatorImage = $this->pdf->encodeSignatureAsJpeg(
            DigitalSignaturePolicy::resolveCreatorSignature($order->creator_signature, $order->status, $order->creator),
        );
        $approverImage = $isAutoConfirmed
            ? null
            : $this->pdf->encodeSignatureAsJpeg(
                DigitalSignaturePolicy::resolveApproverSignature($order->approver_signature, $order->status, $order->approver),
            );

        $creatorMeta = $order->creator_signed_at
            ? 'Signed | '.$this->pdf->formatWorkspaceTimestamp($order->creator_signed_at, $timezone, '')
            : 'Sales Representative';
        $approverTimestamp = $order->approved_at ?? $order->confirmed_at;
        if ($isAutoConfirmed) {
            $approverCardTitle = 'CONFIRMATION';
            $approverCardSigner = 'Auto-Confirmed';
            $policyLabel = $order->payment_terms_type === 'CASH' ? 'Cash Policy' : 'System Policy';
            $approverMeta = $approverTimestamp
                ? $policyLabel.' | '.$this->pdf->formatWorkspaceTimestamp($approverTimestamp, $timezone, '')
                : $policyLabel;
        } else {
            $approverCardTitle = 'APPROVED BY';
            $approverCardSigner = $approverLabel;
            $approverMeta = $approverTimestamp
                ? 'Approved | '.$this->pdf->formatWorkspaceTimestamp($approverTimestamp, $timezone, '')
                : 'Management Approval';
        }

        $sigRow = $this->pdf->drawSignatureCardsRow(
            cards: [
                [
                    'title' => 'PREPARED BY',
                    'signer' => $preparedByDisplay,
                    'caption' => $creatorMeta,
                    'image' => $creatorImage,
                    'image_key' => $creatorImage !== null ? 'ImCreator' : null,
                ],
                [
                    'title' => $approverCardTitle,
                    'signer' => $approverCardSigner,
                    'caption' => $approverMeta,
                    'image' => $approverImage,
                    'image_key' => $approverImage !== null ? 'ImApprover' : null,
                    'stamp' => $isAutoConfirmed ? [
                        'label' => 'AUTO-CONFIRMED',
                        'sublabel' => 'SYSTEM VERIFIED',
                        'tone' => 'mint',
                    ] : null,
                ],
                SalesDocumentPdfSupport::resolveCustomerAcceptanceCard($customer),
            ],
            desiredTopY: $midCards['bottom_y'] - 15.0,
            y: $y,
            continuationHeader: $order->so_number.' (Authorization & Confirmation)',
            onPageBreak: static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
            pageImages: $pageImages,
        );
        $stream .= $sigRow['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Official Sales Order '.$order->so_number);

        return $this->pdf->compilePdf($pages);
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
