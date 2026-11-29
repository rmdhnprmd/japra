<?php

declare(strict_types=1);

namespace App\Http\Requests\Sales;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

final class CreateSalesQuotationWhatsappLinkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return SharedRules::whatsappLink();
    }
}
