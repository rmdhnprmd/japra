<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\DeliveryOrder;
use App\Models\DeliveryOrderLine;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates blind Delivery Order PDFs (no prices or monetary values)
 * in either standard A4 (210 x 297 mm) or Continuous Form Dot Matrix (9.5" x 5.5").
 */
final class DeliveryOrderPdfGenerator
{
    public const FORMAT_A4 = 'a4';

    public const FORMAT_DOT_MATRIX = 'dot_matrix';

    private const DOT_MATRIX_WIDTH = 684.0;

    private const DOT_MATRIX_HEIGHT = 396.0;

    private const DM_MARGIN_X = 22.0;

    private const DM_RIGHT_X = 662.0;

    private const DM_TOP_Y = 376.0;

    private readonly A4PdfHelper $pdf;

    private readonly BrandIdentityResolver $brandResolver;

    public function __construct(
        ?A4PdfHelper $pdf = null,
        ?BrandIdentityResolver $brandResolver = null,
    ) {
        $this->pdf = $pdf ?? new A4PdfHelper;
        $this->brandResolver = $brandResolver ?? new BrandIdentityResolver;
    }

    public static function normalizeFormat(?string $format): string
    {
        $normalized = strtolower(trim((string) $format));

        return in_array($normalized, [self::FORMAT_DOT_MATRIX, 'dot-matrix'], true)
            ? self::FORMAT_DOT_MATRIX
            : self::FORMAT_A4;
    }

    /**
     * Generates raw %PDF-1.4 bytes for the given DeliveryOrder in the requested paper format.
     */
    public function generate(Tenant $tenant, DeliveryOrder $order, string $format = self::FORMAT_A4): string
    {
        $relations = [
            'branch.businessUnit',
            'salesOrder.customer',
            'lines.product',
        ];
        if ($order->exists) {
            $relations[] = 'dispatcher.roles:id,code,name,base_built_in_code';
        } else {
            $relations[] = 'dispatcher';
        }
        $order->loadMissing($relations);

        $brand = $this->brandResolver->resolve($tenant, $order->branch?->businessUnit, $order->branch);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($order->branch?->timezone, $tenant->default_timezone);

        return self::normalizeFormat($format) === self::FORMAT_DOT_MATRIX
            ? $this->generateDotMatrix($order, $brand, $timezone)
            : $this->generateA4($order, $brand, $timezone);
    }

    /**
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
     */
    private function generateA4(DeliveryOrder $order, array $brand, string $timezone): string
    {
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $watermark = $this->resolveWatermarkText($order->status);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 788.0;

        $startPage = function () use (&$stream, &$pageImages, &$y, $watermark): void {
            $pageImages = [];
            $y = 788.0;
            $stream = $this->pdf->beginPageStream($watermark);
        };

        $flushPage = function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $startPage();

        // 1. Header
        $header = $this->pdf->drawBrandHeader($brand, 'DELIVERY ORDER', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            'DELIVERY ORDER',
            $order->do_number,
            null,
            null,
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        // 2. Quick Metadata Strip
        $dispatchTs = $order->dispatched_at ?? $order->created_at;
        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'DO NUMBER', 'value' => $order->do_number, 'mono' => true],
            ['label' => 'SALES ORDER', 'value' => $order->salesOrder?->so_number ?: '-', 'mono' => true],
            ['label' => 'DISPATCH DATE', 'value' => $this->pdf->formatWorkspaceTimestamp($dispatchTs, $timezone)],
            ['label' => 'STATUS', 'value' => $this->pdf->formatStatusLabel($order->status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        // 3. Side-by-Side Bento Cards: Ship To & Ship From / Logistics
        $colGap = 13.28;
        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $colWidth = ($stripWidth - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $customer = $order->salesOrder?->customer;
        $shipToLines = $this->buildShipToLines(
            name: $customer?->name,
            code: $customer?->code,
            picName: $customer?->pic_name,
            address: $customer?->address,
            phone: $customer?->phone_number,
            email: $customer?->contact_email,
            maxWidth: $innerMaxWidth,
        );

        $courierDisplay = ($order->courier_name !== null && trim($order->courier_name) !== '')
            ? trim($order->courier_name)
            : 'Not assigned';
        $trackingDisplay = ($order->tracking_number !== null && trim($order->tracking_number) !== '')
            ? trim($order->tracking_number)
            : 'Pending waybill';
        $dispatcherDisplay = PermissionCatalog::formatUserDisplayWithRole($order->dispatcher, 'Warehouse Staff');

        $logisticsLines = [];
        $this->pdf->appendWrappedInfoLine($logisticsLines, 'Origin Branch: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 14.5);
        $this->pdf->appendWrappedInfoLine($logisticsLines, 'Courier / Fleet: '.$courierDisplay, $innerMaxWidth);
        $this->pdf->appendWrappedInfoLine($logisticsLines, 'Tracking / Waybill: '.$trackingDisplay, $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.0);
        $this->pdf->appendWrappedInfoLine($logisticsLines, 'Dispatched By: '.$dispatcherDisplay, $innerMaxWidth);

        $cards = $this->pdf->drawTwoColumnInfoCards(
            $y,
            'SHIP TO / CUSTOMER',
            $shipToLines,
            'SHIP FROM & LOGISTICS',
            $logisticsLines,
            $colGap,
        );
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        // 4. Blind Line Items Table (No Prices / COGS)
        $columns = [
            ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'SKU / ITEM DESCRIPTION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
            ['label' => 'REQ QTY', 'align' => 'right', 'x' => 375.0],
            ['label' => 'DISPATCHED', 'align' => 'right', 'x' => 445.0],
            ['label' => 'BACKORDER', 'align' => 'right', 'x' => 505.0],
            ['label' => 'UOM', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $rows = [];
        foreach ($order->lines as $line) {
            /** @var DeliveryOrderLine $line */
            $requestedQty = (float) $line->requested_qty;
            $dispatchedQty = (float) $line->dispatched_qty;
            $backorderQty = (float) $line->backorder_qty;
            $uomName = trim((string) ($line->uom_name ?: $line->product?->base_uom ?: 'PCS'));

            $rows[] = [
                'title' => trim((string) ($line->product?->name ?? 'Product')),
                'sku' => $line->product?->sku,
                'cells' => [
                    ['x' => 375.0, 'text' => $this->pdf->formatQty($requestedQty), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.35 0.39 0.46'],
                    ['x' => 445.0, 'text' => $this->pdf->formatQty($dispatchedQty), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => '0.07 0.09 0.15'],
                    [
                        'x' => 505.0,
                        'text' => $backorderQty > 0 ? $this->pdf->formatQty($backorderQty) : '-',
                        'font' => $backorderQty > 0 ? A4PdfHelper::FONT_MONO_BOLD : A4PdfHelper::FONT_MONO,
                        'size' => 8.0,
                        'color' => $backorderQty > 0 ? '0.60 0.12 0.12' : '0.45 0.49 0.56',
                    ],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $uomName, 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.28 0.32 0.38'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            $order->do_number,
            $columns,
            $rows,
            240.0,
            135.0,
            $stream,
            $y,
            static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
        );

        $y -= 14.0;

        // 5. Optional Dispatch Notes Card
        $trimmedNotes = $order->notes !== null ? trim($order->notes) : '';
        if ($trimmedNotes !== '') {
            $wrappedNotes = $this->pdf->wrapMultilineTextByWidth(
                $trimmedNotes,
                A4PdfHelper::FONT_SANS,
                8.5,
                $stripWidth - 24.0,
            );
            $notesHeight = 32.0 + (count($wrappedNotes) * 12.8) + 10.0;
            if ($y - $notesHeight < 148.0) {
                $flushPage();
                $startPage();
            }
            $stream .= $this->pdf->drawHeaderBentoCardChrome(
                A4PdfHelper::MARGIN_X,
                $y,
                $stripWidth,
                $notesHeight,
                'DISPATCH & HANDOVER NOTES',
            );
            $noteCursorY = $y - 36.0;
            foreach ($wrappedNotes as $noteLine) {
                $stream .= $this->pdf->text(
                    A4PdfHelper::MARGIN_X + 12.0,
                    $noteCursorY,
                    $noteLine,
                    A4PdfHelper::FONT_SANS,
                    8.5,
                    '0.22 0.25 0.32',
                );
                $noteCursorY -= 12.8;
            }
            $y -= $notesHeight + 14.0;
        }

        // 6. Three-Party Physical Handover Signatures
        $dispatcherImage = $this->pdf->encodeSignatureAsJpeg($order->dispatcher?->signature_data_url);
        $dispatcherName = $order->dispatcher?->full_name !== null && trim($order->dispatcher->full_name) !== ''
            ? trim($order->dispatcher->full_name)
            : 'Warehouse Staff';
        $customerPic = $customer?->pic_name !== null && trim($customer->pic_name) !== ''
            ? trim($customer->pic_name)
            : ($customer?->name !== null && trim($customer->name) !== '' ? trim($customer->name) : '____________________');

        $sigRow = $this->pdf->drawSignatureCardsRow(
            cards: [
                [
                    'title' => 'DISPATCHED BY / WAREHOUSE',
                    'signer' => $dispatcherName,
                    'caption' => $branchLabel.' | '.$this->pdf->formatWorkspaceTimestamp($dispatchTs, $timezone, ''),
                    'image' => $dispatcherImage,
                    'image_key' => $dispatcherImage !== null ? 'ImDispatcher' : null,
                ],
                [
                    'title' => 'COURIER / DRIVER',
                    'signer' => $order->courier_name !== null && trim($order->courier_name) !== ''
                        ? trim($order->courier_name)
                        : '____________________',
                    'caption' => 'Signature, Name & Vehicle Plate',
                ],
                [
                    'title' => 'RECEIVED BY / CUSTOMER',
                    'signer' => $customerPic,
                    'caption' => 'Signature, Date & Company Stamp',
                ],
            ],
            desiredTopY: $y,
            y: $y,
            continuationHeader: $order->do_number.' (Handover Signatures)',
            onPageBreak: static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
            pageImages: $pageImages,
        );
        $stream .= $sigRow['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Delivery Order '.$order->do_number);

        return $this->pdf->compilePdf($pages);
    }

    /**
     * Generates a compact 9.5" x 5.5" (241mm x 140mm) monochrome Continuous Form
     * Delivery Order engineered for Dot Matrix printers (Epson LX-310 / LQ-310, 3-4 ply NCR).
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
     */
    private function generateDotMatrix(DeliveryOrder $order, array $brand, string $timezone): string
    {
        $black = '0 0 0';
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $dispatchTs = $order->dispatched_at ?? $order->created_at;
        $timestampText = $this->pdf->formatWorkspaceTimestamp($dispatchTs, $timezone);
        $customer = $order->salesOrder?->customer;
        $statusBadge = in_array($order->status, ['CANCELLED', 'HOLD_OOS_CONFLICT', 'PARTIAL', 'PARTIAL_ON_HOLD'], true)
            ? ' ['.$this->pdf->formatStatusLabel($order->status).']'
            : '';

        $pages = [];
        $stream = '';
        $y = self::DM_TOP_Y;

        $drawPageHeader = function (bool $isContinuation) use (
            &$stream,
            &$y,
            $brand,
            $branchLabel,
            $order,
            $timestampText,
            $statusBadge,
            $customer,
            $black,
        ): void {
            $y = self::DM_TOP_Y;

            // Left: Company & Origin Branch (no filled shapes or logo bitmaps)
            $leftTitle = $this->pdf->fitSingleLine($brand['brand_name'], A4PdfHelper::FONT_SANS_BOLD, 11.0, 320.0);
            $stream .= $this->pdf->text(self::DM_MARGIN_X, $y, $leftTitle, A4PdfHelper::FONT_SANS_BOLD, 11.0, $black);

            // Right: Document Title & DO Number
            $stream .= $this->pdf->textRight(
                self::DM_RIGHT_X,
                $y,
                'DELIVERY ORDER'.$statusBadge,
                A4PdfHelper::FONT_MONO_BOLD,
                9.8,
                $black,
            );

            $y -= 13.0;
            $stream .= $this->pdf->text(
                self::DM_MARGIN_X,
                $y,
                $this->pdf->fitSingleLine($branchLabel, A4PdfHelper::FONT_SANS, 8.2, 320.0),
                A4PdfHelper::FONT_SANS,
                8.2,
                $black,
            );
            $stream .= $this->pdf->textRight(
                self::DM_RIGHT_X,
                $y,
                'DO: '.$order->do_number.'  |  SO: '.($order->salesOrder?->so_number ?: '-'),
                A4PdfHelper::FONT_MONO_BOLD,
                8.6,
                $black,
            );

            $y -= 11.0;
            $contactParts = array_filter([
                $brand['branch_address'] ? trim((string) $brand['branch_address']) : null,
                $brand['branch_phone'] ? 'Tel: '.trim((string) $brand['branch_phone']) : null,
            ]);
            if ($contactParts !== []) {
                $stream .= $this->pdf->text(
                    self::DM_MARGIN_X,
                    $y,
                    $this->pdf->fitSingleLine(implode(' | ', $contactParts), A4PdfHelper::FONT_SANS, 7.6, 335.0),
                    A4PdfHelper::FONT_SANS,
                    7.6,
                    $black,
                );
            }
            $stream .= $this->pdf->textRight(
                self::DM_RIGHT_X,
                $y,
                'DATE: '.$timestampText,
                A4PdfHelper::FONT_MONO,
                7.6,
                $black,
            );

            $y -= 6.5;
            $stream .= $this->pdf->hline(self::DM_MARGIN_X, self::DM_RIGHT_X, $y, $black);

            if (! $isContinuation) {
                $y -= 12.5;
                $leftStartY = $y;
                $rightX = self::DM_MARGIN_X + 345.0;

                // Left block: Ship To / Customer
                $custName = $this->pdf->fitSingleLine(
                    'SHIP TO  : '.($customer?->name ?: 'Customer'),
                    A4PdfHelper::FONT_SANS_BOLD,
                    8.6,
                    328.0,
                );
                $stream .= $this->pdf->text(self::DM_MARGIN_X, $leftStartY, $custName, A4PdfHelper::FONT_SANS_BOLD, 8.6, $black);
                $leftCursorY = $leftStartY - 11.0;

                $picPhoneParts = array_filter([
                    $customer?->pic_name ? 'PIC: '.trim((string) $customer->pic_name) : null,
                    $customer?->phone_number ? 'Tel: '.trim((string) $customer->phone_number) : null,
                ]);
                if ($picPhoneParts !== []) {
                    $stream .= $this->pdf->text(
                        self::DM_MARGIN_X,
                        $leftCursorY,
                        $this->pdf->fitSingleLine(implode('  |  ', $picPhoneParts), A4PdfHelper::FONT_SANS, 7.6, 328.0),
                        A4PdfHelper::FONT_SANS,
                        7.6,
                        $black,
                    );
                    $leftCursorY -= 10.5;
                }

                $address = $customer?->address ? trim((string) $customer->address) : '-';
                $addrLines = array_slice($this->pdf->wrapTextByWidth($address, A4PdfHelper::FONT_SANS, 7.6, 328.0), 0, 2);
                foreach ($addrLines as $addrLine) {
                    $stream .= $this->pdf->text(self::DM_MARGIN_X, $leftCursorY, $addrLine, A4PdfHelper::FONT_SANS, 7.6, $black);
                    $leftCursorY -= 10.5;
                }

                // Right block: Courier / Waybill / Dispatcher
                $courierText = ($order->courier_name !== null && trim($order->courier_name) !== '')
                    ? trim($order->courier_name)
                    : '-';
                $waybillText = ($order->tracking_number !== null && trim($order->tracking_number) !== '')
                    ? trim($order->tracking_number)
                    : 'Pending waybill';
                $dispatcherText = ($order->dispatcher?->full_name !== null && trim($order->dispatcher->full_name) !== '')
                    ? trim($order->dispatcher->full_name)
                    : 'Warehouse Staff';

                $rightCursorY = $leftStartY;
                foreach ([
                    'COURIER  : '.$courierText,
                    'WAYBILL  : '.$waybillText,
                    'DISPATCH : '.$dispatcherText,
                ] as $metaLine) {
                    $stream .= $this->pdf->text(
                        $rightX,
                        $rightCursorY,
                        $this->pdf->fitSingleLine($metaLine, A4PdfHelper::FONT_MONO, 7.8, self::DM_RIGHT_X - $rightX),
                        A4PdfHelper::FONT_MONO,
                        7.8,
                        $black,
                    );
                    $rightCursorY -= 11.0;
                }

                $y = min($leftCursorY, $rightCursorY) + 2.0;
                $stream .= $this->pdf->hline(self::DM_MARGIN_X, self::DM_RIGHT_X, $y, $black);
            } else {
                $y -= 11.5;
                $stream .= $this->pdf->text(
                    self::DM_MARGIN_X,
                    $y,
                    $order->do_number.' (CONTINUED)',
                    A4PdfHelper::FONT_MONO_BOLD,
                    8.0,
                    $black,
                );
                $y -= 5.0;
                $stream .= $this->pdf->hline(self::DM_MARGIN_X, self::DM_RIGHT_X, $y, $black);
            }

            // Table Header
            $y -= 12.0;
            $stream .= $this->pdf->text(self::DM_MARGIN_X, $y, 'NO', A4PdfHelper::FONT_MONO_BOLD, 7.6, $black);
            $stream .= $this->pdf->text(self::DM_MARGIN_X + 24.0, $y, 'SKU', A4PdfHelper::FONT_MONO_BOLD, 7.6, $black);
            $stream .= $this->pdf->text(self::DM_MARGIN_X + 114.0, $y, 'ITEM DESCRIPTION', A4PdfHelper::FONT_MONO_BOLD, 7.6, $black);
            $stream .= $this->pdf->textRight(496.0, $y, 'REQ', A4PdfHelper::FONT_MONO_BOLD, 7.6, $black);
            $stream .= $this->pdf->textRight(554.0, $y, 'SHIP', A4PdfHelper::FONT_MONO_BOLD, 7.6, $black);
            $stream .= $this->pdf->textRight(604.0, $y, 'BO', A4PdfHelper::FONT_MONO_BOLD, 7.6, $black);
            $stream .= $this->pdf->textRight(self::DM_RIGHT_X, $y, 'UOM', A4PdfHelper::FONT_MONO_BOLD, 7.6, $black);
            $y -= 4.5;
            $stream .= $this->pdf->hline(self::DM_MARGIN_X, self::DM_RIGHT_X, $y, $black);
        };

        $drawPageHeader(false);

        $rowHeight = 14.0;
        $minRowBottomY = 100.0;

        foreach ($order->lines as $idx => $line) {
            /** @var DeliveryOrderLine $line */
            if ($y - $rowHeight < $minRowBottomY) {
                $pages[] = ['stream' => $stream, 'images' => []];
                $stream = '';
                $drawPageHeader(true);
            }

            $y -= 11.0;
            $noStr = str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT);
            $skuStr = $this->pdf->fitSingleLine((string) ($line->product?->sku ?: '-'), A4PdfHelper::FONT_MONO, 7.6, 84.0);
            $nameStr = $this->pdf->fitSingleLine((string) ($line->product?->name ?: 'Product'), A4PdfHelper::FONT_SANS, 8.2, 318.0);
            $reqStr = $this->pdf->formatQty((float) $line->requested_qty);
            $shipStr = $this->pdf->formatQty((float) $line->dispatched_qty);
            $boQty = (float) $line->backorder_qty;
            $boStr = $boQty > 0 ? $this->pdf->formatQty($boQty) : '-';
            $uomStr = $this->pdf->fitSingleLine(
                trim((string) ($line->uom_name ?: $line->product?->base_uom ?: 'PCS')),
                A4PdfHelper::FONT_MONO,
                7.6,
                48.0,
            );

            $stream .= $this->pdf->text(self::DM_MARGIN_X, $y, $noStr, A4PdfHelper::FONT_MONO, 7.8, $black);
            $stream .= $this->pdf->text(self::DM_MARGIN_X + 24.0, $y, $skuStr, A4PdfHelper::FONT_MONO, 7.6, $black);
            $stream .= $this->pdf->text(self::DM_MARGIN_X + 114.0, $y, $nameStr, A4PdfHelper::FONT_SANS, 8.2, $black);
            $stream .= $this->pdf->textRight(496.0, $y, $reqStr, A4PdfHelper::FONT_MONO, 7.8, $black);
            $stream .= $this->pdf->textRight(554.0, $y, $shipStr, A4PdfHelper::FONT_MONO_BOLD, 8.0, $black);
            $stream .= $this->pdf->textRight(604.0, $y, $boStr, A4PdfHelper::FONT_MONO, 7.8, $black);
            $stream .= $this->pdf->textRight(self::DM_RIGHT_X, $y, $uomStr, A4PdfHelper::FONT_MONO, 7.6, $black);

            $y -= 3.0;
        }

        $y -= 3.0;
        $stream .= $this->pdf->hline(self::DM_MARGIN_X, self::DM_RIGHT_X, $y, $black);

        // Optional compact 1-line dispatch note directly below items divider
        $trimmedNotes = $order->notes !== null ? trim($order->notes) : '';
        if ($trimmedNotes !== '') {
            $singleLineNotes = preg_replace('/\s+/', ' ', $trimmedNotes) ?? $trimmedNotes;
            $noteLine = $this->pdf->fitSingleLine(
                'NOTES: '.$singleLineNotes,
                A4PdfHelper::FONT_SANS,
                7.6,
                self::DM_RIGHT_X - self::DM_MARGIN_X,
            );
            $y -= 11.0;
            $stream .= $this->pdf->text(self::DM_MARGIN_X, $y, $noteLine, A4PdfHelper::FONT_SANS, 7.6, $black);
        }

        // Fixed 3-Column Handover Signature Footer on Final Page
        $sigTopY = 72.0;
        $colWidth = (self::DM_RIGHT_X - self::DM_MARGIN_X) / 3.0;
        $dispatcherName = $order->dispatcher?->full_name !== null && trim($order->dispatcher->full_name) !== ''
            ? trim($order->dispatcher->full_name)
            : 'Warehouse Staff';
        $courierCaption = $order->courier_name !== null && trim($order->courier_name) !== ''
            ? trim($order->courier_name)
            : 'Name & Vehicle Plate';
        $customerCaption = $customer?->pic_name !== null && trim($customer->pic_name) !== ''
            ? trim($customer->pic_name).' / Date & Stamp'
            : 'Name, Date & Stamp';

        $sigColumns = [
            ['header' => 'Dispatched By / Warehouse', 'signer' => '( '.$dispatcherName.' )'],
            ['header' => 'Courier / Driver', 'signer' => '( '.$courierCaption.' )'],
            ['header' => 'Received By / Customer', 'signer' => '( '.$customerCaption.' )'],
        ];

        foreach ($sigColumns as $colIdx => $col) {
            $centerX = self::DM_MARGIN_X + ($colIdx * $colWidth) + ($colWidth / 2.0);
            $stream .= $this->pdf->textCenter($centerX, $sigTopY, $col['header'], A4PdfHelper::FONT_SANS_BOLD, 7.8, $black);
            $stream .= $this->pdf->hline($centerX - 72.0, $centerX + 72.0, $sigTopY - 34.0, $black);
            $stream .= $this->pdf->textCenter(
                $centerX,
                $sigTopY - 44.0,
                $this->pdf->fitSingleLine($col['signer'], A4PdfHelper::FONT_SANS, 7.4, $colWidth - 16.0),
                A4PdfHelper::FONT_SANS,
                7.4,
                $black,
            );
        }

        $pages[] = ['stream' => $stream, 'images' => []];

        // Minimal Dot Matrix footer across all pages
        $totalPages = count($pages);
        foreach ($pages as $idx => &$pageData) {
            $pageData['stream'] .= $this->pdf->text(
                self::DM_MARGIN_X,
                10.0,
                'DO '.$order->do_number.' | Continuous Form 9.5" x 5.5" (No Pricing)',
                A4PdfHelper::FONT_MONO,
                6.8,
                $black,
            );
            $pageData['stream'] .= $this->pdf->textRight(
                self::DM_RIGHT_X,
                10.0,
                sprintf('Page %d / %d', $idx + 1, $totalPages),
                A4PdfHelper::FONT_MONO,
                6.8,
                $black,
            );
        }
        unset($pageData);

        return $this->pdf->compilePdf($pages, self::DOT_MATRIX_WIDTH, self::DOT_MATRIX_HEIGHT);
    }

    /**
     * Builds Ship-To customer contact lines omitting tax/NPWP details (blind delivery note).
     *
     * @return list<array{text: string, font: string, size: float, color: string, step: float}>
     */
    private function buildShipToLines(
        ?string $name,
        ?string $code,
        ?string $picName,
        ?string $address,
        ?string $phone,
        ?string $email,
        float $maxWidth,
    ): array {
        $displayName = trim(($name ?? 'Customer').($code ? ' ['.$code.']' : ''));
        $lines = [];
        $this->pdf->appendWrappedInfoLine($lines, $displayName, $maxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.8, '0.07 0.09 0.15', 14.5);

        $trimmedPic = $picName !== null ? trim($picName) : '';
        if ($trimmedPic !== '') {
            $this->pdf->appendWrappedInfoLine($lines, 'PIC / Attn: '.$trimmedPic, $maxWidth, A4PdfHelper::FONT_SANS, 8.6, '0.20 0.24 0.30');
        }

        $addrText = ($address && trim($address) !== '') ? trim($address) : '-';
        $this->pdf->appendWrappedInfoLine($lines, $addrText, $maxWidth);
        $this->pdf->appendWrappedInfoLine($lines, 'Phone / WA: '.($phone ?: '-'), $maxWidth);

        if ($email !== null && trim($email) !== '') {
            $this->pdf->appendWrappedInfoLine($lines, 'Email: '.trim($email), $maxWidth);
        }

        return $lines;
    }

    private function resolveWatermarkText(string $status): ?string
    {
        return match ($status) {
            'CANCELLED' => 'CANCELLED',
            'HOLD_OOS_CONFLICT' => 'ON HOLD',
            default => null,
        };
    }
}
