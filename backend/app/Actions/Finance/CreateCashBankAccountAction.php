<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\ChartOfAccount;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Creates branch Cash/Bank accounts linked to ASSET COA accounts and routes non-zero
 * opening balances through Tier-2 OPENING_BALANCE approval (PRD 18 §5.3).
 */
final class CreateCashBankAccountAction
{
    public function __construct(
        private readonly SystemCoaCatalog $coaCatalog,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, account: CashBankAccount, opening_balance_approval_item_id?: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $accountType = strtoupper((string) $data['account_type']);
        $defaultCode = $accountType === 'CASH' ? SystemCoaCatalog::CASH : SystemCoaCatalog::BANK;

        $coa = null;
        if (! empty($data['coa_id'])) {
            $coa = ChartOfAccount::query()
                ->where('tenant_id', $tenant->id)
                ->where(static fn ($q) => $q->whereNull('branch_id')->orWhere('branch_id', $branch->id))
                ->find($data['coa_id']);
        } elseif (! empty($data['coa_code'])) {
            $coa = ChartOfAccount::query()
                ->where('tenant_id', $tenant->id)
                ->where(static fn ($q) => $q->whereNull('branch_id')->orWhere('branch_id', $branch->id))
                ->where('code', strtoupper((string) $data['coa_code']))
                ->first();
        } else {
            $coa = $this->coaCatalog->ensureAccount($tenant->id, $defaultCode);
        }

        if (! $coa instanceof ChartOfAccount) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'COA_NOT_FOUND', 'message' => 'Linked Chart of Account was not found in the active branch scope.'];
        }

        if (! $coa->is_active) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'COA_ACCOUNT_INACTIVE',
                'message' => sprintf('Chart of Account [%s - %s] is archived and cannot be linked to a new Cash/Bank account.', $coa->code, $coa->name),
            ];
        }

        if (strtoupper((string) $coa->account_type) !== 'ASSET') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_CASH_BANK_COA_TYPE', 'message' => 'Cash/Bank account must link to an ASSET Chart of Account.'];
        }

        $openingBalance = round((float) ($data['opening_balance'] ?? 0), 4);

        try {
            $created = DB::transaction(function () use ($tenant, $branch, $actor, $coa, $accountType, $openingBalance, $data, $ipAddress): array {
                $account = CashBankAccount::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'coa_id' => $coa->id,
                    'name' => trim((string) $data['name']),
                    'account_type' => $accountType,
                    'bank_name' => $data['bank_name'] ?? null,
                    'account_number' => $data['account_number'] ?? null,
                    'currency_code' => strtoupper(trim((string) ($data['currency_code'] ?? 'IDR'))),
                    'balance' => '0.0000',
                    'is_active' => true,
                ]);

                $approvalItemId = null;
                if ($openingBalance >= 0.0001) {
                    $equityCoa = $this->coaCatalog->ensureAccount($tenant->id, SystemCoaCatalog::OPENING_BALANCE_EQUITY);
                    $postingDate = now()->toDateString();
                    $description = "Opening balance for {$account->name}";

                    $approvalRes = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                        'subject_type' => 'OPENING_BALANCE',
                        'subject_id' => $account->id,
                        'subject_reference' => 'OB-CB-'.$branch->code.'-'.now()->format('Ymd'),
                        'subject_summary' => $description,
                        'amount' => $openingBalance,
                    ], $ipAddress);

                    if (! $approvalRes['ok']) {
                        throw new DomainBlockException($approvalRes['block'], $approvalRes['status']);
                    }

                    /** @var ApprovalItem $item */
                    $item = $approvalRes['item'];
                    $item->forceFill([
                        'tier_level' => 2,
                        'status' => 'ESCALATED',
                        'action_payload' => [
                            'posting_date' => $postingDate,
                            'description' => $description,
                            'cash_bank_account_id' => $account->id,
                            'lines' => [
                                [
                                    'coa_id' => $coa->id,
                                    'coa_code' => $coa->code,
                                    'debit' => $openingBalance,
                                    'credit' => 0.0,
                                    'memo' => "Initial balance {$account->name}",
                                ],
                                [
                                    'coa_id' => $equityCoa->id,
                                    'coa_code' => $equityCoa->code,
                                    'debit' => 0.0,
                                    'credit' => $openingBalance,
                                    'memo' => 'Opening Balance Equity (3999)',
                                ],
                            ],
                        ],
                    ])->save();

                    $approvalItemId = $item->id;
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'CASH_BANK_ACCOUNT_CREATED',
                    targetType: 'cash_bank_account',
                    targetId: $account->id,
                    auditMetadata: [
                        'name' => $account->name,
                        'account_type' => $accountType,
                        'requested_opening_balance' => $openingBalance,
                        'opening_balance_approval_item_id' => $approvalItemId,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'account' => $account->load(['branch', 'account']),
                    'opening_balance_approval_item_id' => $approvalItemId,
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return [
            'ok' => true,
            'account' => $created['account'],
            'opening_balance_approval_item_id' => $created['opening_balance_approval_item_id'],
        ];
    }
}
