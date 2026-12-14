<?php

declare(strict_types=1);

use App\Actions\Finance\ManageCashBankAndReconciliationAction;
use App\Actions\Finance\TransferCashBankFundsAction;
use App\Enums\SecurityErrorCode;
use App\Http\Requests\Finance\PayApRequest;
use App\Http\Requests\Finance\ShortageClaimCashSettlementRequest;
use App\Http\Requests\Finance\TransferCashBankFundsRequest;
use App\Http\Requests\Finance\UpdateCashBankAccountRequest;
use App\Http\Requests\Finance\UpdateCashBankAccountStatusRequest;
use App\Models\BankReconciliation;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\Response;

it('rejects same-account and non-positive internal fund transfers before DB transaction', function (): void {
    $action = app(TransferCashBankFundsAction::class);

    $tenant = new Tenant;
    $tenant->id = '01950000-0000-7000-8000-000000000001';
    $branch = new Branch;
    $branch->id = '01950000-0000-7000-8000-000000000002';
    $actor = new User;
    $actor->id = '01950000-0000-7000-8000-000000000003';

    $sameAccountResult = $action->execute($tenant, $branch, $actor, [
        'source_account_id' => '01950000-0000-7000-8000-000000000010',
        'destination_account_id' => '01950000-0000-7000-8000-000000000010',
        'amount' => 100000,
    ]);

    expect($sameAccountResult['ok'])->toBeFalse()
        ->and($sameAccountResult['status'])->toBe(Response::HTTP_UNPROCESSABLE_ENTITY)
        ->and($sameAccountResult['error'])->toBe('SAME_ACCOUNT_TRANSFER');

    $zeroAmountResult = $action->execute($tenant, $branch, $actor, [
        'source_account_id' => '01950000-0000-7000-8000-000000000010',
        'destination_account_id' => '01950000-0000-7000-8000-000000000011',
        'amount' => 0,
    ]);

    expect($zeroAmountResult['ok'])->toBeFalse()
        ->and($zeroAmountResult['status'])->toBe(Response::HTTP_UNPROCESSABLE_ENTITY)
        ->and($zeroAmountResult['error'])->toBe('INVALID_TRANSFER_AMOUNT');
});

it('blocks CashBank updateAccount, updateAccountStatus, and cancelReconciliation on branch mismatch', function (): void {
    $action = app(ManageCashBankAndReconciliationAction::class);

    $tenant = new Tenant;
    $tenant->id = '01950000-0000-7000-8000-000000000001';
    $branchA = new Branch;
    $branchA->id = '01950000-0000-7000-8000-000000000002';
    $branchBId = '01950000-0000-7000-8000-000000000099';
    $actor = new User;
    $actor->id = '01950000-0000-7000-8000-000000000003';

    $account = new CashBankAccount;
    $account->id = '01950000-0000-7000-8000-000000000010';
    $account->branch_id = $branchBId;

    $updateRes = $action->updateAccount($tenant, $branchA, $actor, $account, ['name' => 'BCA New']);
    expect($updateRes['ok'])->toBeFalse()
        ->and($updateRes['status'])->toBe(Response::HTTP_FORBIDDEN)
        ->and($updateRes['block']->ruleCode)->toBe(SecurityErrorCode::BRANCH_CONTEXT_MISMATCH);

    $statusRes = $action->updateAccountStatus($tenant, $branchA, $actor, $account, false);
    expect($statusRes['ok'])->toBeFalse()
        ->and($statusRes['status'])->toBe(Response::HTTP_FORBIDDEN)
        ->and($statusRes['block']->ruleCode)->toBe(SecurityErrorCode::BRANCH_CONTEXT_MISMATCH);

    $rec = new BankReconciliation;
    $rec->id = '01950000-0000-7000-8000-000000000020';
    $rec->branch_id = $branchBId;

    $cancelRes = $action->cancelReconciliation($tenant, $branchA, $actor, $rec);
    expect($cancelRes['ok'])->toBeFalse()
        ->and($cancelRes['status'])->toBe(Response::HTTP_FORBIDDEN)
        ->and($cancelRes['block']->ruleCode)->toBe(SecurityErrorCode::BRANCH_CONTEXT_MISMATCH);
});

it('validates Wave 3 Cash/Bank, Internal Transfer, AP proof upload, and Shortage Claim receipt rules', function (): void {
    $updateAccountValidator = Validator::make([
        'name' => '',
    ], (new UpdateCashBankAccountRequest)->rules());
    expect($updateAccountValidator->fails())->toBeTrue()
        ->and($updateAccountValidator->errors()->has('name'))->toBeTrue();

    $statusValidator = Validator::make([
        'is_active' => false,
    ], (new UpdateCashBankAccountStatusRequest)->rules());
    expect($statusValidator->passes())->toBeTrue();

    $transferValidator = Validator::make([
        'source_account_id' => '01950000-0000-7000-8000-000000000010',
        'destination_account_id' => '01950000-0000-7000-8000-000000000010',
        'amount' => 50000,
    ], (new TransferCashBankFundsRequest)->rules());
    expect($transferValidator->fails())->toBeTrue()
        ->and($transferValidator->errors()->has('destination_account_id'))->toBeTrue();

    $validTransferValidator = Validator::make([
        'source_account_id' => '01950000-0000-7000-8000-000000000010',
        'destination_account_id' => '01950000-0000-7000-8000-000000000011',
        'amount' => 250000,
        'reference' => 'TRF-001',
    ], (new TransferCashBankFundsRequest)->rules());
    expect($validTransferValidator->passes())->toBeTrue();

    $payApValid = Validator::make([
        'cash_bank_account_id' => '01950000-0000-7000-8000-000000000010',
        'transfer_reference' => 'BCA-REF-991',
        'payment_proof' => UploadedFile::fake()->create('transfer-proof.pdf', 120, 'application/pdf'),
    ], (new PayApRequest)->rules());
    expect($payApValid->passes())->toBeTrue();

    $payApInvalidMime = Validator::make([
        'cash_bank_account_id' => '01950000-0000-7000-8000-000000000010',
        'transfer_reference' => 'BCA-REF-991',
        'payment_proof' => UploadedFile::fake()->create('script.exe', 12, 'application/octet-stream'),
    ], (new PayApRequest)->rules());
    expect($payApInvalidMime->fails())->toBeTrue()
        ->and($payApInvalidMime->errors()->has('payment_proof'))->toBeTrue();

    $claimReceiptValid = Validator::make([
        'cash_bank_account_id' => '01950000-0000-7000-8000-000000000010',
        'amount' => 150000,
        'receipt_file' => UploadedFile::fake()->create('kwitansi.png', 100, 'image/png'),
    ], (new ShortageClaimCashSettlementRequest)->rules());
    expect($claimReceiptValid->passes())->toBeTrue();

    $claimReceiptInvalid = Validator::make([
        'cash_bank_account_id' => '01950000-0000-7000-8000-000000000010',
        'amount' => 150000,
        'receipt_file' => UploadedFile::fake()->create('macro.sh', 10, 'text/x-shellscript'),
    ], (new ShortageClaimCashSettlementRequest)->rules());
    expect($claimReceiptInvalid->fails())->toBeTrue()
        ->and($claimReceiptInvalid->errors()->has('receipt_file'))->toBeTrue();
});
