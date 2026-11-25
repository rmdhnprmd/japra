<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Request;

abstract class Controller
{
    protected function actor(Request $request): User
    {
        /** @var User $actor */
        $actor = $request->user();

        return $actor;
    }

    /**
     * Resolves the authenticated User and their Tenant record.
     *
     * @return array{0: User, 1: Tenant}
     */
    protected function resolveTenant(Request $request): array
    {
        $actor = $this->actor($request);
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        return [$actor, $tenant];
    }
}
