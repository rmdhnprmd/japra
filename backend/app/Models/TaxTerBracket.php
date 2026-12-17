<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Symfony\Component\Uid\Uuid;

class TaxTerBracket extends Model
{
    use HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'tax_ter_brackets';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'ter_category',
        'bracket_order',
        'min_gross',
        'max_gross',
        'rate_percent',
        'regulation_ref',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'bracket_order' => 'integer',
            'min_gross' => 'float',
            'max_gross' => 'float',
            'rate_percent' => 'float',
        ];
    }
}
