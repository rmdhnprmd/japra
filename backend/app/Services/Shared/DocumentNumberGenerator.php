<?php

declare(strict_types=1);

namespace App\Services\Shared;

use Illuminate\Support\Facades\DB;

/**
 * Generates collision-resistant human-readable document numbers scoped per tenant.
 */
final class DocumentNumberGenerator
{
    public function next(string $tenantId, string $table, string $column, string $prefix): string
    {
        $ym = now()->format('Ym');
        $likePrefix = "{$prefix}-{$ym}-";

        $count = DB::table($table)
            ->where('tenant_id', $tenantId)
            ->where($column, 'like', $likePrefix.'%')
            ->count();

        $seq = $count + 1;
        $candidate = sprintf('%s%04d', $likePrefix, $seq);

        while (DB::table($table)->where('tenant_id', $tenantId)->where($column, $candidate)->exists()) {
            $seq++;
            $candidate = sprintf('%s%04d', $likePrefix, $seq);
        }

        return $candidate;
    }
}
