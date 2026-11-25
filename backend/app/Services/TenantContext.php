<?php

declare(strict_types=1);

namespace App\Services;

final class TenantContext
{
    private ?string $tenantId = null;

    private ?string $branchId = null;

    private ?string $userId = null;

    private bool $isSupportSession = false;

    private ?string $supportStaffName = null;

    private string $connectionName = 'pgsql_write';

    public function set(
        ?string $tenantId,
        ?string $branchId = null,
        ?string $userId = null,
        bool $isSupportSession = false,
        ?string $supportStaffName = null,
        string $connectionName = 'pgsql_write',
    ): void {
        $this->tenantId = $tenantId;
        $this->branchId = $branchId;
        $this->userId = $userId;
        $this->isSupportSession = $isSupportSession;
        $this->supportStaffName = $supportStaffName;
        $this->connectionName = $connectionName;
    }

    public function tenantId(): ?string
    {
        return $this->tenantId;
    }

    public function branchId(): ?string
    {
        return $this->branchId;
    }

    public function userId(): ?string
    {
        return $this->userId;
    }

    public function isSupportSession(): bool
    {
        return $this->isSupportSession;
    }

    public function supportStaffName(): ?string
    {
        return $this->supportStaffName;
    }

    public function connectionName(): string
    {
        return $this->connectionName;
    }

    public function clear(): void
    {
        $this->tenantId = null;
        $this->branchId = null;
        $this->userId = null;
        $this->isSupportSession = false;
        $this->supportStaffName = null;
        $this->connectionName = 'pgsql_write';
    }
}
