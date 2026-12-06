<?php

declare(strict_types=1);

namespace App\Http\Requests\Profile;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateQuickNavRequest extends FormRequest
{
    /**
     * Allowed navigation icon keys matching frontend QUICK_NAV_ICON_KEYS.
     *
     * @var list<string>
     */
    public const ALLOWED_ICONS = [
        'dashboard',
        'approvals',
        'sales',
        'purchasing',
        'inventory',
        'finance',
        'hr',
        'pos',
        'manufacturing',
        'projects',
        'crm',
        'assets',
        'channels',
        'units',
        'members',
        'roles',
        'controls',
        'billing',
        'audit',
        'settings',
        'home',
        'trend',
        'clock',
        'check',
        'sparkles',
        'bell',
        'sync',
        'terminal',
    ];

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $slots = $this->input('slots');
        if (! is_array($slots)) {
            return;
        }

        $normalized = [];
        foreach ($slots as $slot) {
            if (! is_array($slot)) {
                $normalized[] = $slot;

                continue;
            }

            $normalized[] = [
                'key' => is_string($slot['key'] ?? null) ? trim($slot['key']) : ($slot['key'] ?? null),
                'icon' => is_string($slot['icon'] ?? null) ? trim($slot['icon']) : ($slot['icon'] ?? null),
            ];
        }

        $this->merge(['slots' => $normalized]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'slots' => ['required', 'array', 'min:1', 'max:4'],
            'slots.*.key' => ['required', 'string', 'max:64', 'regex:/^[a-z0-9-]+$/', 'distinct'],
            'slots.*.icon' => ['required', 'string', Rule::in(self::ALLOWED_ICONS)],
        ];
    }
}
