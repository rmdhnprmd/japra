<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use App\Models\User;

final class DashboardViewModeResolver
{
    public const VIEW_EXECUTIVE_TA = 'EXECUTIVE_TA';

    public const VIEW_BRANCH_MANAGER = 'BRANCH_MANAGER';

    public const VIEW_OPERATIONAL_STAFF = 'OPERATIONAL_STAFF';

    /**
     * Single source of truth for resolving an actor's dashboard view mode.
     * Matches DashboardController::summary role routing rules.
     */
    public function resolve(User $actor): string
    {
        $actor->loadMissing(['roles']);

        if ($actor->isTenantAdmin()) {
            return self::VIEW_EXECUTIVE_TA;
        }

        if ($actor->hasRole('BRANCH_MANAGER') && $actor->branch_id !== null) {
            return self::VIEW_BRANCH_MANAGER;
        }

        return self::VIEW_OPERATIONAL_STAFF;
    }
}
