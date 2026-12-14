<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\DebitNote;
use App\Models\DebitNoteLine;
use App\Models\Product;
use App\Models\ProductUom;
use App\Models\SupplierBill;
use App\Models\SupplierBillLine;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Shared validation, UoM resolution, balance calculation, and line persistence helpers for Debit Notes.
 */
final class DebitNoteSupport
{
    /** @var list<string> */
    public const API_RELATIONS = [
        'branch:id,code,name',
        'supplier:id,code,name,pic_name,payment_terms_days,avatar_data_url,address,phone_number,contact_email,tax_id_npwp',
        'supplierBill:id,tenant_id,branch_id,supplier_id,bill_number,status,total_amount,paid_amount,debited_amount,created_at',
        'goodsReceivedNote:id,tenant_id,branch_id,grn_number,status,received_at',
        'creator:id,full_name,avatar_data_url',
        'approver:id,full_name',
        'returnDispatcher:id,full_name',
        'poster:id,full_name',
        'canceller:id,full_name',
        'lines.product:id,sku,name,base_uom',
    ];

    /** @return array{ok: false, status: int, error: string, message: string} */
    public function fail(int $status, string $error, string $message): array
    {
        return ['ok' => false, 'status' => $status, 'error' => $error, 'message' => $message];
    }

    public function freshDebitNote(DebitNote $dn): DebitNote
    {
        return $dn->fresh(self::API_RELATIONS) ?? $dn->load(self::API_RELATIONS);
    }

    public function lockBill(string $tenantId, ?string $billId): ?SupplierBill
    {
        if ($billId === null || $billId === '') {
            return null;
        }

        return SupplierBill::query()
            ->where('tenant_id', $tenantId)
            ->lockForUpdate()
            ->find($billId);
    }

    public function isDebitableBill(?SupplierBill $bill): bool
    {
        return $bill instanceof SupplierBill
            && in_array($bill->status, ['APPROVED', 'PARTIALLY_PAID', 'PAID'], true);
    }

    public function needsPhysicalDispatch(DebitNote $dn): bool
    {
        return $dn->return_type === 'PHYSICAL_RETURN';
    }

    public function remainingDebitableBalance(string $tenantId, SupplierBill $bill, ?string $excludeDnId = null): float
    {
        $activeRows = DebitNote::query()
            ->where('tenant_id', $tenantId)
            ->where('supplier_bill_id', $bill->id)
            ->whereNotIn('status', ['CANCELLED'])
            ->when($excludeDnId !== null, static fn ($q) => $q->where('id', '!=', $excludeDnId))
            ->get(['status', 'total_amount']);

        $allActiveTotal = round((float) $activeRows->sum(static fn (DebitNote $r): float => (float) $r->total_amount), 4);
        $unpostedTotal = round((float) $activeRows
            ->filter(static fn (DebitNote $r): bool => in_array($r->status, ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'], true))
            ->sum(static fn (DebitNote $r): float => (float) $r->total_amount), 4);
        $debitedWithPending = round((float) $bill->debited_amount + $unpostedTotal, 4);

        return max(0.0, round((float) $bill->total_amount - max($allActiveTotal, $debitedWithPending), 4));
    }

    /** @return array{ok: false, status: int, error: string, message: string} */
    public function exceedsBalanceError(float $dnTotal, float $available): array
    {
        return $this->fail(
            Response::HTTP_UNPROCESSABLE_ENTITY,
            'DN_EXCEEDS_BILL_BALANCE',
            sprintf(
                'Debit Note total (Rp %s) exceeds remaining debitable Supplier Bill balance (Rp %s).',
                number_format($dnTotal, 0, ',', '.'),
                number_format($available, 0, ',', '.'),
            ),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $rawLines
     * @return array{ok: true, rows: list<array<string, mixed>>, subtotal: float, tax_amount: float, total_amount: float}|array{ok: false, status: int, error: string, message: string}
     */
    public function prepareLines(string $tenantId, string $returnType, array $rawLines, ?string $billId = null): array
    {
        $productIds = array_values(array_unique(array_filter(
            array_map(static fn (array $r): ?string => ! empty($r['product_id']) ? (string) $r['product_id'] : null, $rawLines),
            static fn (?string $id): bool => $id !== null,
        )));

        $products = $productIds === [] ? collect() : Product::query()->where('tenant_id', $tenantId)->whereIn('id', $productIds)->get()->keyBy('id');
        if ($products->count() !== count($productIds)) {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_PRODUCT', 'One or more referenced products do not exist in this workspace.');
        }

        $uomMap = $this->loadUomMap($tenantId, $productIds);
        $billLineError = $this->validateBillLines($tenantId, $rawLines, $billId);
        if ($billLineError !== null) {
            return $billLineError;
        }

        $rows = [];
        $subtotal = 0.0;
        $taxAmount = 0.0;

        foreach ($rawLines as $row) {
            $productId = ! empty($row['product_id']) ? (string) $row['product_id'] : null;
            if ($returnType === 'PHYSICAL_RETURN' && $productId === null) {
                return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'PRODUCT_REQUIRED_FOR_RETURN', 'Product is required on every line of a Physical Return Debit Note.');
            }

            $uomResolved = $this->resolveUom($productId !== null ? $products->get($productId) : null, $uomMap, isset($row['uom']) ? (string) $row['uom'] : null);
            if (! $uomResolved['ok']) {
                return $uomResolved;
            }

            $qty = round((float) $row['qty'], 4);
            $price = round((float) $row['unit_price'], 4);
            $taxRate = isset($row['tax_rate']) ? (float) $row['tax_rate'] : 0.0;
            $lineSub = round($qty * $price, 4);
            $lineTax = round($lineSub * $taxRate, 4);
            $lineTotal = round($lineSub + $lineTax, 4);

            $subtotal += $lineSub;
            $taxAmount += $lineTax;
            $rows[] = [
                'product_id' => $productId,
                'supplier_bill_line_id' => ! empty($row['supplier_bill_line_id']) ? (string) $row['supplier_bill_line_id'] : null,
                'description' => trim((string) $row['description']),
                'uom' => $uomResolved['uom'],
                'conversion_to_base' => number_format($uomResolved['conversion'], 4, '.', ''),
                'qty' => number_format($qty, 4, '.', ''),
                'unit_price' => number_format($price, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($lineTotal, 4, '.', ''),
            ];
        }

        $subtotal = round($subtotal, 4);
        $taxAmount = round($taxAmount, 4);

        return ['ok' => true, 'rows' => $rows, 'subtotal' => $subtotal, 'tax_amount' => $taxAmount, 'total_amount' => round($subtotal + $taxAmount, 4)];
    }

    /** @param list<array<string, mixed>> $preparedRows */
    public function syncLines(string $tenantId, DebitNote $dn, array $preparedRows, bool $replaceExisting): void
    {
        if ($replaceExisting) {
            DebitNoteLine::query()->where('tenant_id', $tenantId)->where('debit_note_id', $dn->id)->delete();
        }
        foreach ($preparedRows as $row) {
            DebitNoteLine::create(['id' => Uuid::v7()->toRfc4122(), 'tenant_id' => $tenantId, 'debit_note_id' => $dn->id, ...$row]);
        }
    }

    /**
     * @param  list<string>  $productIds
     * @return array<string, array<string, ProductUom>>
     */
    private function loadUomMap(string $tenantId, array $productIds): array
    {
        if ($productIds === []) {
            return [];
        }
        $map = [];
        foreach (ProductUom::query()->where('tenant_id', $tenantId)->whereIn('product_id', $productIds)->get() as $uom) {
            $map[(string) $uom->product_id][strtolower(trim((string) $uom->uom_name))] = $uom;
        }

        return $map;
    }

    /**
     * @param  array<string, array<string, ProductUom>>  $uomMap
     * @return array{ok: true, uom: string, conversion: float}|array{ok: false, status: int, error: string, message: string}
     */
    private function resolveUom(?Product $product, array $uomMap, ?string $requestedUom): array
    {
        $clean = $requestedUom !== null ? trim($requestedUom) : '';
        if (! $product instanceof Product) {
            return ['ok' => true, 'uom' => $clean !== '' ? $clean : 'PCS', 'conversion' => 1.0];
        }
        if ($clean === '' || strcasecmp($clean, (string) $product->base_uom) === 0) {
            return ['ok' => true, 'uom' => (string) $product->base_uom, 'conversion' => 1.0];
        }
        $matched = $uomMap[(string) $product->id][strtolower($clean)] ?? null;
        if (! $matched instanceof ProductUom) {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_PRODUCT_UOM', "Unit of measure [{$clean}] is not configured for product [{$product->sku}].");
        }

        return ['ok' => true, 'uom' => (string) $matched->uom_name, 'conversion' => max(0.0001, (float) $matched->conversion_to_base)];
    }

    /**
     * @param  list<array<string, mixed>>  $rawLines
     * @return ?array{ok: false, status: int, error: string, message: string}
     */
    private function validateBillLines(string $tenantId, array $rawLines, ?string $billId): ?array
    {
        $lineIds = array_values(array_unique(array_filter(
            array_map(static fn (array $r): ?string => ! empty($r['supplier_bill_line_id']) ? (string) $r['supplier_bill_line_id'] : null, $rawLines),
            static fn (?string $id): bool => $id !== null,
        )));
        if ($lineIds === []) {
            return null;
        }
        if ($billId === null || $billId === '') {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'BILL_REQUIRED_FOR_LINE_REF', 'Supplier Bill is required when referencing bill lines.');
        }
        $count = SupplierBillLine::query()->where('tenant_id', $tenantId)->where('supplier_bill_id', $billId)->whereIn('id', $lineIds)->count();

        return $count === count($lineIds) ? null : $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_BILL_LINE', 'One or more referenced Supplier Bill lines do not belong to the selected Supplier Bill.');
    }
}
