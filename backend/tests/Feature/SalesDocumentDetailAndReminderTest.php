<?php

declare(strict_types=1);

use App\Http\Controllers\Workspace\DocumentReminderController;
use App\Services\Sales\SalesDocumentReminderTargetResolver;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Sales\SalesStageResponsibilityResolver;

it('resolves Sales trace, responsibility, and reminder services from container', function (): void {
    $traceService = app(SalesDocumentTraceService::class);
    $stageResolver = app(SalesStageResponsibilityResolver::class);
    $reminderResolver = app(SalesDocumentReminderTargetResolver::class);
    $reminderController = app(DocumentReminderController::class);

    expect($traceService)->toBeInstanceOf(SalesDocumentTraceService::class);
    expect($stageResolver)->toBeInstanceOf(SalesStageResponsibilityResolver::class);
    expect($reminderController)->toBeInstanceOf(DocumentReminderController::class);

    expect($reminderResolver->supports('SALES_QUOTATION'))->toBeTrue();
    expect($reminderResolver->supports('SALES_ORDER'))->toBeTrue();
    expect($reminderResolver->supports('SALES_INVOICE'))->toBeTrue();
    expect($reminderResolver->supports('CREDIT_NOTE'))->toBeTrue();
    expect($reminderResolver->supports('PURCHASE_ORDER'))->toBeFalse();
});
