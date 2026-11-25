<?php

declare(strict_types=1);

use App\Services\Onboarding\OnboardingCatalogService;
use App\Services\Security\PasswordPolicy;
use App\Services\Sod\RoleCombinationEvaluator;

it('validates admin and branch password strength via PasswordPolicy', function (): void {
    $policy = new PasswordPolicy;

    expect($policy->isStrongAdminPassword('StrongPass#2026'))->toBeTrue()
        ->and($policy->isStrongAdminPassword('weakpass12'))->toBeFalse()
        ->and($policy->validate('weakpass12', true))->toMatchArray(['code' => 'WEAK_ADMIN_PASSWORD'])
        ->and($policy->validate('StrongPass#2026', true))->toBeNull()
        ->and($policy->isValidBranchPassword('Branch2026'))->toBeTrue()
        ->and($policy->isValidBranchPassword('short1'))->toBeFalse()
        ->and($policy->validate('onlyletters', false))->toMatchArray(['code' => 'WEAK_BRANCH_PASSWORD'])
        ->and($policy->validate('Branch2026', false))->toBeNull();
});

it('delegates OnboardingCatalogService::detectRoleConflicts to canonical RoleCombinationEvaluator', function (): void {
    $evaluator = new RoleCombinationEvaluator;
    $catalog = new OnboardingCatalogService($evaluator);

    $strictConflicts = $catalog->detectRoleConflicts(['BRANCH_MANAGER', 'CASHIER'], 'STRICT');
    $expected = $evaluator->evaluateRoleCodes(['BRANCH_MANAGER', 'CASHIER'], 'STRICT')['conflicts'];

    expect($strictConflicts)->toBe($expected)
        ->and($strictConflicts)->toHaveCount(1)
        ->and($strictConflicts[0]['severity'])->toBe('BLOCK');

    $lightConflicts = $catalog->detectRoleConflicts(['BRANCH_MANAGER', 'CASHIER'], 'LIGHT');
    expect($lightConflicts)->toHaveCount(1)
        ->and($lightConflicts[0]['severity'])->toBe('WARNING');
});

