<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use App\Services\Sales\SalesDocumentListSupport;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Symfony\Component\Uid\Uuid;

class Customer extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    protected $table = 'customers';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'code',
        'name',
        'customer_group_id',
        'avatar_data_url',
        'pic_name',
        'location_name',
        'contact_email',
        'phone_number',
        'tax_id_npwp',
        'payment_terms_days',
        'credit_limit',
        'address',
        'pending_credit_limit',
        'credit_limit_change_status',
        'pseudonym_id',
        'is_sample_data',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /**
     * Filters customers matching a free-text query across code, name, PIC, location, and optional email.
     *
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeMatchingSearch(Builder $query, string $keyword, bool $includeEmail = false): Builder
    {
        $trimmed = trim($keyword);
        if ($trimmed === '') {
            return $query;
        }

        $like = SalesDocumentListSupport::likePattern($trimmed);

        return $query->where(static function (Builder $sub) use ($like, $includeEmail): void {
            $sub->where('name', 'ilike', $like)
                ->orWhere('code', 'ilike', $like)
                ->orWhere('pic_name', 'ilike', $like)
                ->orWhere('location_name', 'ilike', $like);

            if ($includeEmail) {
                $sub->orWhere('contact_email', 'ilike', $like);
            }
        });
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'payment_terms_days' => 'integer',
            'is_sample_data' => 'boolean',
        ];
    }

    public function customerGroup(): BelongsTo
    {
        return $this->belongsTo(CustomerGroup::class, 'customer_group_id');
    }
}
