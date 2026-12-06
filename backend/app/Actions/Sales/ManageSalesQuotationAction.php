<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Mail\SalesQuotationMail;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Models\SalesQuotation;
use App\Models\SalesQuotationLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Purchasing\WhatsappPhoneNormalizer;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Sales\SalesQuotationPdfGenerator;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages B2B Sales Quotations and one-click conversion into Sales Orders (PRD 03 §6.4.1 & PRD 22 §3.2).
 */
final class ManageSalesQuotationAction
{
    /** @var list<string> */
    public const array SHAREABLE_STATUSES = ['DRAFT', 'SENT', 'ACCEPTED'];

    /** @var list<string> */
    public const array PUBLIC_PDF_STATUSES = ['SENT', 'ACCEPTED'];

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly SalesQuotationPdfGenerator $pdfGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, quotation: SalesQuotation}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($data['customer_id']);
        if (! $customer instanceof Customer) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'];
        }

        $quotation = DB::transaction(function () use ($tenant, $branch, $actor, $customer, $data, $ipAddress): SalesQuotation {
            $sq = SalesQuotation::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'customer_id' => $customer->id,
                'quotation_number' => $this->numberGenerator->next($tenant->id, 'sales_quotations', 'quotation_number', 'QUO'),
                'status' => 'DRAFT',
                'valid_until' => $data['valid_until'],
                'total_amount' => '0.0000',
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
                'creator_signature' => $actor->signature_data_url,
                'creator_signed_at' => $actor->signature_data_url ? now() : null,
            ]);

            $total = $this->syncLines($tenant->id, $sq, $data['lines']);
            $sq->forceFill(['total_amount' => number_format($total, 4, '.', '')])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_CREATED',
                targetType: 'sales_quotation',
                targetId: $sq->id,
                auditMetadata: ['quotation_number' => $sq->quotation_number, 'total_amount' => $total],
                ipAddress: $ipAddress,
            );

            return $sq->load(['branch', 'customer', 'creator', 'lines.product']);
        });

        return ['ok' => true, 'quotation' => $quotation];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, quotation: SalesQuotation}|array{ok: false, status: int, error: string, message: string}
     */
    public function update(Tenant $tenant, User $actor, SalesQuotation $sq, array $data, ?string $ipAddress = null): array
    {
        if ($sq->status === 'CANCELLED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'QUOTATION_CANCELLED',
                'message' => 'Cancelled quotations cannot be modified.',
            ];
        }

        if ($sq->converted_sales_order_id !== null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'QUOTATION_ALREADY_CONVERTED',
                'message' => 'Converted quotations cannot be modified.',
            ];
        }

        if (($data['status'] ?? null) === 'REJECTED' && trim((string) ($data['rejection_reason'] ?? '')) === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'REJECTION_REASON_REQUIRED',
                'message' => 'A rejection reason is required when marking a quotation REJECTED.',
            ];
        }

        DB::transaction(function () use ($tenant, $actor, $sq, $data, $ipAddress): void {
            $updates = [];
            foreach (['status', 'valid_until', 'notes', 'rejection_reason'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $data[$field];
                }
            }
            if (($data['status'] ?? null) === 'SENT' && $sq->sent_at === null) {
                $updates['sent_at'] = now();
            }
            $updates += DigitalSignaturePolicy::creatorSignatureStampUpdates(
                actor: $actor,
                createdBy: $sq->created_by,
                existingSignature: $sq->creator_signature,
                allowOverwrite: $sq->status === 'DRAFT',
            );

            if ($sq->status === 'DRAFT' && isset($data['lines']) && is_array($data['lines'])) {
                $sq->lines()->delete();
                $updates['total_amount'] = number_format($this->syncLines($tenant->id, $sq, $data['lines']), 4, '.', '');
            }

            if ($updates !== []) {
                $sq->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $sq->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_UPDATED',
                targetType: 'sales_quotation',
                targetId: $sq->id,
                auditMetadata: ['quotation_number' => $sq->quotation_number, 'status' => $sq->status],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'quotation' => $sq->fresh(['branch', 'customer', 'creator', 'lines.product'])];
    }

    /**
     * @return array{ok: true, quotation: SalesQuotation}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, SalesQuotation $sq, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $sq, $ipAddress): array {
            $lockedSq = SalesQuotation::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($sq->id);

            if (! $lockedSq instanceof SalesQuotation) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'QUOTATION_NOT_FOUND',
                    'message' => 'Sales Quotation not found.',
                ];
            }

            if ($lockedSq->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'QUOTATION_NOT_CANCELLABLE',
                    'message' => 'Only DRAFT Sales Quotations can be cancelled.',
                ];
            }

            $lockedSq->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedSq->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_CANCELLED',
                targetType: 'sales_quotation',
                targetId: $lockedSq->id,
                auditMetadata: ['quotation_number' => $lockedSq->quotation_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'quotation' => $lockedSq->fresh(['branch', 'customer', 'creator', 'lines.product'])];
        });
    }

    /**
     * @return array{ok: true, quotation: SalesQuotation, sales_order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function convertToSalesOrder(
        Tenant $tenant,
        User $actor,
        SalesQuotation $sq,
        string $paymentTermsType = 'CASH',
        ?string $ipAddress = null,
    ): array {
        if ($sq->status === 'CANCELLED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'QUOTATION_CANCELLED',
                'message' => 'Cancelled quotations cannot be modified.',
            ];
        }

        if ($sq->converted_sales_order_id !== null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'QUOTATION_ALREADY_CONVERTED',
                'message' => 'This quotation has already been converted into a Sales Order.',
            ];
        }

        if (in_array($sq->status, ['REJECTED', 'EXPIRED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'QUOTATION_NOT_CONVERTIBLE',
                'message' => "Quotation in status {$sq->status} cannot be converted to a Sales Order.",
            ];
        }

        $sq->loadMissing('lines');

        $so = DB::transaction(function () use ($tenant, $actor, $sq, $paymentTermsType, $ipAddress): SalesOrder {
            $discountSum = 0.0;
            foreach ($sq->lines as $line) {
                $discountSum += (float) $line->discount_amount;
            }

            $so = SalesOrder::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $sq->branch_id,
                'customer_id' => $sq->customer_id,
                'sales_quotation_id' => $sq->id,
                'so_number' => $this->numberGenerator->next($tenant->id, 'sales_orders', 'so_number', 'SO'),
                'status' => 'DRAFT',
                'payment_terms_type' => $paymentTermsType,
                'discount_amount' => number_format($discountSum, 4, '.', ''),
                'has_special_discount' => $discountSum > 0.0,
                'total_amount' => $sq->total_amount,
                'notes' => $sq->notes,
                'created_by' => $actor->id,
                'creator_signature' => $actor->signature_data_url,
                'creator_signed_at' => $actor->signature_data_url ? now() : null,
                'is_sample_data' => false,
            ]);

            foreach ($sq->lines as $line) {
                SalesOrderLine::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'sales_order_id' => $so->id,
                    'product_id' => $line->product_id,
                    'uom_name' => $line->uom_name,
                    'conversion_to_base' => $line->conversion_to_base,
                    'ordered_qty' => $line->qty,
                    'delivered_qty' => '0.0000',
                    'unit_price' => $line->unit_price,
                    'discount_amount' => $line->discount_amount,
                    'tax_rate' => $line->tax_rate,
                    'line_total' => $line->line_total,
                    'is_sample_data' => false,
                ]);
            }

            $sq->forceFill([
                'status' => 'ACCEPTED',
                'converted_sales_order_id' => $so->id,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $sq->branch_id,
                actorId: $actor->id,
                eventType: 'QUOTATION_CONVERTED_TO_SO',
                targetType: 'sales_order',
                targetId: $so->id,
                auditMetadata: ['quotation_number' => $sq->quotation_number, 'so_number' => $so->so_number],
                ipAddress: $ipAddress,
            );

            return $so->load(['branch', 'customer', 'creator', 'lines.product']);
        });

        return [
            'ok' => true,
            'quotation' => $sq->fresh(['branch', 'customer', 'creator', 'lines.product']),
            'sales_order' => $so,
        ];
    }

    /**
     * @return array{ok: true, bytes: string, filename: string}
     */
    public function generatePdf(Tenant $tenant, SalesQuotation $sq): array
    {
        return [
            'ok' => true,
            'bytes' => $this->pdfGenerator->generate($tenant, $sq),
            'filename' => A4PdfHelper::sanitizePdfFilename($sq->quotation_number, 'sales-quotation'),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, quotation: SalesQuotation, recipient_email: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function sendEmail(
        Tenant $tenant,
        User $actor,
        SalesQuotation $sq,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        if (! in_array($sq->status, self::SHAREABLE_STATUSES, true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'QUOTATION_NOT_SHAREABLE',
                'message' => "Quotation in status {$sq->status} cannot be emailed to customers.",
            ];
        }

        $sq->loadMissing(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product']);
        $recipient = isset($data['recipient_email']) && is_string($data['recipient_email']) && trim($data['recipient_email']) !== ''
            ? trim($data['recipient_email'])
            : trim((string) ($sq->customer?->contact_email ?? ''));

        if ($recipient === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'CUSTOMER_EMAIL_MISSING',
                'message' => 'Customer email address is not configured. Provide a recipient email or update the customer profile.',
            ];
        }

        $customMessage = isset($data['custom_message']) && is_string($data['custom_message']) && trim($data['custom_message']) !== ''
            ? trim($data['custom_message'])
            : null;

        $sentAt = now();
        DB::transaction(function () use ($tenant, $actor, $sq, $recipient, $sentAt, $customMessage, $ipAddress): void {
            $updates = [
                'last_emailed_at' => $sentAt,
                'last_emailed_to' => $recipient,
            ];
            if ($sq->status === 'DRAFT') {
                $updates['status'] = 'SENT';
                if ($sq->sent_at === null) {
                    $updates['sent_at'] = $sentAt;
                }
            }
            $updates += DigitalSignaturePolicy::creatorSignatureStampUpdates(
                actor: $actor,
                createdBy: $sq->created_by,
                existingSignature: $sq->creator_signature,
                allowOverwrite: $sq->status === 'DRAFT',
                signedAt: $sentAt,
            );
            $sq->forceFill($updates)->save();

            $pdfBytes = $this->pdfGenerator->generate($tenant, $sq);
            Mail::to($recipient)->send(new SalesQuotationMail($tenant, $sq, $pdfBytes, $customMessage));

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $sq->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_EMAILED',
                targetType: 'sales_quotation',
                targetId: $sq->id,
                auditMetadata: [
                    'quotation_number' => $sq->quotation_number,
                    'recipient_email' => $recipient,
                    'sent_at' => $sentAt->toIso8601String(),
                    'has_custom_message' => $customMessage !== null,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'quotation' => $sq->fresh(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product']),
            'recipient_email' => $recipient,
        ];
    }

    /**
     * Generates a temporary-signed public PDF link and WhatsApp share URL (no paid WhatsApp API required).
     *
     * @param  array<string, mixed>  $data
     * @return array{
     *   ok: true,
     *   quotation: SalesQuotation,
     *   signed_pdf_url: string,
     *   expires_at: string,
     *   whatsapp_url: ?string,
     *   message_text: string,
     *   recipient_phone: ?string,
     *   filename: string
     * }|array{ok: false, status: int, error: string, message: string}
     */
    public function createWhatsappLink(
        Tenant $tenant,
        User $actor,
        SalesQuotation $sq,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        if (! in_array($sq->status, self::SHAREABLE_STATUSES, true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'QUOTATION_NOT_SHAREABLE',
                'message' => "Quotation in status {$sq->status} cannot be shared via WhatsApp.",
            ];
        }

        $sq->loadMissing(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product']);

        $providedPhone = isset($data['recipient_phone']) && is_string($data['recipient_phone'])
            ? trim($data['recipient_phone'])
            : '';
        $rawPhone = $providedPhone !== ''
            ? $providedPhone
            : trim((string) ($sq->customer?->phone_number ?? ''));

        $normalizedPhone = null;
        if ($rawPhone !== '') {
            $normalizedPhone = WhatsappPhoneNormalizer::normalize($rawPhone);
            if ($normalizedPhone === null) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_WHATSAPP_PHONE',
                    'message' => 'Format nomor WhatsApp tidak valid. Gunakan format seperti 0812... atau +62812....',
                ];
            }
        }

        $customMessage = isset($data['custom_message']) && is_string($data['custom_message']) && trim($data['custom_message']) !== ''
            ? trim($data['custom_message'])
            : null;

        $expiresInDays = max(1, min(30, (int) ($data['expires_in_days'] ?? 7)));
        $now = now();
        $expiresAt = $now->copy()->addDays($expiresInDays);

        $signedPdfUrl = URL::temporarySignedRoute(
            'public.sales.quotations.pdf',
            $expiresAt,
            [
                'quotationId' => $sq->id,
                'tenant' => $tenant->id,
            ],
        );

        $messageText = $this->buildWhatsappShareMessage($tenant, $sq, $signedPdfUrl, $expiresAt, $customMessage);
        $whatsappUrl = $normalizedPhone !== null
            ? 'https://wa.me/'.$normalizedPhone.'?text='.rawurlencode($messageText)
            : null;

        DB::transaction(function () use ($tenant, $actor, $sq, $normalizedPhone, $now, $expiresAt, $customMessage, $ipAddress): void {
            $updates = [];
            if ($normalizedPhone !== null) {
                $updates['last_whatsapp_sent_at'] = $now;
                $updates['last_whatsapp_sent_to'] = $normalizedPhone;
            }
            $updates += DigitalSignaturePolicy::creatorSignatureStampUpdates(
                actor: $actor,
                createdBy: $sq->created_by,
                existingSignature: $sq->creator_signature,
                allowOverwrite: $sq->status === 'DRAFT',
                signedAt: $now,
            );
            if ($updates !== []) {
                $sq->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $sq->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_WHATSAPP_LINK_CREATED',
                targetType: 'sales_quotation',
                targetId: $sq->id,
                auditMetadata: [
                    'quotation_number' => $sq->quotation_number,
                    'recipient_phone' => $normalizedPhone,
                    'expires_at' => $expiresAt->toIso8601String(),
                    'created_at' => $now->toIso8601String(),
                    'has_custom_message' => $customMessage !== null,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'quotation' => $sq->fresh(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product']),
            'signed_pdf_url' => $signedPdfUrl,
            'expires_at' => $expiresAt->toIso8601String(),
            'whatsapp_url' => $whatsappUrl,
            'message_text' => $messageText,
            'recipient_phone' => $normalizedPhone,
            'filename' => $sq->quotation_number.'.pdf',
        ];
    }

    private function buildWhatsappShareMessage(
        Tenant $tenant,
        SalesQuotation $sq,
        string $signedPdfUrl,
        Carbon $expiresAt,
        ?string $customMessage,
    ): string {
        $company = $tenant->display_name ?: $tenant->legal_name ?: 'JapraERP';
        $sender = implode(' - ', array_filter([$company, $sq->branch?->name]));
        $customerName = $sq->customer?->name ?? 'Pelanggan';
        $totalFormatted = 'Rp '.number_format((float) $sq->total_amount, 0, ',', '.');
        $expiresLabel = $expiresAt->copy()->timezone('Asia/Jakarta')->format('d M Y');

        $parts = [
            "Halo *{$customerName}*,",
            "Berikut penawaran harga resmi (Sales Quotation) dari *{$sender}*:",
            '',
            "No. Penawaran: *{$sq->quotation_number}*",
            "Total Penawaran: *{$totalFormatted}*",
        ];

        if ($sq->valid_until) {
            $parts[] = 'Berlaku Hingga: '.$sq->valid_until->format('d M Y');
        }

        $parts[] = '';
        $parts[] = "Unduh / Lihat PDF Penawaran Resmi (berlaku s.d. {$expiresLabel}):";
        $parts[] = $signedPdfUrl;

        if ($customMessage !== null) {
            $parts[] = '';
            $parts[] = $customMessage;
        }

        $parts[] = '';
        $parts[] = 'Silakan hubungi kami jika ada pertanyaan atau konfirmasi pemesanan. Terima kasih.';

        return implode("\n", $parts);
    }

    /**
     * @param  list<array<string, mixed>>  $lines
     */
    private function syncLines(string $tenantId, SalesQuotation $sq, array $lines): float
    {
        $total = 0.0;
        foreach ($lines as $row) {
            /** @var Product $product */
            $product = Product::query()->where('tenant_id', $tenantId)->findOrFail($row['product_id']);
            $uom = $this->support->resolveUom($tenantId, $product, $row['uom_name'] ?? null);
            $qty = round((float) $row['qty'], 4);
            $price = round((float) $row['unit_price'], 4);
            $discount = round((float) ($row['discount_amount'] ?? 0), 4);
            $taxRate = (float) ($row['tax_rate'] ?? $product->tax_rate ?? 0.11);
            $calc = $this->support->calculateLineTotals($qty, $price, $discount, $taxRate);
            $total += $calc['total'];

            SalesQuotationLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'sales_quotation_id' => $sq->id,
                'product_id' => $product->id,
                'uom_name' => $uom['uom_name'],
                'conversion_to_base' => number_format($uom['conversion_to_base'], 4, '.', ''),
                'qty' => number_format($qty, 4, '.', ''),
                'unit_price' => number_format($price, 4, '.', ''),
                'discount_amount' => number_format($discount, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($calc['total'], 4, '.', ''),
            ]);
        }

        return round($total, 4);
    }
}

