<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\Tenant;
use App\Services\Security\ProfileAvatarService;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Shared validation, normalization, and error helpers for customer write actions.
 */
final class CustomerWriteSupport
{
    public function __construct(
        private readonly ProfileAvatarService $avatarService,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, provided: bool, value: ?string}|array{ok: false, status: int, error: string, message: string}
     */
    public function resolveAvatarInput(array $data): array
    {
        if (! array_key_exists('avatar_data_url', $data)) {
            return ['ok' => true, 'provided' => false, 'value' => null];
        }

        $raw = $data['avatar_data_url'];
        if ($raw === null || trim((string) $raw) === '') {
            return ['ok' => true, 'provided' => true, 'value' => null];
        }

        $normalized = $this->avatarService->normalizeAvatarDataUrl((string) $raw);
        if ($normalized === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_CUSTOMER_AVATAR',
                'message' => 'Avatar must be a valid PNG, JPG, or WEBP image up to 2 MB.',
            ];
        }

        return ['ok' => true, 'provided' => true, 'value' => $normalized];
    }

    public function cleanText(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }

    public function isUniqueViolation(UniqueConstraintViolationException|QueryException $e): bool
    {
        return $e instanceof UniqueConstraintViolationException
            || (string) $e->getCode() === '23505'
            || (string) ($e->errorInfo[0] ?? '') === '23505';
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function buildCreateAttributes(
        Tenant $tenant,
        string $code,
        array $data,
        ?string $avatarDataUrl,
        string $customerId,
    ): array {
        return [
            'id' => $customerId,
            'tenant_id' => $tenant->id,
            'code' => $code,
            'name' => trim((string) $data['name']),
            'customer_group_id' => $this->cleanText($data['customer_group_id'] ?? null),
            'avatar_data_url' => $avatarDataUrl,
            'pic_name' => $this->cleanText($data['pic_name'] ?? null),
            'location_name' => $this->cleanText($data['location_name'] ?? null),
            'contact_email' => $data['contact_email'] ?? null,
            'phone_number' => $data['phone_number'] ?? null,
            'tax_id_npwp' => $data['tax_id_npwp'] ?? null,
            'payment_terms_days' => (int) ($data['payment_terms_days'] ?? 30),
            'credit_limit' => number_format((float) ($data['credit_limit'] ?? 0), 4, '.', ''),
            'address' => $data['address'] ?? null,
            'credit_limit_change_status' => 'NONE',
            'is_sample_data' => false,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function buildUpdateAttributes(
        array $data,
        bool $avatarProvided,
        ?string $avatarDataUrl,
        bool $creditLimitChanged,
    ): array {
        $updates = [];
        if (array_key_exists('name', $data)) {
            $updates['name'] = trim((string) $data['name']);
        }

        foreach (['contact_email', 'phone_number', 'tax_id_npwp', 'payment_terms_days', 'address'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field];
            }
        }

        if (array_key_exists('customer_group_id', $data)) {
            $updates['customer_group_id'] = $this->cleanText($data['customer_group_id']);
        }

        foreach (['pic_name', 'location_name'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $this->cleanText($data[$field]);
            }
        }

        if ($avatarProvided) {
            $updates['avatar_data_url'] = $avatarDataUrl;
        }

        if ($creditLimitChanged) {
            $updates['pending_credit_limit'] = number_format((float) $data['credit_limit'], 4, '.', '');
            $updates['credit_limit_change_status'] = 'PENDING_APPROVAL';
        }

        return $updates;
    }
}
