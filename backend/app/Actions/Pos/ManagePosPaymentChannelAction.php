<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\PosPaymentChannel;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages tenant/branch POS Payment Channels (EDC, QRIS, Bank Transfer, Cash)
 * with specific Bank/Clearing COA mappings, Debit/Credit card types, and MDR rates.
 */
final class ManagePosPaymentChannelAction
{
    public function __construct(
        private readonly SystemCoaCatalog $coaCatalog,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{channels: list<array<string, mixed>>, coas: list<array<string, mixed>>}
     */
    public function listWithCoas(Tenant $tenant, ?Branch $branch, bool $activeOnly = false): array
    {
        $channels = PosPaymentChannel::query()
            ->with([
                'branch:id,code,name',
                'clearingCoa:id,code,name,account_type',
                'settlementCoa:id,code,name,account_type',
                'mdrExpenseCoa:id,code,name,account_type',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static function ($q) use ($branch): void {
                $q->where(static function ($sub) use ($branch): void {
                    $sub->whereNull('branch_id')->orWhere('branch_id', $branch->id);
                });
            })
            ->when($activeOnly, static fn ($q) => $q->where('is_active', true))
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (PosPaymentChannel $c): array => $this->serialize($c))
            ->values()
            ->all();

        $coas = ChartOfAccount::query()
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->whereIn('account_type', ['ASSET', 'EXPENSE'])
            ->orderBy('code')
            ->get(['id', 'code', 'name', 'account_type'])
            ->map(static fn (ChartOfAccount $a): array => [
                'id' => $a->id,
                'code' => $a->code,
                'name' => $a->name,
                'account_type' => $a->account_type,
            ])
            ->values()
            ->all();

        return [
            'channels' => $channels,
            'coas' => $coas,
        ];
    }

    /**
     * Returns active payment channels applicable to the given branch for `web-pos` bootstrap.
     *
     * @return list<array<string, mixed>>
     */
    public function listForBootstrap(Tenant $tenant, Branch $branch): array
    {
        return PosPaymentChannel::query()
            ->with(['clearingCoa:id,code,name'])
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->where(static function ($q) use ($branch): void {
                $q->whereNull('branch_id')->orWhere('branch_id', $branch->id);
            })
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (PosPaymentChannel $c): array => [
                'id' => $c->id,
                'branch_id' => $c->branch_id,
                'code' => $c->code,
                'name' => $c->name,
                'payment_method' => $c->payment_method,
                'card_type' => $c->card_type,
                'clearing_coa_id' => $c->clearing_coa_id,
                'clearing_coa_code' => $c->clearingCoa?->code,
                'clearing_coa_name' => $c->clearingCoa?->name,
                'mdr_rate_pct' => (float) $c->mdr_rate_pct,
                'requires_edc_details' => (bool) $c->requires_edc_details,
                'bank_name' => $c->bank_name,
                'terminal_tid' => $c->terminal_tid,
                'sort_order' => (int) $c->sort_order,
            ])
            ->values()
            ->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, channel: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(Tenant $tenant, User $actor, array $data, ?string $ipAddress = null): array
    {
        $code = strtoupper(trim((string) $data['code']));
        $branchId = isset($data['branch_id']) && is_string($data['branch_id']) && trim($data['branch_id']) !== ''
            ? trim($data['branch_id'])
            : null;

        if ($branchId !== null && ! Branch::query()->where('tenant_id', $tenant->id)->where('id', $branchId)->exists()) {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_BRANCH', 'Selected branch was not found in this workspace.');
        }

        $duplicate = PosPaymentChannel::query()
            ->where('tenant_id', $tenant->id)
            ->where('code', $code)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId), static fn ($q) => $q->whereNull('branch_id'))
            ->exists();

        if ($duplicate) {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DUPLICATE_CHANNEL_CODE', "Payment channel code {$code} already exists in this scope.");
        }

        $clearingCoa = ChartOfAccount::query()->where('tenant_id', $tenant->id)->where('is_active', true)->find((string) $data['clearing_coa_id']);
        if (! $clearingCoa instanceof ChartOfAccount) {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_CLEARING_COA', 'Clearing / Bank COA was not found or is inactive.');
        }

        $settlementCoaId = isset($data['settlement_coa_id']) && is_string($data['settlement_coa_id']) && trim($data['settlement_coa_id']) !== ''
            ? trim($data['settlement_coa_id'])
            : null;
        if ($settlementCoaId !== null && ! ChartOfAccount::query()->where('tenant_id', $tenant->id)->where('is_active', true)->where('id', $settlementCoaId)->exists()) {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_SETTLEMENT_COA', 'Target settlement Bank COA was not found or is inactive.');
        }

        $mdrCoaId = isset($data['mdr_expense_coa_id']) && is_string($data['mdr_expense_coa_id']) && trim($data['mdr_expense_coa_id']) !== ''
            ? trim($data['mdr_expense_coa_id'])
            : $this->coaCatalog->ensureAccount($tenant->id, SystemCoaCatalog::BANK_ADMIN_EXPENSE)->id;

        if (! ChartOfAccount::query()->where('tenant_id', $tenant->id)->where('id', $mdrCoaId)->exists()) {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_MDR_COA', 'MDR expense COA was not found.');
        }

        $paymentMethod = strtoupper(trim((string) $data['payment_method']));
        $cardType = isset($data['card_type']) && is_string($data['card_type']) && trim($data['card_type']) !== ''
            ? strtoupper(trim($data['card_type']))
            : $this->defaultCardTypeForMethod($paymentMethod);
        $requiresEdc = array_key_exists('requires_edc_details', $data)
            ? (bool) $data['requires_edc_details']
            : in_array($paymentMethod, ['DEBIT_CARD', 'CREDIT_CARD', 'CARD'], true);

        $channel = DB::transaction(function () use (
            $tenant,
            $actor,
            $branchId,
            $code,
            $data,
            $paymentMethod,
            $cardType,
            $clearingCoa,
            $settlementCoaId,
            $mdrCoaId,
            $requiresEdc,
            $ipAddress,
        ): PosPaymentChannel {
            $row = PosPaymentChannel::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branchId,
                'code' => $code,
                'name' => trim((string) $data['name']),
                'payment_method' => $paymentMethod,
                'card_type' => $cardType,
                'clearing_coa_id' => $clearingCoa->id,
                'settlement_coa_id' => $settlementCoaId,
                'mdr_expense_coa_id' => $mdrCoaId,
                'mdr_rate_pct' => round((float) ($data['mdr_rate_pct'] ?? 0), 4),
                'requires_edc_details' => $requiresEdc,
                'bank_name' => isset($data['bank_name']) && trim((string) $data['bank_name']) !== '' ? trim((string) $data['bank_name']) : null,
                'terminal_tid' => isset($data['terminal_tid']) && trim((string) $data['terminal_tid']) !== '' ? trim((string) $data['terminal_tid']) : null,
                'is_active' => (bool) ($data['is_active'] ?? true),
                'sort_order' => (int) ($data['sort_order'] ?? 0),
                'is_sample_data' => false,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branchId ?? $actor->branch_id,
                actorId: $actor->id,
                eventType: 'POS_PAYMENT_CHANNEL_CREATED',
                targetType: 'pos_payment_channel',
                targetId: $row->id,
                auditMetadata: [
                    'code' => $row->code,
                    'payment_method' => $row->payment_method,
                    'card_type' => $row->card_type,
                    'clearing_coa_code' => $clearingCoa->code,
                    'mdr_rate_pct' => $row->mdr_rate_pct,
                ],
                ipAddress: $ipAddress,
            );

            return $row->load(['branch:id,code,name', 'clearingCoa:id,code,name,account_type', 'settlementCoa:id,code,name,account_type', 'mdrExpenseCoa:id,code,name,account_type']);
        });

        return ['ok' => true, 'channel' => $this->serialize($channel)];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, channel: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function update(Tenant $tenant, User $actor, PosPaymentChannel $channel, array $data, ?string $ipAddress = null): array
    {
        if (isset($data['clearing_coa_id'])) {
            $exists = ChartOfAccount::query()->where('tenant_id', $tenant->id)->where('is_active', true)->where('id', (string) $data['clearing_coa_id'])->exists();
            if (! $exists) {
                return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_CLEARING_COA', 'Clearing / Bank COA was not found or is inactive.');
            }
        }

        if (isset($data['settlement_coa_id']) && $data['settlement_coa_id'] !== null && $data['settlement_coa_id'] !== '') {
            $exists = ChartOfAccount::query()->where('tenant_id', $tenant->id)->where('is_active', true)->where('id', (string) $data['settlement_coa_id'])->exists();
            if (! $exists) {
                return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_SETTLEMENT_COA', 'Target settlement Bank COA was not found or is inactive.');
            }
        }

        if (isset($data['mdr_expense_coa_id']) && $data['mdr_expense_coa_id'] !== null && $data['mdr_expense_coa_id'] !== '') {
            $exists = ChartOfAccount::query()->where('tenant_id', $tenant->id)->where('id', (string) $data['mdr_expense_coa_id'])->exists();
            if (! $exists) {
                return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_MDR_COA', 'MDR expense COA was not found.');
            }
        }

        $updates = [];
        foreach (['name', 'clearing_coa_id', 'settlement_coa_id', 'mdr_expense_coa_id', 'bank_name', 'terminal_tid'] as $field) {
            if (array_key_exists($field, $data)) {
                $val = $data[$field];
                $updates[$field] = is_string($val) ? (trim($val) !== '' ? trim($val) : null) : $val;
            }
        }
        if (array_key_exists('payment_method', $data)) {
            $updates['payment_method'] = strtoupper(trim((string) $data['payment_method']));
        }
        if (array_key_exists('card_type', $data)) {
            $updates['card_type'] = $data['card_type'] !== null && trim((string) $data['card_type']) !== ''
                ? strtoupper(trim((string) $data['card_type']))
                : null;
        }
        if (array_key_exists('mdr_rate_pct', $data)) {
            $updates['mdr_rate_pct'] = round((float) $data['mdr_rate_pct'], 4);
        }
        if (array_key_exists('requires_edc_details', $data)) {
            $updates['requires_edc_details'] = (bool) $data['requires_edc_details'];
        }
        if (array_key_exists('is_active', $data)) {
            $updates['is_active'] = (bool) $data['is_active'];
        }
        if (array_key_exists('sort_order', $data)) {
            $updates['sort_order'] = (int) $data['sort_order'];
        }

        $channel->forceFill($updates)->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $channel->branch_id ?? $actor->branch_id,
            actorId: $actor->id,
            eventType: 'POS_PAYMENT_CHANNEL_UPDATED',
            targetType: 'pos_payment_channel',
            targetId: $channel->id,
            auditMetadata: $updates,
            ipAddress: $ipAddress,
        );

        $fresh = $channel->fresh(['branch:id,code,name', 'clearingCoa:id,code,name,account_type', 'settlementCoa:id,code,name,account_type', 'mdrExpenseCoa:id,code,name,account_type']);

        return ['ok' => true, 'channel' => $this->serialize($fresh ?? $channel)];
    }

    /**
     * @return array<string, mixed>
     */
    private function serialize(PosPaymentChannel $c): array
    {
        return [
            'id' => $c->id,
            'branch_id' => $c->branch_id,
            'branch_name' => $c->branch?->name,
            'code' => $c->code,
            'name' => $c->name,
            'payment_method' => $c->payment_method,
            'card_type' => $c->card_type,
            'clearing_coa_id' => $c->clearing_coa_id,
            'clearing_coa_code' => $c->clearingCoa?->code,
            'clearing_coa_name' => $c->clearingCoa?->name,
            'settlement_coa_id' => $c->settlement_coa_id,
            'settlement_coa_code' => $c->settlementCoa?->code,
            'settlement_coa_name' => $c->settlementCoa?->name,
            'mdr_expense_coa_id' => $c->mdr_expense_coa_id,
            'mdr_expense_coa_code' => $c->mdrExpenseCoa?->code,
            'mdr_expense_coa_name' => $c->mdrExpenseCoa?->name,
            'mdr_rate_pct' => (float) $c->mdr_rate_pct,
            'requires_edc_details' => (bool) $c->requires_edc_details,
            'bank_name' => $c->bank_name,
            'terminal_tid' => $c->terminal_tid,
            'is_active' => (bool) $c->is_active,
            'sort_order' => (int) $c->sort_order,
        ];
    }

    private function defaultCardTypeForMethod(string $method): string
    {
        return match ($method) {
            'DEBIT_CARD' => 'DEBIT',
            'CREDIT_CARD', 'CARD' => 'CREDIT',
            'QRIS' => 'QRIS',
            'TRANSFER' => 'TRANSFER',
            'EWALLET' => 'EWALLET',
            default => 'CASH',
        };
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    private function fail(int $status, string $error, string $message): array
    {
        return ['ok' => false, 'status' => $status, 'error' => $error, 'message' => $message];
    }
}
