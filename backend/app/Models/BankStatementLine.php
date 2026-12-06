<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class BankStatementLine extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'bank_statement_lines';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'bank_reconciliation_id',
        'line_date',
        'reference_no',
        'description',
        'amount',
        'direction',
        'is_matched',
        'matched_journal_entry_id',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'line_date' => 'date',
            'is_matched' => 'boolean',
        ];
    }

    public function matchedJournalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'matched_journal_entry_id');
    }
}
