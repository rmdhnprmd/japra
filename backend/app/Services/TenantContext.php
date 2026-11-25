<?php

declare(strict_types=1);

namespace App\Services;

final class TenantContext
{
    private ?string $tenantId = null;

    private ?string $branchId = null;

    public function set(?string $tenantId, ?string $branchId = null): void
    {
        $this->tenantId = $tenantId;
        $this->branchId = $branchId;
    }

    public function tenantId(): ?string
    {
        return $this->tenantId;
    }

    public function branchId(): ?string
    {
        return $this->branchId;
    }

    public function clear(): void
    {
        $this->tenantId = null;
        $this->branchId = null;
    }
}

