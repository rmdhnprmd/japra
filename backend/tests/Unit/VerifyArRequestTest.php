<?php

declare(strict_types=1);

use App\Http\Requests\Sales\VerifyArRequest;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\Uid\Uuid;

it('trims transfer_reference during validation and rejects whitespace-only references', function (): void {
    $validRequest = VerifyArRequest::create('/api/sales/invoices/test/verify-ar', 'POST', [
        'cash_bank_account_id' => Uuid::v7()->toRfc4122(),
        'transfer_reference' => '  TRF-BCA-20261206-001  ',
    ]);
    $validRequest->setContainer(app());
    $validRequest->validateResolved();

    expect($validRequest->validated('transfer_reference'))
        ->toBe('TRF-BCA-20261206-001');

    $blankRequest = VerifyArRequest::create('/api/sales/invoices/test/verify-ar', 'POST', [
        'cash_bank_account_id' => Uuid::v7()->toRfc4122(),
        'transfer_reference' => '   ',
    ]);
    $blankRequest->setContainer(app());

    $refMethod = new ReflectionMethod(VerifyArRequest::class, 'prepareForValidation');
    $refMethod->invoke($blankRequest);

    $validator = Validator::make($blankRequest->all(), $blankRequest->rules());
    expect($validator->fails())->toBeTrue();
    expect($validator->errors()->has('transfer_reference'))->toBeTrue();
});
