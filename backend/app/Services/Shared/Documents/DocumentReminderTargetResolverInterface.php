<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

use App\Models\Tenant;
use App\Models\User;

interface DocumentReminderTargetResolverInterface
{
    public function supports(string $documentType): bool;

    public function resolve(
        Tenant $tenant,
        User $actor,
        string $documentType,
        string $documentId,
        string $stageKey,
    ): DocumentReminderTargetResult;
}
