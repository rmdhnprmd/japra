<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforces 4-path Segregation of Duties (SoD) rules for direct Accounts Payable disbursements.
 */
final class ApPaymentSodGuard
{
    public function __construct(
        private readonly ApprovalWorkflowService $approvalWorkflow,
    ) {}

    /**
     * @param  array{path_code: string, accountants_in_branch: int}  $path
     * @return array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}|null
     */
    public function enforce(Tenant $tenant, User $actor, SupplierBill $bill, array $path, float $payAmount): ?array
    {
        if ($actor->isTenantAdmin() && ($tenant->status === 'TRIAL' || $actor->acting_as_bm_branch_id === $bill->branch_id)) {
            return null;
        }

        $actor->loadMissing('roles');
        $isAccountant = $actor->hasRole('ACCOUNTANT');
        $isBm = $actor->hasRole('BRANCH_MANAGER') && ! $isAccountant;

        $rule = $this->approvalWorkflow->resolveRule($tenant->id, 'SUPPLIER_BILL');
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

        if ($path['path_code'] === 'PATH_1_STANDARD' && ! $isAccountant) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ACCOUNTANT_PAYER_REQUIRED',
                'message' => 'Standard AP payments must be executed by the Branch Accountant.',
            ];
        }

        if ($path['path_code'] === 'PATH_2_MANUAL_ACCOUNTANT') {
            if ($isAccountant && $path['accountants_in_branch'] >= 2) {
                return null;
            }

            if ($tenant->sod_profile === 'STRICT' || ! $isBm || $payAmount > $managerLimit) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => new StructuredBlockPayload(
                        ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER,
                        responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(),
                        i18nKey: 'sod.error.no_checker',
                        userMessage: 'No second independent Accountant exists for this manual bill. Escalate payment to Tenant Admin via Approvals (Executive Emergency Settlement).',
                        nextStepActor: 'TENANT_ADMIN',
                    ),
                ];
            }
        }

        if ($path['path_code'] === 'PATH_3_NO_ACCOUNTANT') {
            if (! $isBm) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => new StructuredBlockPayload(
                        ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER,
                        responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(),
                        i18nKey: 'sod.error.no_checker',
                        userMessage: 'Branches without an active Accountant require Branch Manager execution (within limit) or Tenant Admin Executive Emergency Settlement via Approvals.',
                        nextStepActor: 'BRANCH_MANAGER',
                    ),
                ];
            }

            if ($payAmount > $managerLimit) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => new StructuredBlockPayload(
                        ruleCode: RuleCode::MANAGER_LIMIT_EXCEEDED,
                        responseCategory: RuleCode::MANAGER_LIMIT_EXCEEDED->category(),
                        i18nKey: 'sod.error.manager_limit',
                        userMessage: 'AP payment exceeds Branch Manager Limit. Escalate to Tenant Admin via Approvals (Executive Emergency Settlement).',
                        nextStepActor: 'TENANT_ADMIN',
                    ),
                ];
            }
        }

        if ($path['path_code'] === 'PATH_4_SOLO_BM') {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER,
                    responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(),
                    i18nKey: 'sod.error.no_checker',
                    userMessage: 'Solo-BM bills require Tenant Admin Executive Emergency Settlement via Approvals.',
                    nextStepActor: 'TENANT_ADMIN',
                ),
            ];
        }

        return null;
    }
}
