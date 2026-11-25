<?php

declare(strict_types=1);

namespace App\Models\Concerns;

use App\Services\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

trait BelongsToBranch
{
    protected static function bootBelongsToBranch(): void
    {
        static::addGlobalScope('branch', static function (Builder $builder): void {
            $branchId = app(TenantContext::class)->branchId();

            if ($branchId !== null) {
                $builder->where($builder->getModel()->qualifyColumn('branch_id'), $branchId);
            }
        });

        static::creating(static function (Model $model): void {
            if (empty($model->getAttribute('branch_id'))) {
                $branchId = app(TenantContext::class)->branchId();
                if ($branchId !== null) {
                    $model->setAttribute('branch_id', $branchId);
                }
            }
        });
    }
}

