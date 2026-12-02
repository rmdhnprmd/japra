<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Mail\PurchaseOrderMail;
use App\Models\Branch;
use App\Models\Product;
use App\Models\ProductUom;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Purchasing\PurchaseOrderPdfGenerator;
use App\Services\Purchasing\WhatsappPhoneNormalizer;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Purchase Order drafts and submission into the multi-tier Approval Inbox (PRD 21 §2).
 */
final class ManagePurchaseOrderAction
{
    public const SHAREABLE_STATUSES = [
        'APPROVED',
        'PARTIALLY_RECEIVED',
        'FULLY_RECEIVED',
        'CLOSED',
    ];

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly PurchaseOrderPdfGenerator $pdfGenerator,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, po: PurchaseOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        $supplier = Supplier::query()
            ->where('tenant_id', $tenant->id)
            ->find($data['supplier_id']);

        if (! $supplier instanceof Supplier) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SUPPLIER_NOT_FOUND',
                'message' => 'Selected supplier was not found or has been deleted.',
            ];
        }

        $po = DB::transaction(function () use ($tenant, $branch, $actor, $supplier, $data, $idempotencyKey, $ipAddress): PurchaseOrder {
            $po = PurchaseOrder::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'supplier_id' => $supplier->id,
                'po_number' => $this->numberGenerator->next($tenant->id, 'purchase_orders', 'po_number', 'PO'),
                'status' => 'DRAFT',
                'total_amount' => '0.0000',
                'expected_delivery_date' => $data['expected_delivery_date'] ?? null,
                'notes' => $data['notes'] ?? null,
                'idempotency_key' => $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
                'created_by' => $actor->id,
                'creator_signature' => $actor->signature_data_url,
                'creator_signed_at' => $actor->signature_data_url ? now() : null,
                'is_sample_data' => false,
            ]);

            $totalAmount = $this->replaceLines($tenant->id, $po->id, $data['lines']);
            $po->forceFill(['total_amount' => number_format($totalAmount, 4, '.', '')])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_CREATED',
                targetType: 'purchase_order',
                targetId: $po->id,
                auditMetadata: ['po_number' => $po->po_number, 'total_amount' => $totalAmount],
                ipAddress: $ipAddress,
            );

            return $po->load(['branch', 'supplier', 'creator', 'lines.product']);
        });

        return ['ok' => true, 'po' => $po];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, po: PurchaseOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, PurchaseOrder $po, array $data, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $po, $data, $ipAddress): array {
            $lockedPo = PurchaseOrder::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($po->id);

            if (! $lockedPo instanceof PurchaseOrder) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'PO_NOT_FOUND',
                    'message' => 'Purchase Order not found.',
                ];
            }

            if ($lockedPo->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_NOT_EDITABLE',
                    'message' => 'Only DRAFT Purchase Orders can be modified.',
                ];
            }

            if (array_key_exists('supplier_id', $data)) {
                $supplier = Supplier::query()
                    ->where('tenant_id', $tenant->id)
                    ->find($data['supplier_id']);
                if (! $supplier instanceof Supplier) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'SUPPLIER_NOT_FOUND',
                        'message' => 'Selected supplier was not found or has been deleted.',
                    ];
                }
            }

            $updates = [];
            if (array_key_exists('supplier_id', $data)) {
                $updates['supplier_id'] = $data['supplier_id'];
            }
            if (array_key_exists('expected_delivery_date', $data)) {
                $updates['expected_delivery_date'] = $data['expected_delivery_date'];
            }
            if (array_key_exists('notes', $data)) {
                $updates['notes'] = $data['notes'];
            }
            if (isset($data['lines']) && is_array($data['lines'])) {
                $totalAmount = $this->replaceLines($tenant->id, $lockedPo->id, $data['lines']);
                $updates['total_amount'] = number_format($totalAmount, 4, '.', '');
            }
            if ($actor->signature_data_url && ($actor->id === $lockedPo->created_by || $lockedPo->creator_signature === null)) {
                $updates['creator_signature'] = $actor->signature_data_url;
                $updates['creator_signed_at'] = now();
            }

            if ($updates !== []) {
                $lockedPo->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedPo->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_UPDATED',
                targetType: 'purchase_order',
                targetId: $lockedPo->id,
                auditMetadata: ['po_number' => $lockedPo->po_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'po' => $lockedPo->fresh(['branch', 'supplier', 'creator', 'lines.product'])];
        });
    }

    /**
     * @return array{ok: true, po: PurchaseOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, PurchaseOrder $po, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $po, $ipAddress): array {
            $lockedPo = PurchaseOrder::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($po->id);

            if (! $lockedPo instanceof PurchaseOrder) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'PO_NOT_FOUND',
                    'message' => 'Purchase Order not found.',
                ];
            }

            if ($lockedPo->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_NOT_CANCELLABLE',
                    'message' => 'Only DRAFT Purchase Orders can be cancelled.',
                ];
            }

            $lockedPo->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedPo->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_CANCELLED',
                targetType: 'purchase_order',
                targetId: $lockedPo->id,
                auditMetadata: ['po_number' => $lockedPo->po_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'po' => $lockedPo->fresh(['branch', 'supplier', 'creator', 'lines.product'])];
        });
    }

    /**
     * @return array{ok: true, po: PurchaseOrder, approval_item: \App\Models\ApprovalItem}|array{ok: false, status: int, block?: \App\Data\StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, PurchaseOrder $po, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $po, $ipAddress): array {
            $lockedPo = PurchaseOrder::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($po->id);

            if (! $lockedPo instanceof PurchaseOrder) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'PO_NOT_FOUND',
                    'message' => 'Purchase Order not found.',
                ];
            }

            if ($lockedPo->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_NOT_SUBMITTABLE',
                    'message' => 'Only DRAFT Purchase Orders can be submitted for approval.',
                ];
            }

            $lockedPo->load(['supplier', 'lines']);
            if ($lockedPo->lines->isEmpty()) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_EMPTY_LINES',
                    'message' => 'Purchase Order requires at least one line item.',
                ];
            }

            $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'PO',
                'subject_id' => $lockedPo->id,
                'subject_reference' => $lockedPo->po_number,
                'subject_summary' => sprintf(
                    'PO %s to %s (%d items)',
                    $lockedPo->po_number,
                    $lockedPo->supplier?->name ?? 'Supplier',
                    $lockedPo->lines->count(),
                ),
                'amount' => round((float) $lockedPo->total_amount, 2),
            ], $ipAddress);

            if (! $approval['ok']) {
                return $approval;
            }

            $submitUpdates = [
                'status' => 'PENDING_APPROVAL',
                'submitted_at' => now(),
            ];
            if ($actor->signature_data_url && ($actor->id === $lockedPo->created_by || $lockedPo->creator_signature === null)) {
                $submitUpdates['creator_signature'] = $actor->signature_data_url;
                $submitUpdates['creator_signed_at'] = now();
            }
            $lockedPo->forceFill($submitUpdates)->save();

            return [
                'ok' => true,
                'po' => $lockedPo->fresh(['branch', 'supplier', 'creator', 'lines.product']),
                'approval_item' => $approval['item'],
            ];
        });
    }

    /**
     * @return array{ok: true, bytes: string, filename: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function generatePdf(Tenant $tenant, PurchaseOrder $po): array
    {
        if ($po->status === 'CANCELLED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PO_CANCELLED',
                'message' => 'Cancelled Purchase Orders cannot be exported as PDF.',
            ];
        }

        return [
            'ok' => true,
            'bytes' => $this->pdfGenerator->generate($tenant, $po),
            'filename' => $po->po_number.'.pdf',
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, po: PurchaseOrder, recipient_email: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function sendEmail(
        Tenant $tenant,
        User $actor,
        PurchaseOrder $po,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        if (! in_array($po->status, self::SHAREABLE_STATUSES, true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PO_NOT_APPROVED',
                'message' => 'Purchase Order must be approved before emailing the supplier.',
            ];
        }

        $po->loadMissing(['branch', 'supplier', 'creator', 'approver', 'lines.product']);
        $recipient = isset($data['recipient_email']) && is_string($data['recipient_email']) && trim($data['recipient_email']) !== ''
            ? trim($data['recipient_email'])
            : trim((string) ($po->supplier?->contact_email ?? ''));

        if ($recipient === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SUPPLIER_EMAIL_MISSING',
                'message' => 'Supplier email address is not configured. Provide a recipient email or update the supplier profile.',
            ];
        }

        $customMessage = isset($data['custom_message']) && is_string($data['custom_message']) && trim($data['custom_message']) !== ''
            ? trim($data['custom_message'])
            : null;

        $pdfBytes = $this->pdfGenerator->generate($tenant, $po);
        Mail::to($recipient)->send(new PurchaseOrderMail($tenant, $po, $pdfBytes, $customMessage));

        $sentAt = now();
        DB::transaction(function () use ($tenant, $actor, $po, $recipient, $sentAt, $customMessage, $ipAddress): void {
            $po->forceFill([
                'last_emailed_at' => $sentAt,
                'last_emailed_to' => $recipient,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $po->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_EMAILED',
                targetType: 'purchase_order',
                targetId: $po->id,
                auditMetadata: [
                    'po_number' => $po->po_number,
                    'recipient_email' => $recipient,
                    'sent_at' => $sentAt->toIso8601String(),
                    'has_custom_message' => $customMessage !== null,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'po' => $po->fresh(['branch', 'supplier', 'creator', 'approver', 'lines.product']),
            'recipient_email' => $recipient,
        ];
    }

    /**
     * Generates a temporary-signed public PDF link and WhatsApp share URL (no paid WhatsApp API required).
     *
     * @param  array<string, mixed>  $data
     * @return array{
     *   ok: true,
     *   po: PurchaseOrder,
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
        PurchaseOrder $po,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        if (! in_array($po->status, self::SHAREABLE_STATUSES, true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PO_NOT_APPROVED',
                'message' => 'Purchase Order must be approved before sharing via WhatsApp.',
            ];
        }

        $po->loadMissing(['branch', 'supplier', 'creator', 'approver', 'lines.product']);

        $providedPhone = isset($data['recipient_phone']) && is_string($data['recipient_phone'])
            ? trim($data['recipient_phone'])
            : '';
        $rawPhone = $providedPhone !== ''
            ? $providedPhone
            : trim((string) ($po->supplier?->phone_number ?? ''));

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
            'public.purchasing.orders.pdf',
            $expiresAt,
            [
                'poId' => $po->id,
                'tenant' => $tenant->id,
            ],
        );

        $messageText = $this->buildWhatsappShareMessage($tenant, $po, $signedPdfUrl, $expiresAt, $customMessage);
        $whatsappUrl = $normalizedPhone !== null
            ? 'https://wa.me/'.$normalizedPhone.'?text='.rawurlencode($messageText)
            : null;

        DB::transaction(function () use ($tenant, $actor, $po, $normalizedPhone, $now, $expiresAt, $customMessage, $ipAddress): void {
            if ($normalizedPhone !== null) {
                $po->forceFill([
                    'last_whatsapp_sent_at' => $now,
                    'last_whatsapp_sent_to' => $normalizedPhone,
                ])->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $po->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_WHATSAPP_LINK_CREATED',
                targetType: 'purchase_order',
                targetId: $po->id,
                auditMetadata: [
                    'po_number' => $po->po_number,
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
            'po' => $po->fresh(['branch', 'supplier', 'creator', 'approver', 'lines.product']),
            'signed_pdf_url' => $signedPdfUrl,
            'expires_at' => $expiresAt->toIso8601String(),
            'whatsapp_url' => $whatsappUrl,
            'message_text' => $messageText,
            'recipient_phone' => $normalizedPhone,
            'filename' => $po->po_number.'.pdf',
        ];
    }

    private function buildWhatsappShareMessage(
        Tenant $tenant,
        PurchaseOrder $po,
        string $signedPdfUrl,
        Carbon $expiresAt,
        ?string $customMessage,
    ): string {
        $company = $tenant->display_name ?: $tenant->legal_name ?: 'JapraERP';
        $sender = implode(' - ', array_filter([$company, $po->branch?->name]));
        $supplierName = $po->supplier?->name ?? 'Supplier';
        $totalFormatted = 'Rp '.number_format((float) $po->total_amount, 0, ',', '.');
        $expiresLabel = $expiresAt->copy()->timezone('Asia/Jakarta')->format('d M Y');

        $parts = [
            "Halo *{$supplierName}*,",
            "Berikut Purchase Order resmi dari *{$sender}*:",
            '',
            "No. PO: *{$po->po_number}*",
            "Total PO: *{$totalFormatted}*",
        ];

        if ($po->expected_delivery_date) {
            $parts[] = 'Target Kirim: '.$po->expected_delivery_date->format('d M Y');
        }

        $parts[] = '';
        $parts[] = "Unduh / Lihat PDF PO Resmi (berlaku s.d. {$expiresLabel}):";
        $parts[] = $signedPdfUrl;

        if ($customMessage !== null) {
            $parts[] = '';
            $parts[] = $customMessage;
        }

        $parts[] = '';
        $parts[] = 'Mohon konfirmasi penerimaan & jadwal pengiriman. Terima kasih.';

        return implode("\n", $parts);
    }

    /**
     * @param  list<array<string, mixed>>  $lines
     */
    private function replaceLines(string $tenantId, string $poId, array $lines): float
    {
        PurchaseOrderLine::query()
            ->where('tenant_id', $tenantId)
            ->where('purchase_order_id', $poId)
            ->delete();

        $total = 0.0;
        foreach ($lines as $line) {
            $product = Product::query()->where('tenant_id', $tenantId)->findOrFail($line['product_id']);
            $uomName = isset($line['uom_name']) && trim((string) $line['uom_name']) !== ''
                ? trim((string) $line['uom_name'])
                : $product->base_uom;

            $conversion = 1.0;
            if (strcasecmp($uomName, $product->base_uom) !== 0) {
                $uom = ProductUom::query()
                    ->where('tenant_id', $tenantId)
                    ->where('product_id', $product->id)
                    ->where('uom_name', $uomName)
                    ->first();
                $conversion = $uom instanceof ProductUom ? (float) $uom->conversion_to_base : (float) ($line['conversion_to_base'] ?? 1.0);
            }

            $qty = round((float) $line['ordered_qty'], 4);
            $unitPrice = round((float) $line['unit_price'], 4);
            $taxRate = isset($line['tax_rate']) ? (float) $line['tax_rate'] : (float) $product->tax_rate;
            $lineSubtotal = $qty * $unitPrice;
            $lineTotal = round($lineSubtotal * (1 + $taxRate), 4);
            $total += $lineTotal;

            PurchaseOrderLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'purchase_order_id' => $poId,
                'product_id' => $product->id,
                'uom_name' => $uomName,
                'conversion_to_base' => number_format($conversion, 4, '.', ''),
                'ordered_qty' => number_format($qty, 4, '.', ''),
                'received_qty' => '0.0000',
                'unit_price' => number_format($unitPrice, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($lineTotal, 4, '.', ''),
                'notes' => $line['notes'] ?? null,
                'is_sample_data' => false,
            ]);
        }

        return round($total, 4);
    }
}
