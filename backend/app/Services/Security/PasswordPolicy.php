<?php

declare(strict_types=1);

namespace App\Services\Security;

/**
 * Canonical password strength policy for Tenant Admin/Co-Admin vs Branch Staff accounts (PRD 12 & PRD 14).
 */
final class PasswordPolicy
{
    public function isStrongAdminPassword(string $password): bool
    {
        return strlen($password) >= 10
            && preg_match('/[A-Z]/', $password) === 1
            && preg_match('/[a-z]/', $password) === 1
            && preg_match('/\d/', $password) === 1
            && preg_match('/[^A-Za-z0-9]/', $password) === 1;
    }

    public function isStrongPlatformPassword(string $password): bool
    {
        return strlen($password) >= 12
            && preg_match('/[A-Z]/', $password) === 1
            && preg_match('/[a-z]/', $password) === 1
            && preg_match('/\d/', $password) === 1
            && preg_match('/[^A-Za-z0-9]/', $password) === 1;
    }

    /**
     * Validates password strength for internal Platform Console operators (>= 12 chars + upper/lower/number/symbol).
     *
     * @return array{code: string, message: string}|null
     */
    public function validatePlatformPassword(string $password): ?array
    {
        if (! $this->isStrongPlatformPassword($password)) {
            return [
                'code' => 'WEAK_PLATFORM_PASSWORD',
                'message' => 'Platform Admin passwords must be at least 12 characters and include uppercase, lowercase, number, and symbol.',
            ];
        }

        return null;
    }

    public function isValidBranchPassword(string $password): bool
    {
        return strlen($password) >= 8
            && preg_match('/[A-Za-z]/', $password) === 1
            && preg_match('/\d/', $password) === 1;
    }

    /**
     * Validates password strength according to role tier; returns null when valid.
     *
     * @return array{code: string, message: string}|null
     */
    public function validate(string $password, bool $isAdmin): ?array
    {
        if ($isAdmin) {
            if (! $this->isStrongAdminPassword($password)) {
                return [
                    'code' => 'WEAK_ADMIN_PASSWORD',
                    'message' => 'Admin/Co-Admin passwords must be at least 10 characters and include uppercase, lowercase, number, and symbol.',
                ];
            }

            return null;
        }

        if (! $this->isValidBranchPassword($password)) {
            return [
                'code' => 'WEAK_BRANCH_PASSWORD',
                'message' => 'Branch staff passwords must be at least 8 alphanumeric characters (letters and numbers).',
            ];
        }

        return null;
    }
}
