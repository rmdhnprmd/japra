<?php

declare(strict_types=1);

namespace App\Http\Requests;

/**
 * Canonical validation rule definitions shared across HTTP FormRequests.
 */
final class SharedRules
{
    public const string INDONESIA_TIMEZONES = 'in:Asia/Jakarta,Asia/Makassar,Asia/Jayapura';

    public const string BUSINESS_UNIT_TYPES = 'in:RETAIL,SERVICES,MANUFACTURING,AGENCY';

    public const string ONLINE_PIN_REGEX = 'regex:/^\d{6,8}$/';

    public const string POS_PIN_REGEX = 'regex:/^\d{6}$/';

    /**
     * @return list<string>
     */
    public static function monetaryAmount(bool $required = true): array
    {
        return [$required ? 'required' : 'sometimes', 'numeric', 'min:0', 'max:999999999999'];
    }

    /**
     * @return array<string, list<string>>
     */
    public static function roleSelection(bool $minOne = false): array
    {
        $arrayRule = $minOne ? ['sometimes', 'array', 'min:1'] : ['sometimes', 'array'];

        return [
            'role_ids' => $arrayRule,
            'role_ids.*' => ['uuid'],
            'role_codes' => $arrayRule,
            'role_codes.*' => ['string', 'max:60'],
        ];
    }
}

