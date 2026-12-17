<?php

declare(strict_types=1);

use App\Http\Controllers\Approvals\ApprovalController;
use App\Http\Controllers\Assets\AssetDepreciationController;
use App\Http\Controllers\Assets\AssetDisposalController;
use App\Http\Controllers\Assets\AssetMaintenanceController;
use App\Http\Controllers\Assets\FixedAssetController;
use App\Http\Controllers\Auth\PlatformAuthController;
use App\Http\Controllers\Auth\TenantAuthController;
use App\Http\Controllers\Crm\CrmActivityController;
use App\Http\Controllers\Crm\CrmLoyaltyController;
use App\Http\Controllers\Crm\CrmVoucherController;
use App\Http\Controllers\Dashboard\DashboardController;
use App\Http\Controllers\Dashboard\DashboardPreferenceController;
use App\Http\Controllers\Dashboard\SalesTargetController;
use App\Http\Controllers\Finance\AccountingPeriodController;
use App\Http\Controllers\Finance\AccountLedgerController;
use App\Http\Controllers\Finance\AgingReportController;
use App\Http\Controllers\Finance\AnalyticDimensionController;
use App\Http\Controllers\Finance\ApController;
use App\Http\Controllers\Finance\CashBankController;
use App\Http\Controllers\Finance\CoaController;
use App\Http\Controllers\Finance\CoaLifecycleController;
use App\Http\Controllers\Finance\FinancialReportController;
use App\Http\Controllers\Finance\FiscalYearClosingController;
use App\Http\Controllers\Finance\FxRevaluationController;
use App\Http\Controllers\Finance\JournalController;
use App\Http\Controllers\Finance\MultiCurrencyController;
use App\Http\Controllers\Finance\ShortageClaimController;
use App\Http\Controllers\Finance\TaxAmendmentController;
use App\Http\Controllers\Finance\TaxComplianceController;
use App\Http\Controllers\Hr\AttendanceController;
use App\Http\Controllers\Hr\LeaveController;
use App\Http\Controllers\Hr\PayrollController;
use App\Http\Controllers\Hr\PayrollStatutoryController;
use App\Http\Controllers\Hr\ShiftController;
use App\Http\Controllers\Hr\StaffController;
use App\Http\Controllers\Inventory\BranchTransferController;
use App\Http\Controllers\Inventory\DeliveryOrderController;
use App\Http\Controllers\Inventory\InventoryReplenishmentController;
use App\Http\Controllers\Inventory\InventoryReportController;
use App\Http\Controllers\Inventory\InventoryValuationController;
use App\Http\Controllers\Inventory\ProductCategoryController;
use App\Http\Controllers\Inventory\ProductController;
use App\Http\Controllers\Inventory\StockAdjustmentController;
use App\Http\Controllers\Inventory\StockMovementController;
use App\Http\Controllers\Inventory\StockOpnameController;
use App\Http\Controllers\Manufacturing\BomController;
use App\Http\Controllers\Manufacturing\WorkOrderController;
use App\Http\Controllers\Notifications\NotificationController;
use App\Http\Controllers\Onboarding\OnboardingController;
use App\Http\Controllers\Platform\PlatformComplianceController;
use App\Http\Controllers\Platform\PlatformModuleController;
use App\Http\Controllers\Platform\PlatformPlanController;
use App\Http\Controllers\Platform\PlatformPublicSiteController;
use App\Http\Controllers\Platform\PlatformQueueOpsController;
use App\Http\Controllers\Platform\PlatformSubscriptionController;
use App\Http\Controllers\Platform\PlatformSupportController;
use App\Http\Controllers\Platform\PlatformSystemController;
use App\Http\Controllers\Platform\PlatformTenantController;
use App\Http\Controllers\Pos\PosDeviceController;
use App\Http\Controllers\Pos\PosOrderAndCheckoutController;
use App\Http\Controllers\Pos\PosPaymentChannelController;
use App\Http\Controllers\Pos\PosResolutionController;
use App\Http\Controllers\Pos\PosSettlementController;
use App\Http\Controllers\Pos\PosShiftController;
use App\Http\Controllers\Pos\PosSyncController;
use App\Http\Controllers\Pos\PosTerminalController;
use App\Http\Controllers\Profile\ProfileSecurityController;
use App\Http\Controllers\Projects\ProjectController;
use App\Http\Controllers\Projects\ProjectMilestoneController;
use App\Http\Controllers\Projects\ProjectTimesheetController;
use App\Http\Controllers\Public\AuditorOversightController;
use App\Http\Controllers\Public\PublicAuditorEmailVerificationController;
use App\Http\Controllers\Public\PublicDemoRequestController;
use App\Http\Controllers\Public\PublicPayslipPdfController;
use App\Http\Controllers\Public\PublicPlanCatalogController;
use App\Http\Controllers\Public\PublicPurchaseOrderPdfController;
use App\Http\Controllers\Public\PublicSalesQuotationPdfController;
use App\Http\Controllers\Purchasing\ApPaymentController;
use App\Http\Controllers\Purchasing\DebitNoteController;
use App\Http\Controllers\Purchasing\GrnController;
use App\Http\Controllers\Purchasing\LandedCostController;
use App\Http\Controllers\Purchasing\PurchaseOrderController;
use App\Http\Controllers\Purchasing\PurchaseOrderShareController;
use App\Http\Controllers\Purchasing\PurchaseRequisitionController;
use App\Http\Controllers\Purchasing\PurchaseRfqController;
use App\Http\Controllers\Purchasing\PurchasingWithholdingTaxController;
use App\Http\Controllers\Purchasing\SupplierBillController;
use App\Http\Controllers\Purchasing\SupplierBillDocumentController;
use App\Http\Controllers\Purchasing\SupplierController;
use App\Http\Controllers\Purchasing\SupplierCreditController;
use App\Http\Controllers\Sales\CreditNoteController;
use App\Http\Controllers\Sales\CustomerController;
use App\Http\Controllers\Sales\CustomerCreditController;
use App\Http\Controllers\Sales\CustomerGroupController;
use App\Http\Controllers\Sales\CustomerReceiptController;
use App\Http\Controllers\Sales\NsfpAllocationController;
use App\Http\Controllers\Sales\PriceListController;
use App\Http\Controllers\Sales\SalesChannelController;
use App\Http\Controllers\Sales\SalesInvoiceController;
use App\Http\Controllers\Sales\SalesOrderController;
use App\Http\Controllers\Sales\SalesQuotationController;
use App\Http\Controllers\Warehouse\InventoryBatchController;
use App\Http\Controllers\Warehouse\WarehouseBinController;
use App\Http\Controllers\Webhooks\ChannelWebhookController;
use App\Http\Controllers\Webhooks\XenditWebhookController;
use App\Http\Controllers\Workspace\ActivityLogController;
use App\Http\Controllers\Workspace\BranchController;
use App\Http\Controllers\Workspace\BusinessUnitController;
use App\Http\Controllers\Workspace\ControlsController;
use App\Http\Controllers\Workspace\DeputyController;
use App\Http\Controllers\Workspace\DocumentReminderController;
use App\Http\Controllers\Workspace\MemberController;
use App\Http\Controllers\Workspace\PdpComplianceController;
use App\Http\Controllers\Workspace\RoleController;
use App\Http\Controllers\Workspace\SupportSessionController;
use App\Http\Controllers\Workspace\WorkspaceBillingController;
use App\Http\Controllers\Workspace\WorkspaceProfileController;
use Illuminate\Support\Facades\Route;

// Public health probe
Route::get('/health', static fn () => response()->json([
    'status' => 'ok',
    'service' => 'japra-erp-api',
    'timestamp' => now()->toIso8601String(),
]));

// Public Demo Lead Capture (L2-PUB-01: Turnstile + Redis throttle) & Public Plan Catalog (L2-PUB-02)
Route::post('/public/demo-requests', [PublicDemoRequestController::class, 'store'])
    ->middleware(['throttle:tier0-public-demo', 'turnstile']);
Route::get('/public/plans', [PublicPlanCatalogController::class, 'index'])
    ->middleware(['throttle:tier0-public-read']);

// Tier 0 Public Solo-Admin Strict Auditor Oversight (256-bit one-time token + Turnstile + 3 decisions/hr/IP throttle)
Route::prefix('public/auditor-oversight')->group(function (): void {
    Route::get('/{token}', [AuditorOversightController::class, 'show'])
        ->middleware(['throttle:tier0-public-read']);
    Route::post('/{token}/decide', [AuditorOversightController::class, 'decide'])
        ->middleware(['throttle:tier0-public']);
});

// Public HMAC-signed Auditor Email verification link (L2-WKS-01)
Route::get('/public/workspace/auditor-email/verify', [PublicAuditorEmailVerificationController::class, 'verify'])
    ->name('public.workspace.auditor-email.verify')
    ->middleware(['throttle:tier0-public-read']);

// Public Signed Purchase Order PDF for Supplier WhatsApp Sharing (HMAC-SHA256 temporary signed URL)
Route::get('/public/purchasing/orders/{poId}/pdf', [PublicPurchaseOrderPdfController::class, 'show'])
    ->name('public.purchasing.orders.pdf')
    ->middleware(['throttle:tier0-public-read']);

// Public Signed Sales Quotation PDF for Customer WhatsApp Sharing (HMAC-SHA256 temporary signed URL)
Route::get('/public/sales/quotations/{quotationId}/pdf', [PublicSalesQuotationPdfController::class, 'show'])
    ->whereUuid('quotationId')
    ->name('public.sales.quotations.pdf')
    ->middleware(['throttle:tier0-public-read']);

// Public Signed Employee Payslip PDF for WhatsApp Delivery (HMAC-SHA256 temporary signed URL + optional PDF password)
Route::get('/public/hr/payroll/batches/{batchId}/items/{itemId}/payslip', [PublicPayslipPdfController::class, 'show'])
    ->whereUuid('batchId')
    ->whereUuid('itemId')
    ->name('public.hr.payroll.payslip.pdf')
    ->middleware(['throttle:tier0-public-read']);

// Global Non-RLS Xendit Payment & Disbursement Webhooks (X-CALLBACK-TOKEN / X-Webhook-Signature verified)
Route::post('/webhooks/xendit', [XenditWebhookController::class, 'receive'])
    ->middleware(['throttle:xendit-webhook']);
Route::post('/webhooks/xendit/disbursements', [XenditWebhookController::class, 'receiveDisbursement'])
    ->middleware(['throttle:xendit-webhook']);

// Global Non-RLS Marketplace Sales Channels Webhook (Shopee / Tokopedia / TikTok Shop HMAC verified)
Route::post('/webhooks/channels/{provider}', [ChannelWebhookController::class, 'receive'])
    ->middleware(['throttle:channel-webhooks']);

// Path 1 & Path 2: Tenant Portal Authentication (app.japra.com)
Route::prefix('auth')->group(function (): void {
    Route::middleware(['throttle:auth-strict'])->group(function (): void {
        Route::post('/signup', [TenantAuthController::class, 'signup'])
            ->middleware(['throttle:auth-signup', 'turnstile']);
        Route::post('/exchange-handoff', [TenantAuthController::class, 'exchangeHandoff'])
            ->middleware(['throttle:auth-handoff']);
        Route::post('/exchange-support-handoff', [TenantAuthController::class, 'exchangeSupportHandoff'])
            ->middleware(['throttle:auth-handoff']);
        Route::post('/login/email', [TenantAuthController::class, 'loginEmail'])
            ->middleware(['turnstile']);
        Route::post('/login/staff', [TenantAuthController::class, 'loginStaff'])
            ->middleware(['turnstile']);
        Route::post('/mfa/verify', [TenantAuthController::class, 'verifyMfa'])
            ->middleware(['throttle:auth-mfa']);
        Route::post('/mfa/activate', [TenantAuthController::class, 'activateMfa'])
            ->middleware(['throttle:auth-mfa']);
        Route::post('/mfa/skip-trial', [TenantAuthController::class, 'skipTrialMfa'])
            ->middleware(['throttle:auth-mfa']);
        Route::post('/forgot-password', [TenantAuthController::class, 'forgotPassword'])
            ->middleware(['throttle:auth-password-reset', 'turnstile']);
        Route::post('/reset-password', [TenantAuthController::class, 'resetPassword'])
            ->middleware(['throttle:auth-password-reset', 'turnstile']);
    });

    Route::middleware(['auth:sanctum,web', 'tenant.scope'])->group(function (): void {
        Route::get('/me', [TenantAuthController::class, 'me']);
        Route::post('/logout', [TenantAuthController::class, 'logout']);
        Route::post('/pos-handoff', [TenantAuthController::class, 'issuePosHandoff']);
    });
});

// Tenant Onboarding Wizard (7-step Strict / 6-step Light 1-Approver) + Sample Data Purge
Route::prefix('onboarding')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'tenant.admin'])
    ->group(function (): void {
        Route::get('/state', [OnboardingController::class, 'state']);
        Route::put('/step-1', [OnboardingController::class, 'step1']);
        Route::put('/step-2', [OnboardingController::class, 'step2']);
        Route::put('/step-3', [OnboardingController::class, 'step3']);
        Route::put('/step-4', [OnboardingController::class, 'step4']);
        Route::put('/step-5', [OnboardingController::class, 'step5']);
        Route::put('/step-6', [OnboardingController::class, 'step6']);
        Route::post('/launch', [OnboardingController::class, 'launch']);
        Route::delete('/sample-data', [OnboardingController::class, 'purgeSampleData']);
    });

// Sprint 2A: Exclusive Tenant Admin Workspace Governance (Units & Branches, Roles, Members, Deputies)
Route::prefix('workspace')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status', 'tenant.admin'])
    ->group(function (): void {
        Route::patch('/profile', [WorkspaceProfileController::class, 'update']);
        Route::patch('/profile/legal-name', [WorkspaceProfileController::class, 'updateLegalName']);
        Route::get('/units', [BusinessUnitController::class, 'index']);
        Route::post('/units', [BusinessUnitController::class, 'store']);
        Route::patch('/units/{unitId}', [BusinessUnitController::class, 'update']);
        Route::post('/branches', [BranchController::class, 'store']);
        Route::patch('/branches/{branchId}', [BranchController::class, 'update']);

        // Monthly Sales Targets per Branch (Tenant Admin only)
        Route::get('/sales-targets', [SalesTargetController::class, 'index']);
        Route::put('/sales-targets', [SalesTargetController::class, 'upsert']);

        Route::get('/roles', [RoleController::class, 'index']);
        Route::post('/roles/duplicate', [RoleController::class, 'duplicate']);
        Route::patch('/roles/{roleId}', [RoleController::class, 'update']);
        Route::delete('/roles/{roleId}', [RoleController::class, 'destroy']);

        Route::get('/members', [MemberController::class, 'index']);
        Route::post('/members/evaluate-roles', [MemberController::class, 'evaluateRoles']);
        Route::post('/members', [MemberController::class, 'store']);
        Route::patch('/members/{memberId}', [MemberController::class, 'update']);
        Route::post('/members/{memberId}/move-preview', [MemberController::class, 'movePreview']);
        Route::post('/members/{memberId}/move', [MemberController::class, 'move']);
        Route::post('/members/{memberId}/deactivate', [MemberController::class, 'deactivate']);

        Route::get('/deputies', [DeputyController::class, 'index']);
        Route::post('/deputies', [DeputyController::class, 'store']);
        Route::delete('/deputies/{deputyId}', [DeputyController::class, 'destroy']);

        // Sprint 2B: Controls & SoD (Approval Rules, CV SoD Profile, Single-Owner Override, Auditor Email)
        Route::get('/controls', [ControlsController::class, 'overview']);
        Route::patch('/controls/approval-rules/{ruleId}', [ControlsController::class, 'updateApprovalRule']);
        Route::post('/controls/sod-profile', [ControlsController::class, 'updateSodProfile']);
        Route::patch('/controls/single-owner-override', [ControlsController::class, 'toggleSingleOwnerOverride']);
        Route::post('/controls/auditor-email', [ControlsController::class, 'registerOrRotateAuditorEmail']);
        Route::post('/controls/auditor-email/verify', [ControlsController::class, 'verifyAuditorEmail']);
        Route::post('/controls/auditor-email/cancel-rotation', [ControlsController::class, 'cancelAuditorRotation']);

        // Sprint 2B: Immutable Activity Log Viewer & Streaming CSV Export (#[StreamedRoute])
        Route::get('/activity-logs', [ActivityLogController::class, 'index']);
        Route::get('/activity-logs/export', [ActivityLogController::class, 'export']);

        // Sprint 6 Track C: UU PDP Compliance, Tax Vault Metadata, RoPA & Gate 2 Escalation Guard
        Route::get('/compliance/pdp/overview', [PdpComplianceController::class, 'overview']);
        Route::get('/compliance/pdp/escalation-guard', [PdpComplianceController::class, 'escalationGuard']);
        Route::post('/compliance/pdp/export', [PdpComplianceController::class, 'exportSubject']);
        Route::post('/compliance/pdp/erasure', [PdpComplianceController::class, 'eraseSubject']);
        Route::post('/compliance/pdp/ropa', [PdpComplianceController::class, 'upsertRopa']);

        // L2-PLAT-02: Support Impersonation Read-Only Approval & Revocation
        Route::get('/support-sessions', [SupportSessionController::class, 'index']);
        Route::post('/support-sessions/{sessionId}/approve', [SupportSessionController::class, 'approve'])->whereUuid('sessionId');
        Route::post('/support-sessions/{sessionId}/reject', [SupportSessionController::class, 'reject'])->whereUuid('sessionId');
        Route::post('/support-sessions/{sessionId}/revoke', [SupportSessionController::class, 'revoke'])->whereUuid('sessionId');

        // L2-PLAT-03 & L2-WKS-02: Self-Service SaaS Billing, Usage Metering & Xendit Checkout
        Route::get('/billing', [WorkspaceBillingController::class, 'overview']);
        Route::get('/billing/invoices', [WorkspaceBillingController::class, 'invoices']);
        Route::post('/billing/checkout', [WorkspaceBillingController::class, 'checkout'])->middleware('idempotent');
    });

// Sprint 2B: Role-Aware Dashboard Summary (Replica analytics + Primary realtime approval badges)
Route::prefix('dashboard')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status', 'permission:dashboard.view,pos.operate_register'])
    ->group(function (): void {
        Route::get('/summary', [DashboardController::class, 'summary']);
        Route::get('/preferences', [DashboardPreferenceController::class, 'show']);
        Route::put('/preferences', [DashboardPreferenceController::class, 'update']);
        Route::delete('/preferences', [DashboardPreferenceController::class, 'reset']);
    });

// In-App Notification Center (User-scoped, Primary Read #[RequiresPrimaryRead])
Route::prefix('notifications')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::get('/', [NotificationController::class, 'index']);
        Route::post('/read-all', [NotificationController::class, 'markAllRead']);
        Route::post('/{notificationId}/read', [NotificationController::class, 'markRead']);
    });

// Cross-Module Document Trace Manual Reminders (4-hour cooldown via notifications table)
Route::prefix('documents')
    ->middleware([
        'auth:sanctum,web',
        'tenant.scope',
        'workspace.status',
        'permission:dashboard.view,sales.view,purchasing.view,inventory.view,finance.view,approvals.view',
    ])
    ->group(function (): void {
        Route::post('/reminders', [DocumentReminderController::class, 'store']);
    });

// Sprint 2B: Multi-Tier Approval Inbox (Primary Read #[RequiresPrimaryRead] + SoD & Deputy COI Enforcement)
Route::prefix('approvals')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:dashboard.view,approvals.view,approvals.approve_level1')->group(function (): void {
            Route::get('/', [ApprovalController::class, 'index']);
            Route::get('/{approvalId}', [ApprovalController::class, 'show'])->whereUuid('approvalId');
            Route::post('/submit', [ApprovalController::class, 'submit'])->middleware('idempotent');
            Route::post('/{approvalId}/resubmit', [ApprovalController::class, 'resubmit'])->whereUuid('approvalId')->middleware('idempotent');
        });
        Route::middleware('permission:approvals.approve_level1,approvals.approve_executive,approvals.payroll_final')->group(function (): void {
            Route::post('/bulk-approve', [ApprovalController::class, 'bulkApprove'])->middleware('idempotent');
            Route::post('/{approvalId}/approve', [ApprovalController::class, 'approve'])->whereUuid('approvalId')->middleware('idempotent');
            Route::post('/{approvalId}/reject', [ApprovalController::class, 'reject'])->whereUuid('approvalId')->middleware('idempotent');
            Route::post('/{approvalId}/request-changes', [ApprovalController::class, 'requestChanges'])->whereUuid('approvalId')->middleware('idempotent');
        });
    });

// Sprint 3A: Inventory Core (Products, Stock Movements, Stock Opname, Branch Transfers)
Route::prefix('inventory')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::get('/product-categories', [ProductCategoryController::class, 'index'])
            ->middleware('permission:inventory.view,inventory.manage_products,purchasing.view,sales.view');
        Route::middleware('permission:inventory.manage_products')->group(function (): void {
            Route::post('/product-categories', [ProductCategoryController::class, 'store'])->middleware('idempotent');
            Route::patch('/product-categories/{categoryId}', [ProductCategoryController::class, 'update']);
            Route::delete('/product-categories/{categoryId}', [ProductCategoryController::class, 'destroy']);
        });

        Route::middleware('permission:inventory.view,inventory.manage_products,purchasing.view,purchasing.create_po,sales.view')->group(function (): void {
            Route::get('/products', [ProductController::class, 'index']);
            Route::get('/products/export', [ProductController::class, 'exportCsv']);
            Route::get('/products/{productId}', [ProductController::class, 'show']);
        });
        Route::middleware('permission:inventory.manage_products')->group(function (): void {
            Route::post('/products', [ProductController::class, 'store'])->middleware('idempotent');
            Route::patch('/products/{productId}', [ProductController::class, 'update']);
            Route::delete('/products/{productId}', [ProductController::class, 'destroy'])->whereUuid('productId');
            Route::post('/products/{productId}/restore', [ProductController::class, 'restore'])->whereUuid('productId')->middleware('idempotent');
        });

        Route::middleware('permission:inventory.view,inventory.receive_stock,inventory.dispatch_outbound')->group(function (): void {
            Route::get('/movements', [StockMovementController::class, 'index']);
            Route::get('/movements/export', [StockMovementController::class, 'exportCsv']);
        });

        Route::middleware('permission:inventory.view,inventory.stock_opname,inventory.reconcile_offline')->group(function (): void {
            Route::get('/opnames', [StockOpnameController::class, 'index']);
            Route::get('/opnames/export', [StockOpnameController::class, 'exportCsv']);
            Route::get('/opnames/{opnameId}', [StockOpnameController::class, 'show']);
            Route::get('/opnames/{opnameId}/pdf', [StockOpnameController::class, 'downloadPdf'])->whereUuid('opnameId');
        });
        Route::middleware('permission:inventory.stock_opname')->group(function (): void {
            Route::post('/opnames', [StockOpnameController::class, 'store'])->middleware('idempotent');
            Route::post('/opnames/{opnameId}/lines', [StockOpnameController::class, 'recordLines'])->middleware('idempotent');
            Route::post('/opnames/{opnameId}/submit', [StockOpnameController::class, 'submit'])->middleware('idempotent');
            Route::post('/opnames/{opnameId}/cancel', [StockOpnameController::class, 'cancel'])->middleware('idempotent');
        });

        Route::middleware('permission:inventory.view,inventory.stock_opname,inventory.manage_products')->group(function (): void {
            Route::get('/adjustments', [StockAdjustmentController::class, 'index']);
            Route::get('/adjustments/export', [StockAdjustmentController::class, 'exportCsv']);
            Route::get('/adjustments/{adjustmentId}', [StockAdjustmentController::class, 'show'])->whereUuid('adjustmentId');
            Route::get('/adjustments/{adjustmentId}/pdf', [StockAdjustmentController::class, 'downloadPdf'])->whereUuid('adjustmentId');
        });
        Route::middleware('permission:inventory.stock_opname,inventory.manage_products')->group(function (): void {
            Route::post('/adjustments', [StockAdjustmentController::class, 'store'])->middleware('idempotent');
            Route::patch('/adjustments/{adjustmentId}', [StockAdjustmentController::class, 'update'])->whereUuid('adjustmentId');
            Route::post('/adjustments/{adjustmentId}/submit', [StockAdjustmentController::class, 'submit'])->whereUuid('adjustmentId')->middleware('idempotent');
            Route::post('/adjustments/{adjustmentId}/cancel', [StockAdjustmentController::class, 'cancel'])->whereUuid('adjustmentId')->middleware('idempotent');
        });

        Route::middleware('permission:inventory.view,inventory.manage_products,inventory.stock_opname')->group(function (): void {
            Route::get('/replenishment', [InventoryReplenishmentController::class, 'index']);
            Route::get('/replenishment/export', [InventoryReplenishmentController::class, 'exportCsv']);
        });
        Route::post('/replenishment/draft-pr', [InventoryReplenishmentController::class, 'createDraftPr'])
            ->middleware(['idempotent', 'permission:purchasing.create_po,inventory.manage_products,inventory.stock_opname']);
        Route::post('/replenishment/draft-transfer', [InventoryReplenishmentController::class, 'createDraftTransfer'])
            ->middleware(['idempotent', 'permission:inventory.branch_transfer']);

        Route::middleware('permission:inventory.view,finance.view')->group(function (): void {
            Route::get('/reports/valuation', [InventoryReportController::class, 'valuation']);
            Route::get('/reports/valuation/export', [InventoryReportController::class, 'exportValuationCsv']);
            Route::get('/reports/valuation/pdf', [InventoryReportController::class, 'downloadValuationPdf']);
            Route::get('/reports/aging', [InventoryReportController::class, 'aging']);
            Route::get('/reports/aging/export', [InventoryReportController::class, 'exportAgingCsv']);
            Route::get('/cost-layers', [InventoryValuationController::class, 'costLayers']);
        });
        Route::get('/valuation-settings', [InventoryValuationController::class, 'settings'])
            ->middleware('permission:inventory.view,finance.view,inventory.manage_products');
        Route::patch('/valuation-settings', [InventoryValuationController::class, 'updateSettings'])
            ->middleware('permission:inventory.manage_products,system.settings.manage,finance.period_lock');

        Route::middleware('permission:inventory.view,inventory.branch_transfer,inventory.dispatch_outbound,inventory.receive_stock')->group(function (): void {
            Route::get('/transfers', [BranchTransferController::class, 'index']);
            Route::get('/transfers/export', [BranchTransferController::class, 'exportCsv']);
            Route::get('/transfers/{transferId}', [BranchTransferController::class, 'show'])->whereUuid('transferId');
            Route::get('/transfers/{transferId}/pdf', [BranchTransferController::class, 'downloadPdf'])->whereUuid('transferId');
        });
        Route::post('/transfers', [BranchTransferController::class, 'store'])
            ->middleware(['idempotent', 'permission:inventory.branch_transfer']);
        Route::post('/transfers/{transferId}/dispatch', [BranchTransferController::class, 'dispatch'])
            ->middleware(['idempotent', 'permission:inventory.branch_transfer,inventory.dispatch_outbound']);
        Route::post('/transfers/{transferId}/receive', [BranchTransferController::class, 'receive'])
            ->middleware(['idempotent', 'permission:inventory.branch_transfer,inventory.receive_stock']);

        // Sprint 3B: Outbound Delivery Orders & Sales Returns
        Route::middleware('permission:inventory.view,inventory.dispatch_outbound,inventory.receive_stock')->group(function (): void {
            Route::get('/delivery-orders', [DeliveryOrderController::class, 'index']);
            Route::get('/delivery-orders/export', [DeliveryOrderController::class, 'exportCsv']);
            Route::get('/delivery-orders/{deliveryOrderId}', [DeliveryOrderController::class, 'show'])->whereUuid('deliveryOrderId');
            Route::get('/delivery-orders/{deliveryOrderId}/pdf', [DeliveryOrderController::class, 'downloadPdf'])->whereUuid('deliveryOrderId');
        });
        Route::post('/delivery-orders', [DeliveryOrderController::class, 'dispatch'])
            ->middleware(['idempotent', 'permission:inventory.dispatch_outbound']);
        Route::patch('/delivery-orders/{deliveryOrderId}/logistics', [DeliveryOrderController::class, 'updateLogistics'])
            ->whereUuid('deliveryOrderId')
            ->middleware('permission:inventory.dispatch_outbound');
        Route::post('/delivery-orders/returns/{creditNoteId}/receive', [DeliveryOrderController::class, 'receiveReturn'])
            ->whereUuid('creditNoteId')
            ->middleware(['idempotent', 'permission:inventory.receive_stock']);
    });

// Sprint 3A: Purchasing Flow (Suppliers, Purchase Orders, Physical GRN, Supplier Bill Drafts)
Route::prefix('purchasing')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:purchasing.view,purchasing.create_po,purchasing.verify_3way,purchasing.pay_bill')->group(function (): void {
            Route::get('/suppliers', [SupplierController::class, 'index']);
            Route::get('/suppliers/export', [SupplierController::class, 'exportCsv']);
            Route::get('/suppliers/{supplierId}', [SupplierController::class, 'show'])->whereUuid('supplierId');
            Route::get('/suppliers/{supplierId}/credit-ledger', [SupplierCreditController::class, 'creditLedger'])->whereUuid('supplierId');
        });
        Route::middleware('permission:purchasing.create_po')->group(function (): void {
            Route::post('/suppliers', [SupplierController::class, 'store'])->middleware('idempotent');
            Route::patch('/suppliers/{supplierId}', [SupplierController::class, 'update'])->whereUuid('supplierId');
            Route::delete('/suppliers/{supplierId}', [SupplierController::class, 'destroy'])->whereUuid('supplierId');
            Route::post('/suppliers/{supplierId}/restore', [SupplierController::class, 'restore'])->whereUuid('supplierId')->middleware('idempotent');
        });

        Route::middleware('permission:purchasing.view,purchasing.create_po,purchasing.receive_grn,purchasing.verify_3way')->group(function (): void {
            Route::get('/orders', [PurchaseOrderController::class, 'index']);
            Route::get('/orders/export', [PurchaseOrderController::class, 'exportCsv']);
            Route::get('/orders/{poId}', [PurchaseOrderController::class, 'show'])->whereUuid('poId');
            Route::get('/orders/{poId}/pdf', [PurchaseOrderShareController::class, 'downloadPdf'])->whereUuid('poId');
        });
        Route::middleware('permission:purchasing.create_po')->group(function (): void {
            Route::post('/orders', [PurchaseOrderController::class, 'store'])->middleware('idempotent');
            Route::patch('/orders/{poId}', [PurchaseOrderController::class, 'update'])->whereUuid('poId');
            Route::post('/orders/{poId}/submit', [PurchaseOrderController::class, 'submit'])->whereUuid('poId')->middleware('idempotent');
            Route::post('/orders/{poId}/cancel', [PurchaseOrderController::class, 'cancel'])->whereUuid('poId')->middleware('idempotent');
            Route::post('/orders/{poId}/close', [PurchaseOrderController::class, 'close'])->whereUuid('poId')->middleware('idempotent');
            Route::post('/orders/{poId}/send-email', [PurchaseOrderShareController::class, 'sendEmail'])->whereUuid('poId')->middleware('idempotent');
            Route::post('/orders/{poId}/whatsapp-link', [PurchaseOrderShareController::class, 'createWhatsappLink'])->whereUuid('poId')->middleware('idempotent');
        });

        Route::middleware('permission:purchasing.receive_grn,purchasing.verify_3way,inventory.receive_stock,inventory.view')->group(function (): void {
            Route::get('/grn', [GrnController::class, 'index']);
            Route::get('/grn/export', [GrnController::class, 'exportCsv']);
            Route::get('/grn/{grnId}', [GrnController::class, 'show'])->whereUuid('grnId');
            Route::get('/grn/{grnId}/pdf', [GrnController::class, 'downloadPdf'])->whereUuid('grnId');
        });
        Route::middleware('permission:purchasing.receive_grn,inventory.receive_stock')->group(function (): void {
            Route::post('/grn', [GrnController::class, 'store'])->middleware('idempotent');
            Route::post('/grn/{grnId}/reverse', [GrnController::class, 'reverse'])->whereUuid('grnId')->middleware('idempotent');
        });

        Route::middleware('permission:purchasing.view,purchasing.create_po,purchasing.receive_grn,purchasing.verify_3way,finance.view,inventory.view')->group(function (): void {
            Route::get('/landed-costs', [LandedCostController::class, 'index']);
            Route::get('/landed-costs/{voucherId}', [LandedCostController::class, 'show'])->whereUuid('voucherId');
        });
        Route::middleware('permission:purchasing.create_po,purchasing.verify_3way,finance.journal_create')->group(function (): void {
            Route::post('/landed-costs', [LandedCostController::class, 'store'])->middleware('idempotent');
            Route::post('/landed-costs/{voucherId}/post', [LandedCostController::class, 'post'])->whereUuid('voucherId')->middleware('idempotent');
            Route::post('/landed-costs/{voucherId}/cancel', [LandedCostController::class, 'cancel'])->whereUuid('voucherId')->middleware('idempotent');
        });

        Route::middleware('permission:purchasing.view,purchasing.create_po,purchasing.verify_3way,purchasing.pay_bill')->group(function (): void {
            Route::get('/bills', [SupplierBillController::class, 'index']);
            Route::get('/bills/export', [SupplierBillController::class, 'exportCsv']);
            Route::get('/bills/{billId}', [SupplierBillController::class, 'show'])->whereUuid('billId');
            Route::get('/bills/{billId}/pdf', [SupplierBillDocumentController::class, 'downloadPdf'])->whereUuid('billId');
            Route::get('/bills/{billId}/attachment', [SupplierBillDocumentController::class, 'downloadAttachment'])->whereUuid('billId');
        });
        Route::middleware('permission:purchasing.create_po,finance.journal_create,purchasing.verify_3way,purchasing.pay_bill')->group(function (): void {
            Route::post('/bills/{billId}/attachment', [SupplierBillDocumentController::class, 'uploadAttachment'])->whereUuid('billId')->middleware('idempotent');
            Route::post('/bills', [SupplierBillController::class, 'store'])->middleware('idempotent');
            Route::patch('/bills/{billId}', [SupplierBillController::class, 'update'])->whereUuid('billId');
            Route::post('/bills/{billId}/submit', [SupplierBillController::class, 'submit'])->whereUuid('billId')->middleware('idempotent');
            Route::post('/bills/{billId}/cancel', [SupplierBillController::class, 'cancel'])->whereUuid('billId')->middleware('idempotent');
            Route::post('/bills/{billId}/apply-credit', [SupplierCreditController::class, 'applyToBill'])->whereUuid('billId')->middleware('idempotent');
        });
        Route::post('/bills/{billId}/capitalize-assets', [SupplierBillController::class, 'capitalizeAssets'])
            ->whereUuid('billId')
            ->middleware(['idempotent', 'permission:assets.manage,purchasing.create_po,purchasing.verify_3way']);

        Route::middleware('permission:purchasing.view,purchasing.create_po,purchasing.verify_3way,purchasing.pay_bill,finance.view,finance.pay_disbursement')->group(function (): void {
            Route::get('/payments', [ApPaymentController::class, 'index']);
            Route::get('/payments/export', [ApPaymentController::class, 'exportCsv']);
            Route::get('/payments/supplier-context', [ApPaymentController::class, 'supplierContext']);
            Route::get('/payments/{paymentId}', [ApPaymentController::class, 'show'])->whereUuid('paymentId');
            Route::get('/payments/{paymentId}/pdf', [ApPaymentController::class, 'downloadPdf'])->whereUuid('paymentId');
            Route::get('/payments/{paymentId}/payment-proof', [ApPaymentController::class, 'downloadPaymentProof'])->whereUuid('paymentId');
        });
        Route::post('/payments', [ApPaymentController::class, 'store'])
            ->middleware(['idempotent', 'permission:purchasing.pay_bill,finance.pay_disbursement,approvals.approve_level1']);

        Route::middleware('permission:purchasing.view,purchasing.create_po,purchasing.receive_grn,purchasing.verify_3way,finance.view')->group(function (): void {
            Route::get('/debit-notes', [DebitNoteController::class, 'index']);
            Route::get('/debit-notes/export', [DebitNoteController::class, 'exportCsv']);
            Route::get('/debit-notes/{dnId}', [DebitNoteController::class, 'show'])->whereUuid('dnId');
            Route::get('/debit-notes/{dnId}/pdf', [DebitNoteController::class, 'downloadPdf'])->whereUuid('dnId');
        });
        Route::middleware('permission:purchasing.create_po')->group(function (): void {
            Route::post('/debit-notes', [DebitNoteController::class, 'store'])->middleware('idempotent');
            Route::patch('/debit-notes/{dnId}', [DebitNoteController::class, 'update'])->whereUuid('dnId');
            Route::post('/debit-notes/{dnId}/submit', [DebitNoteController::class, 'submit'])->whereUuid('dnId')->middleware('idempotent');
            Route::post('/debit-notes/{dnId}/cancel', [DebitNoteController::class, 'cancel'])->whereUuid('dnId')->middleware('idempotent');
        });
        Route::post('/debit-notes/{dnId}/dispatch-return', [DebitNoteController::class, 'dispatchReturn'])
            ->whereUuid('dnId')
            ->middleware(['idempotent', 'permission:purchasing.receive_grn,inventory.receive_stock']);
        Route::post('/debit-notes/{dnId}/post', [DebitNoteController::class, 'postAdjustment'])
            ->whereUuid('dnId')
            ->middleware(['idempotent', 'permission:purchasing.verify_3way,finance.journal_create']);

        Route::middleware('permission:purchasing.view,purchasing.create_po,purchasing.receive_grn,purchasing.verify_3way')->group(function (): void {
            Route::get('/requisitions', [PurchaseRequisitionController::class, 'index']);
            Route::get('/requisitions/export', [PurchaseRequisitionController::class, 'exportCsv']);
            Route::get('/requisitions/{prId}', [PurchaseRequisitionController::class, 'show'])->whereUuid('prId');
            Route::get('/requisitions/{prId}/pdf', [PurchaseRequisitionController::class, 'downloadPdf'])->whereUuid('prId');
        });
        Route::middleware('permission:purchasing.create_po')->group(function (): void {
            Route::post('/requisitions', [PurchaseRequisitionController::class, 'store'])->middleware('idempotent');
            Route::patch('/requisitions/{prId}', [PurchaseRequisitionController::class, 'update'])->whereUuid('prId');
            Route::post('/requisitions/{prId}/submit', [PurchaseRequisitionController::class, 'submit'])->whereUuid('prId')->middleware('idempotent');
            Route::post('/requisitions/{prId}/cancel', [PurchaseRequisitionController::class, 'cancel'])->whereUuid('prId')->middleware('idempotent');
            Route::post('/requisitions/{prId}/convert-to-po', [PurchaseRequisitionController::class, 'convertToPo'])->whereUuid('prId')->middleware('idempotent');
        });

        Route::middleware('permission:purchasing.view,purchasing.create_po,purchasing.receive_grn,purchasing.verify_3way')->group(function (): void {
            Route::get('/rfqs', [PurchaseRfqController::class, 'index']);
            Route::get('/rfqs/export', [PurchaseRfqController::class, 'exportCsv']);
            Route::get('/rfqs/{rfqId}', [PurchaseRfqController::class, 'show'])->whereUuid('rfqId');
            Route::get('/rfqs/{rfqId}/pdf', [PurchaseRfqController::class, 'downloadPdf'])->whereUuid('rfqId');
        });
        Route::middleware('permission:purchasing.create_po')->group(function (): void {
            Route::post('/rfqs', [PurchaseRfqController::class, 'store'])->middleware('idempotent');
            Route::patch('/rfqs/{rfqId}', [PurchaseRfqController::class, 'update'])->whereUuid('rfqId');
            Route::post('/rfqs/{rfqId}/open', [PurchaseRfqController::class, 'open'])->whereUuid('rfqId')->middleware('idempotent');
            Route::post('/rfqs/{rfqId}/cancel', [PurchaseRfqController::class, 'cancel'])->whereUuid('rfqId')->middleware('idempotent');
            Route::post('/rfqs/{rfqId}/quotes', [PurchaseRfqController::class, 'recordQuote'])->whereUuid('rfqId')->middleware('idempotent');
            Route::post('/rfqs/{rfqId}/award', [PurchaseRfqController::class, 'award'])->whereUuid('rfqId')->middleware('idempotent');
        });

        // L2-PUR-02: Purchasing Withholding Taxes (PPh 23 / PPh 4(2) / PPh 22 & Bukti Potong)
        Route::middleware('permission:purchasing.view,purchasing.create_po,purchasing.verify_3way,purchasing.pay_bill,finance.view')->group(function (): void {
            Route::get('/withholding-taxes/mappings', [PurchasingWithholdingTaxController::class, 'mappings']);
            Route::get('/withholding-taxes/certificates', [PurchasingWithholdingTaxController::class, 'certificates']);
        });
        Route::middleware('permission:purchasing.create_po,purchasing.verify_3way,purchasing.pay_bill,finance.journal_create,finance.reconcile_bank')->group(function (): void {
            Route::post('/withholding-taxes/seed-defaults', [PurchasingWithholdingTaxController::class, 'seedDefaults'])->middleware('idempotent');
            Route::patch('/withholding-taxes/certificates/{certificateId}', [PurchasingWithholdingTaxController::class, 'updateCertificate'])->whereUuid('certificateId');
        });
    });

// Sprint 3B: B2B Sales (Customers, Quotations, Sales Orders, Invoices & AR Verification, Credit Notes)
Route::prefix('sales')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:sales.view,sales.create_order,sales.create_invoice,sales.verify_ar,finance.view')->group(function (): void {
            Route::get('/customers', [CustomerController::class, 'index']);
            Route::get('/customers/export', [CustomerController::class, 'exportCsv']);
            Route::get('/customers/location-names', [CustomerController::class, 'locationNames']);
            Route::get('/customers/{customerId}', [CustomerController::class, 'show'])->whereUuid('customerId');
            Route::get('/customers/{customerId}/credit-ledger', [CustomerCreditController::class, 'creditLedger'])->whereUuid('customerId');
            Route::get('/customers/{customerId}/refunds/{refundId}/payment-proof', [CustomerCreditController::class, 'downloadRefundPaymentProof'])->whereUuid('customerId')->whereUuid('refundId');
        });
        Route::middleware('permission:sales.create_order')->group(function (): void {
            Route::post('/customers', [CustomerController::class, 'store'])->middleware('idempotent');
            Route::patch('/customers/{customerId}', [CustomerController::class, 'update'])->whereUuid('customerId');
            Route::delete('/customers/{customerId}', [CustomerController::class, 'destroy'])->whereUuid('customerId');
            Route::post('/customers/{customerId}/restore', [CustomerController::class, 'restore'])->whereUuid('customerId')->middleware('idempotent');
        });
        Route::middleware('permission:sales.verify_ar,finance.pay_disbursement,sales.create_order')->group(function (): void {
            Route::post('/customers/{customerId}/refunds', [CustomerCreditController::class, 'requestRefund'])->whereUuid('customerId')->middleware('idempotent');
            Route::post('/customers/{customerId}/refunds/{refundId}/cancel', [CustomerCreditController::class, 'cancelRefund'])->whereUuid('customerId')->whereUuid('refundId')->middleware('idempotent');
        });

        Route::middleware('permission:sales.view,sales.create_order,sales.create_invoice')->group(function (): void {
            Route::get('/customer-groups', [CustomerGroupController::class, 'index']);
        });
        Route::middleware('permission:sales.create_order,sales.create_invoice')->group(function (): void {
            Route::post('/customer-groups', [CustomerGroupController::class, 'store'])->middleware('idempotent');
            Route::patch('/customer-groups/{groupId}', [CustomerGroupController::class, 'update'])->whereUuid('groupId');
            Route::delete('/customer-groups/{groupId}', [CustomerGroupController::class, 'destroy'])->whereUuid('groupId');
        });

        Route::middleware('permission:sales.view,sales.create_order,sales.create_invoice,pos.operate_register')->group(function (): void {
            Route::get('/price-lists', [PriceListController::class, 'index']);
            Route::get('/price-lists/{priceListId}', [PriceListController::class, 'show'])->whereUuid('priceListId');
            Route::post('/price-lists/resolve', [PriceListController::class, 'resolve']);
        });
        Route::middleware('permission:sales.create_order,sales.create_invoice')->group(function (): void {
            Route::post('/price-lists', [PriceListController::class, 'store'])->middleware('idempotent');
            Route::patch('/price-lists/{priceListId}', [PriceListController::class, 'update'])->whereUuid('priceListId');
            Route::delete('/price-lists/{priceListId}', [PriceListController::class, 'destroy'])->whereUuid('priceListId');
        });

        Route::middleware('permission:sales.view,sales.create_invoice,finance.view,finance.reconcile_bank')->group(function (): void {
            Route::get('/nsfp-allocations', [NsfpAllocationController::class, 'index']);
        });
        Route::middleware('permission:sales.export,finance.export,finance.view')->group(function (): void {
            Route::get('/nsfp-allocations/exports/efaktur-csv', [NsfpAllocationController::class, 'exportEfakturCsv']);
            Route::get('/nsfp-allocations/exports/coretax-xml', [NsfpAllocationController::class, 'exportCoretaxXml']);
        });
        Route::middleware('permission:sales.create_invoice,finance.reconcile_bank')->group(function (): void {
            Route::post('/nsfp-allocations', [NsfpAllocationController::class, 'store'])->middleware('idempotent');
            Route::patch('/nsfp-allocations/{allocationId}', [NsfpAllocationController::class, 'update'])->whereUuid('allocationId');
        });

        Route::middleware('permission:sales.view,sales.create_order')->group(function (): void {
            Route::get('/quotations', [SalesQuotationController::class, 'index']);
            Route::get('/quotations/export', [SalesQuotationController::class, 'exportCsv']);
            Route::get('/quotations/{quotationId}', [SalesQuotationController::class, 'show'])->whereUuid('quotationId');
            Route::get('/quotations/{quotationId}/pdf', [SalesQuotationController::class, 'downloadPdf'])->whereUuid('quotationId');
        });
        Route::middleware('permission:sales.create_order')->group(function (): void {
            Route::post('/quotations', [SalesQuotationController::class, 'store'])->middleware('idempotent');
            Route::patch('/quotations/{quotationId}', [SalesQuotationController::class, 'update'])->whereUuid('quotationId');
            Route::post('/quotations/{quotationId}/send-email', [SalesQuotationController::class, 'sendEmail'])->whereUuid('quotationId')->middleware('idempotent');
            Route::post('/quotations/{quotationId}/whatsapp-link', [SalesQuotationController::class, 'createWhatsappLink'])->whereUuid('quotationId')->middleware('idempotent');
            Route::post('/quotations/{quotationId}/convert', [SalesQuotationController::class, 'convert'])->whereUuid('quotationId')->middleware('idempotent');
            Route::post('/quotations/{quotationId}/cancel', [SalesQuotationController::class, 'cancel'])->whereUuid('quotationId')->middleware('idempotent');
        });

        Route::middleware('permission:sales.view,sales.create_order,sales.create_invoice,inventory.dispatch_outbound')->group(function (): void {
            Route::get('/orders', [SalesOrderController::class, 'index']);
            Route::get('/orders/export', [SalesOrderController::class, 'exportCsv']);
            Route::get('/orders/{soId}', [SalesOrderController::class, 'show'])->whereUuid('soId');
            Route::get('/orders/{soId}/pdf', [SalesOrderController::class, 'downloadPdf'])->whereUuid('soId');
        });
        Route::middleware('permission:sales.create_order')->group(function (): void {
            Route::post('/orders', [SalesOrderController::class, 'store'])->middleware('idempotent');
            Route::patch('/orders/{soId}', [SalesOrderController::class, 'update'])->whereUuid('soId');
            Route::post('/orders/{soId}/submit', [SalesOrderController::class, 'submit'])->whereUuid('soId')->middleware('idempotent');
            Route::post('/orders/{soId}/cancel', [SalesOrderController::class, 'cancel'])->whereUuid('soId')->middleware('idempotent');
        });

        Route::middleware('permission:sales.view,sales.create_order,sales.create_invoice,sales.verify_ar,finance.view,approvals.approve_level1')->group(function (): void {
            Route::get('/invoices', [SalesInvoiceController::class, 'index']);
            Route::get('/invoices/export', [SalesInvoiceController::class, 'exportCsv']);
            Route::get('/invoices/{invoiceId}', [SalesInvoiceController::class, 'show'])->whereUuid('invoiceId');
            Route::get('/invoices/{invoiceId}/ar-reference-context', [SalesInvoiceController::class, 'arReferenceContext'])->whereUuid('invoiceId');
            Route::get('/invoices/{invoiceId}/pdf', [SalesInvoiceController::class, 'downloadPdf'])->whereUuid('invoiceId');
        });
        Route::middleware('permission:sales.create_invoice,approvals.approve_level1')->group(function (): void {
            Route::post('/invoices', [SalesInvoiceController::class, 'store'])->middleware('idempotent');
            Route::post('/invoices/{invoiceId}/issue', [SalesInvoiceController::class, 'issue'])->whereUuid('invoiceId')->middleware('idempotent');
            Route::post('/invoices/{invoiceId}/cancel', [SalesInvoiceController::class, 'cancel'])->whereUuid('invoiceId')->middleware('idempotent');
        });
        Route::post('/invoices/{invoiceId}/verify-ar', [SalesInvoiceController::class, 'verifyAr'])
            ->whereUuid('invoiceId')
            ->middleware(['idempotent', 'permission:sales.verify_ar,approvals.approve_level1']);
        Route::post('/invoices/{invoiceId}/apply-credit', [CustomerCreditController::class, 'applyToInvoice'])
            ->whereUuid('invoiceId')
            ->middleware(['idempotent', 'permission:sales.verify_ar,finance.pay_disbursement,sales.create_invoice,approvals.approve_level1']);
        Route::post('/invoices/{invoiceId}/request-ar-verification', [SalesInvoiceController::class, 'requestArVerification'])
            ->whereUuid('invoiceId')
            ->middleware(['idempotent', 'permission:sales.create_invoice,sales.verify_ar,approvals.approve_level1']);
        Route::post('/invoices/{invoiceId}/allocate-nsfp', [NsfpAllocationController::class, 'allocateForInvoice'])
            ->whereUuid('invoiceId')
            ->middleware(['idempotent', 'permission:sales.create_invoice,finance.reconcile_bank']);

        Route::middleware('permission:sales.view,sales.create_order,sales.create_invoice,sales.verify_ar,finance.view')->group(function (): void {
            Route::get('/receipts', [CustomerReceiptController::class, 'index']);
            Route::get('/receipts/export', [CustomerReceiptController::class, 'exportCsv']);
            Route::get('/receipts/customer-context', [CustomerReceiptController::class, 'customerContext']);
            Route::get('/receipts/{receiptId}', [CustomerReceiptController::class, 'show'])->whereUuid('receiptId');
            Route::get('/receipts/{receiptId}/pdf', [CustomerReceiptController::class, 'downloadPdf'])->whereUuid('receiptId');
            Route::get('/receipts/{receiptId}/payment-proof', [CustomerReceiptController::class, 'downloadPaymentProof'])->whereUuid('receiptId');
        });
        Route::post('/receipts', [CustomerReceiptController::class, 'store'])
            ->middleware(['idempotent', 'permission:sales.verify_ar']);

        Route::middleware('permission:sales.view,sales.create_order,sales.create_invoice,sales.verify_ar,inventory.receive_stock,finance.view')->group(function (): void {
            Route::get('/credit-notes', [CreditNoteController::class, 'index']);
            Route::get('/credit-notes/export', [CreditNoteController::class, 'exportCsv']);
            Route::get('/credit-notes/{cnId}', [CreditNoteController::class, 'show'])->whereUuid('cnId');
            Route::get('/credit-notes/{cnId}/pdf', [CreditNoteController::class, 'downloadPdf'])->whereUuid('cnId');
        });
        Route::middleware('permission:sales.create_order')->group(function (): void {
            Route::post('/credit-notes', [CreditNoteController::class, 'store'])->middleware('idempotent');
            Route::patch('/credit-notes/{cnId}', [CreditNoteController::class, 'update'])->whereUuid('cnId');
            Route::post('/credit-notes/{cnId}/submit', [CreditNoteController::class, 'submit'])->whereUuid('cnId')->middleware('idempotent');
            Route::post('/credit-notes/{cnId}/cancel', [CreditNoteController::class, 'cancel'])->whereUuid('cnId')->middleware('idempotent');
        });
        Route::post('/credit-notes/{cnId}/post', [CreditNoteController::class, 'postReversal'])
            ->whereUuid('cnId')
            ->middleware(['idempotent', 'permission:sales.verify_ar,finance.journal_create,approvals.approve_level1']);
    });

// Sprint 3B: Core Finance & Accounting (AP 3-Way Match & Pay, COA & Opening Balances, GL, Cash/Bank & Recs, Reports, Periods, SPT, Shortage Claims)
Route::prefix('finance')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:finance.view,finance.export,finance.journal_create,purchasing.verify_3way,purchasing.pay_bill,finance.pay_disbursement')->group(function (): void {
            Route::get('/ap', [ApController::class, 'index']);
            Route::get('/ap/export', [ApController::class, 'exportCsv']);
            Route::get('/ap/{billId}', [ApController::class, 'show'])->whereUuid('billId');
            Route::get('/ap/{billId}/pdf', [ApController::class, 'pdf'])->whereUuid('billId');
        });
        Route::middleware('permission:purchasing.verify_3way,approvals.approve_level1')->group(function (): void {
            Route::post('/ap/{billId}/verify-3way', [ApController::class, 'verifyThreeWay'])->whereUuid('billId')->middleware('idempotent');
            Route::post('/ap/{billId}/escalate-verify', [ApController::class, 'escalateVerify'])->whereUuid('billId')->middleware('idempotent');
        });
        Route::middleware('permission:purchasing.pay_bill,finance.pay_disbursement,approvals.approve_level1')->group(function (): void {
            Route::post('/ap/{billId}/pay', [ApController::class, 'pay'])->whereUuid('billId')->middleware('idempotent');
            Route::post('/ap/{billId}/request-settlement', [ApController::class, 'requestSettlement'])->whereUuid('billId')->middleware('idempotent');
        });

        Route::middleware('permission:finance.view,finance.export,finance.journal_create')->group(function (): void {
            Route::get('/coa', [CoaController::class, 'index']);
            Route::get('/coa/export', [CoaController::class, 'exportCsv']);
            Route::get('/opening-balances', [CoaController::class, 'openingBalancesIndex']);
        });
        Route::middleware('permission:finance.journal_create,finance.period_lock')->group(function (): void {
            Route::post('/coa', [CoaController::class, 'store'])->middleware('idempotent');
            Route::patch('/coa/{accountId}', [CoaLifecycleController::class, 'update'])->whereUuid('accountId')->middleware('idempotent');
            Route::patch('/coa/{accountId}/status', [CoaLifecycleController::class, 'updateStatus'])->whereUuid('accountId')->middleware('idempotent');
            Route::delete('/coa/{accountId}', [CoaLifecycleController::class, 'destroy'])->whereUuid('accountId');
        });
        Route::post('/opening-balances', [CoaController::class, 'submitOpeningBalance'])
            ->middleware(['idempotent', 'permission:finance.journal_create,approvals.approve_level1']);

        Route::middleware('permission:finance.view,finance.export,finance.journal_create')->group(function (): void {
            Route::get('/journals', [JournalController::class, 'index']);
            Route::get('/journals/export', [JournalController::class, 'exportCsv']);
            Route::get('/journals/{journalId}', [JournalController::class, 'show'])->whereUuid('journalId');
            Route::get('/journals/{journalId}/pdf', [JournalController::class, 'pdf'])->whereUuid('journalId');
        });
        Route::middleware('permission:finance.journal_create,approvals.approve_level1')->group(function (): void {
            Route::post('/journals', [JournalController::class, 'store'])->middleware('idempotent');
            Route::post('/journals/{journalId}/reverse', [JournalController::class, 'reverse'])->whereUuid('journalId')->middleware('idempotent');
        });

        Route::middleware('permission:finance.view,finance.export,finance.reconcile_bank,finance.pay_disbursement,approvals.approve_level1')->group(function (): void {
            Route::get('/cash-bank', [CashBankController::class, 'index']);
            Route::get('/cash-bank/reconciliations/{recId}', [CashBankController::class, 'showReconciliation'])->whereUuid('recId');
            Route::get('/cash-bank/reconciliations/{recId}/pdf', [CashBankController::class, 'reconciliationPdf'])->whereUuid('recId');
        });
        Route::middleware('permission:finance.reconcile_bank,finance.journal_create,finance.pay_disbursement,approvals.approve_level1')->group(function (): void {
            Route::post('/cash-bank/accounts', [CashBankController::class, 'storeAccount'])->middleware('idempotent');
            Route::patch('/cash-bank/accounts/{accountId}', [CashBankController::class, 'updateAccount'])->whereUuid('accountId');
            Route::patch('/cash-bank/accounts/{accountId}/status', [CashBankController::class, 'updateAccountStatus'])->whereUuid('accountId');
            Route::post('/cash-bank/transfers', [CashBankController::class, 'transferFunds'])->middleware('idempotent');
            Route::post('/cash-bank/reconciliations', [CashBankController::class, 'storeReconciliation'])->middleware('idempotent');
            Route::post('/cash-bank/reconciliations/{recId}/match', [CashBankController::class, 'matchReconciliation'])->whereUuid('recId')->middleware('idempotent');
            Route::delete('/cash-bank/reconciliations/{recId}', [CashBankController::class, 'cancelReconciliation'])->whereUuid('recId');
        });

        Route::middleware('permission:finance.view,finance.export')->group(function (): void {
            Route::get('/reports/trial-balance', [FinancialReportController::class, 'trialBalance']);
            Route::get('/reports/trial-balance/pdf', [FinancialReportController::class, 'trialBalancePdf']);
            Route::get('/reports/trial-balance/csv', [FinancialReportController::class, 'trialBalanceCsv']);
            Route::get('/reports/profit-loss', [FinancialReportController::class, 'profitLoss']);
            Route::get('/reports/profit-loss/pdf', [FinancialReportController::class, 'profitLossPdf']);
            Route::get('/reports/profit-loss/csv', [FinancialReportController::class, 'profitLossCsv']);
            Route::get('/reports/balance-sheet', [FinancialReportController::class, 'balanceSheet']);
            Route::get('/reports/balance-sheet/pdf', [FinancialReportController::class, 'balanceSheetPdf']);
            Route::get('/reports/balance-sheet/csv', [FinancialReportController::class, 'balanceSheetCsv']);
            Route::get('/reports/cash-flow', [FinancialReportController::class, 'cashFlow']);
            Route::get('/reports/cash-flow/pdf', [FinancialReportController::class, 'cashFlowPdf']);
            Route::get('/reports/cash-flow/csv', [FinancialReportController::class, 'cashFlowCsv']);

            Route::get('/reports/account-ledger', [AccountLedgerController::class, 'index']);
            Route::get('/reports/account-ledger/csv', [AccountLedgerController::class, 'csv']);
            Route::get('/reports/account-ledger/pdf', [AccountLedgerController::class, 'pdf']);

            Route::get('/reports/ar-aging', [AgingReportController::class, 'arAging']);
            Route::get('/reports/ar-aging/csv', [AgingReportController::class, 'arAgingCsv']);
            Route::get('/reports/ar-aging/pdf', [AgingReportController::class, 'arAgingPdf']);
            Route::get('/reports/ap-aging', [AgingReportController::class, 'apAging']);
            Route::get('/reports/ap-aging/csv', [AgingReportController::class, 'apAgingCsv']);
            Route::get('/reports/ap-aging/pdf', [AgingReportController::class, 'apAgingPdf']);
        });

        Route::middleware('permission:finance.view,finance.period_lock,approvals.approve_level1')->group(function (): void {
            Route::get('/periods', [AccountingPeriodController::class, 'index']);
            Route::get('/periods/{periodId}', [AccountingPeriodController::class, 'show'])->whereUuid('periodId');
        });
        Route::middleware('permission:finance.period_lock,finance.journal_create,approvals.approve_level1')->group(function (): void {
            Route::post('/periods', [AccountingPeriodController::class, 'ensure']);
            Route::post('/periods/{periodId}/lock', [AccountingPeriodController::class, 'lock'])->whereUuid('periodId')->middleware('idempotent');
            Route::post('/periods/{periodId}/request-lock', [AccountingPeriodController::class, 'requestLock'])->whereUuid('periodId')->middleware('idempotent');
            Route::post('/periods/{periodId}/request-reopen', [AccountingPeriodController::class, 'requestReopen'])->whereUuid('periodId')->middleware('idempotent');
        });

        Route::middleware('permission:finance.view,finance.period_lock')->group(function (): void {
            Route::get('/year-end-closings', [FiscalYearClosingController::class, 'index']);
            Route::get('/year-end-closings/preview', [FiscalYearClosingController::class, 'preview']);
        });
        Route::middleware('permission:finance.period_lock,finance.journal_create')->group(function (): void {
            Route::post('/year-end-closings', [FiscalYearClosingController::class, 'execute'])->middleware('idempotent');
            Route::post('/year-end-closings/{closingId}/reverse', [FiscalYearClosingController::class, 'reverse'])->whereUuid('closingId')->middleware('idempotent');
        });

        Route::middleware('permission:finance.view,finance.export,finance.reconcile_bank,finance.journal_create')->group(function (): void {
            Route::get('/tax-amendments', [TaxAmendmentController::class, 'index']);
            Route::get('/tax-amendments/{recordId}', [TaxAmendmentController::class, 'show'])->whereUuid('recordId');
            Route::get('/tax-amendments/{recordId}/export', [TaxAmendmentController::class, 'exportCsv'])->whereUuid('recordId');
            Route::get('/tax-amendments/{recordId}/pdf', [TaxAmendmentController::class, 'pdf'])->whereUuid('recordId');
        });
        Route::middleware('permission:finance.reconcile_bank,finance.journal_create')->group(function (): void {
            Route::post('/tax-amendments', [TaxAmendmentController::class, 'store'])->middleware('idempotent');
            Route::patch('/tax-amendments/{recordId}', [TaxAmendmentController::class, 'update'])->whereUuid('recordId');
            Route::delete('/tax-amendments/{recordId}', [TaxAmendmentController::class, 'destroy'])->whereUuid('recordId');
            Route::post('/tax-amendments/{recordId}/file', [TaxAmendmentController::class, 'file'])->whereUuid('recordId')->middleware('idempotent');
        });

        Route::middleware('permission:finance.view,finance.export,finance.pay_disbursement,hr.payroll_verify,hr.payroll_draft,approvals.approve_level1')->group(function (): void {
            Route::get('/shortage-claims', [ShortageClaimController::class, 'index']);
            Route::get('/shortage-claims/export', [ShortageClaimController::class, 'exportCsv']);
            Route::get('/shortage-claims/{claimId}', [ShortageClaimController::class, 'show'])->whereUuid('claimId');
        });
        Route::post('/shortage-claims/{claimId}/cash-settlement', [ShortageClaimController::class, 'cashSettlement'])
            ->whereUuid('claimId')
            ->middleware(['idempotent', 'permission:finance.reconcile_bank,finance.journal_create,approvals.approve_level1']);
        Route::post('/shortage-claims/{claimId}/payroll-deduction', [ShortageClaimController::class, 'payrollDeduction'])
            ->whereUuid('claimId')
            ->middleware(['idempotent', 'permission:hr.payroll_draft,hr.payroll_verify,finance.journal_create']);
        Route::post('/shortage-claims/{claimId}/request-write-off', [ShortageClaimController::class, 'requestWriteOff'])
            ->whereUuid('claimId')
            ->middleware(['idempotent', 'permission:finance.journal_create,hr.payroll_draft,approvals.approve_level1']);

        // L2-FIN-01: Cost Centers, Profit Centers & Departments
        Route::middleware('permission:finance.view,finance.journal_create,sales.create_order,purchasing.create_po,hr.payroll_draft')->group(function (): void {
            Route::get('/cost-centers', [AnalyticDimensionController::class, 'listCostCenters']);
            Route::get('/departments', [AnalyticDimensionController::class, 'listDepartments']);
        });
        Route::middleware('permission:finance.journal_create,finance.period_lock')->group(function (): void {
            Route::post('/cost-centers', [AnalyticDimensionController::class, 'storeCostCenter'])->middleware('idempotent');
            Route::patch('/cost-centers/{costCenterId}', [AnalyticDimensionController::class, 'updateCostCenter'])->whereUuid('costCenterId');
            Route::delete('/cost-centers/{costCenterId}', [AnalyticDimensionController::class, 'deleteCostCenter'])->whereUuid('costCenterId');
            Route::post('/departments', [AnalyticDimensionController::class, 'storeDepartment'])->middleware('idempotent');
            Route::patch('/departments/{departmentId}', [AnalyticDimensionController::class, 'updateDepartment'])->whereUuid('departmentId');
            Route::delete('/departments/{departmentId}', [AnalyticDimensionController::class, 'deleteDepartment'])->whereUuid('departmentId');
        });

        // L2-FIN-02: Indonesian Tax Compliance Center (SPT PPN 1111, Coretax XML, e-Faktur CSV, e-Bupot, PPh 25 & Fiscal Recon)
        Route::prefix('tax-compliance')->group(function (): void {
            Route::middleware('permission:finance.view,finance.export,finance.reconcile_bank,finance.journal_create')->group(function (): void {
                Route::get('/overview', [TaxComplianceController::class, 'overview']);
                Route::get('/periods', [TaxComplianceController::class, 'listPeriods']);
                Route::get('/exports/efaktur-csv', [TaxComplianceController::class, 'exportEfakturCsv']);
                Route::get('/exports/coretax-xml', [TaxComplianceController::class, 'exportCoretaxXml']);
                Route::get('/mappings', [TaxComplianceController::class, 'listMappings']);
                Route::get('/ebupot', [TaxComplianceController::class, 'listEbupot']);
                Route::get('/ebupot/export-csv', [TaxComplianceController::class, 'exportEbupotCsv']);
                Route::get('/ebupot/export-xml', [TaxComplianceController::class, 'exportEbupotXml']);
                Route::get('/fiscal-reconciliation', [TaxComplianceController::class, 'fiscalReconciliation']);
                Route::get('/pph25-estimate', [TaxComplianceController::class, 'pph25Estimate']);
            });
            Route::middleware('permission:finance.reconcile_bank,finance.journal_create')->group(function (): void {
                Route::post('/periods/calculate', [TaxComplianceController::class, 'calculatePeriod'])->middleware('idempotent');
                Route::post('/periods/{periodId}/submit', [TaxComplianceController::class, 'submitPeriod'])->whereUuid('periodId')->middleware('idempotent');
                Route::post('/mappings', [TaxComplianceController::class, 'storeMapping'])->middleware('idempotent');
                Route::post('/mappings/seed-defaults', [TaxComplianceController::class, 'seedDefaultMappings'])->middleware('idempotent');
                Route::patch('/mappings/{mappingId}', [TaxComplianceController::class, 'updateMapping'])->whereUuid('mappingId');
                Route::delete('/mappings/{mappingId}', [TaxComplianceController::class, 'deleteMapping'])->whereUuid('mappingId');
                Route::post('/ebupot', [TaxComplianceController::class, 'storeEbupot'])->middleware('idempotent');
                Route::patch('/ebupot/{certificateId}', [TaxComplianceController::class, 'updateEbupot'])->whereUuid('certificateId');
                Route::post('/fiscal-reconciliation/items', [TaxComplianceController::class, 'storeFiscalReconciliationItem'])->middleware('idempotent');
                Route::delete('/fiscal-reconciliation/items/{itemId}', [TaxComplianceController::class, 'deleteFiscalReconciliationItem'])->whereUuid('itemId');
            });
        });
    });

// Sprint 6 Track A: Sales Channels / Omnichannel Sync Add-on (Tech 11)
Route::prefix('channels')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:sales_channels.view,sales_channels.manage,sales_channels.reconcile_settlement')->group(function (): void {
            Route::get('/overview', [SalesChannelController::class, 'overview']);
            Route::get('/orders', [SalesChannelController::class, 'orders']);
        });
        Route::middleware('permission:sales_channels.manage,sales_channels.reconcile_settlement')->group(function (): void {
            Route::post('/connections', [SalesChannelController::class, 'storeConnection'])->middleware('idempotent');
            Route::patch('/connections/{connectionId}', [SalesChannelController::class, 'updateConnection'])->whereUuid('connectionId');
            Route::post('/sku-mappings', [SalesChannelController::class, 'upsertSkuMapping'])->middleware('idempotent');
            Route::post('/orders/{orderId}/resolve-mapping', [SalesChannelController::class, 'resolveMapping'])->whereUuid('orderId')->middleware('idempotent');
        });
    });

// Sprint 7 Track A: BOM & Manufacturing Light Add-on
Route::prefix('manufacturing')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:manufacturing.view,manufacturing.create_wo')->group(function (): void {
            Route::get('/boms', [BomController::class, 'index']);
            Route::get('/work-orders', [WorkOrderController::class, 'index']);
            Route::get('/work-orders/{woId}', [WorkOrderController::class, 'show']);
        });
        Route::middleware('permission:manufacturing.create_wo')->group(function (): void {
            Route::post('/boms', [BomController::class, 'store'])->middleware('idempotent');
            Route::patch('/boms/{bomId}', [BomController::class, 'update']);
            Route::post('/work-orders', [WorkOrderController::class, 'store'])->middleware('idempotent');
            Route::post('/work-orders/{woId}/release', [WorkOrderController::class, 'release'])->middleware('idempotent');
            Route::post('/work-orders/{woId}/cancel', [WorkOrderController::class, 'cancel'])->middleware('idempotent');
            Route::post('/work-orders/{woId}/consume', [WorkOrderController::class, 'consume'])->middleware('idempotent');
            Route::post('/work-orders/{woId}/receive-output', [WorkOrderController::class, 'receiveOutput'])->middleware('idempotent');
        });
    });

// Sprint 7 Track B: CRM & Loyalty Add-on
Route::prefix('crm')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:crm.view,crm.manage')->group(function (): void {
            Route::get('/overview', [CrmActivityController::class, 'overview']);
            Route::get('/tiers', [CrmLoyaltyController::class, 'listTiers']);
            Route::get('/loyalty/accounts', [CrmLoyaltyController::class, 'listAccounts']);
            Route::get('/loyalty/ledger', [CrmLoyaltyController::class, 'listLedger']);
            Route::get('/vouchers', [CrmVoucherController::class, 'index']);
            Route::get('/activities', [CrmActivityController::class, 'index']);
        });
        Route::post('/vouchers/validate', [CrmVoucherController::class, 'validateCode'])
            ->middleware('permission:crm.view,crm.manage,pos.operate_register');
        Route::middleware('permission:crm.manage')->group(function (): void {
            Route::post('/tiers', [CrmLoyaltyController::class, 'storeTier'])->middleware('idempotent');
            Route::patch('/tiers/{tierId}', [CrmLoyaltyController::class, 'updateTier']);
            Route::post('/loyalty/mutate', [CrmLoyaltyController::class, 'mutatePoints'])->middleware('idempotent');
            Route::post('/vouchers', [CrmVoucherController::class, 'store'])->middleware('idempotent');
            Route::post('/vouchers/redeem', [CrmVoucherController::class, 'redeem'])->middleware('idempotent');
            Route::post('/activities', [CrmActivityController::class, 'store'])->middleware('idempotent');
        });
    });

// Sprint 7 Track C: Warehouse Advanced (Batch / Expiry / Bin) Add-on
Route::prefix('inventory/warehouse')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:inventory.view,inventory.manage_products,inventory.receive_stock,inventory.dispatch_outbound')->group(function (): void {
            Route::get('/overview', [WarehouseBinController::class, 'overview']);
            Route::get('/bins', [WarehouseBinController::class, 'index']);
            Route::get('/bins/export', [WarehouseBinController::class, 'exportCsv']);
            Route::get('/batches', [InventoryBatchController::class, 'index']);
            Route::get('/batches/export', [InventoryBatchController::class, 'exportBatchesCsv']);
            Route::get('/expiry-alerts', [InventoryBatchController::class, 'expiryAlerts']);
            Route::get('/expiry-alerts/export', [InventoryBatchController::class, 'exportExpiryAlertsCsv']);
            Route::get('/movements', [InventoryBatchController::class, 'movements']);
        });
        Route::middleware('permission:inventory.manage_products,inventory.receive_stock,inventory.dispatch_outbound,inventory.stock_opname')->group(function (): void {
            Route::post('/bins', [WarehouseBinController::class, 'store'])->middleware('idempotent');
            Route::patch('/bins/{binId}', [WarehouseBinController::class, 'update']);
            Route::post('/batches/receive', [InventoryBatchController::class, 'receive'])->middleware('idempotent');
            Route::post('/batches/allocate', [InventoryBatchController::class, 'allocate'])->middleware('idempotent');
            Route::post('/batches/{batchId}/transfer-bin', [InventoryBatchController::class, 'transferBin'])->middleware('idempotent');
            Route::patch('/batches/{batchId}/status', [InventoryBatchController::class, 'updateStatus']);
        });
    });

// Sprint 7 Track D: Multi-Currency & Inter-branch Consolidation Add-on
Route::prefix('finance/multi-currency')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:finance.view,finance.export,finance.journal_create,sales.create_order,purchasing.create_po')->group(function (): void {
            Route::get('/resolve-rate', [MultiCurrencyController::class, 'resolveRate']);
        });
        Route::middleware('permission:finance.view,finance.export,finance.journal_create')->group(function (): void {
            Route::get('/overview', [MultiCurrencyController::class, 'overview']);
            Route::get('/currencies', [MultiCurrencyController::class, 'listCurrencies']);
            Route::get('/exchange-rates', [MultiCurrencyController::class, 'listExchangeRates']);
            Route::get('/fx-transactions', [FxRevaluationController::class, 'listTransactions']);
            Route::get('/revaluations', [FxRevaluationController::class, 'listRevaluations']);
            Route::get('/consolidation', [MultiCurrencyController::class, 'consolidation']);
            Route::get('/consolidation/csv', [MultiCurrencyController::class, 'consolidationCsv']);
            Route::get('/consolidation/pdf', [MultiCurrencyController::class, 'consolidationPdf']);
        });
        Route::middleware('permission:finance.journal_create')->group(function (): void {
            Route::post('/currencies', [MultiCurrencyController::class, 'storeCurrency'])->middleware('idempotent');
            Route::patch('/currencies/{currencyId}', [MultiCurrencyController::class, 'updateCurrency'])->whereUuid('currencyId');
            Route::patch('/currencies/{currencyId}/status', [MultiCurrencyController::class, 'updateCurrencyStatus'])->whereUuid('currencyId');
            Route::post('/exchange-rates', [MultiCurrencyController::class, 'storeExchangeRate'])->middleware('idempotent');
            Route::post('/exchange-rates/sync-jisdor', [MultiCurrencyController::class, 'syncBiJisdor'])->middleware('idempotent');
            Route::patch('/exchange-rates/{rateId}', [MultiCurrencyController::class, 'updateExchangeRate'])->whereUuid('rateId');
            Route::delete('/exchange-rates/{rateId}', [MultiCurrencyController::class, 'deleteExchangeRate'])->whereUuid('rateId');
            Route::post('/fx-transactions', [FxRevaluationController::class, 'storeTransaction'])->middleware('idempotent');
            Route::post('/fx-transactions/{transactionId}/settle', [FxRevaluationController::class, 'settleTransaction'])->whereUuid('transactionId')->middleware('idempotent');
            Route::post('/revaluations/run', [FxRevaluationController::class, 'runRevaluation'])->middleware('idempotent');
        });
    });

// Sprint 8: Projects & Timesheets Add-on (Entitlement + Branch Scope + Period Lock + SoD)
Route::prefix('projects')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::get('/timesheets/summary', [ProjectTimesheetController::class, 'summary'])
            ->middleware('permission:projects.view,hr.view,hr.payroll_draft,finance.view');

        Route::get('/', [ProjectController::class, 'index'])
            ->middleware('permission:projects.view,projects.manage,sales.create_invoice,approvals.approve_level1,purchasing.view,purchasing.create_po,finance.view,finance.journal_create');

        Route::middleware('permission:projects.view,projects.manage,sales.create_invoice,approvals.approve_level1,finance.view')->group(function (): void {
            Route::get('/billing-queue', [ProjectMilestoneController::class, 'billingQueue']);
            Route::get('/timesheets', [ProjectTimesheetController::class, 'index']);
            Route::get('/{projectId}', [ProjectController::class, 'show'])->whereUuid('projectId');
            Route::get('/{projectId}/profitability', [ProjectController::class, 'profitability'])->whereUuid('projectId');
        });

        Route::middleware('permission:projects.manage,approvals.approve_level1')->group(function (): void {
            Route::post('/timesheets/{timesheetId}/decide', [ProjectTimesheetController::class, 'decide'])->whereUuid('timesheetId')->middleware('idempotent');
            Route::post('/{projectId}/milestones/{milestoneId}/decide-billing', [ProjectMilestoneController::class, 'decideBilling'])->whereUuid(['projectId', 'milestoneId'])->middleware('idempotent');
        });

        Route::post('/{projectId}/milestones/{milestoneId}/issue-invoice', [ProjectMilestoneController::class, 'issueInvoice'])
            ->whereUuid(['projectId', 'milestoneId'])
            ->middleware(['idempotent', 'permission:sales.create_invoice,projects.view,projects.manage']);

        Route::middleware('permission:projects.manage')->group(function (): void {
            Route::post('/timesheets', [ProjectTimesheetController::class, 'store'])->middleware('idempotent');
            Route::patch('/timesheets/{timesheetId}', [ProjectTimesheetController::class, 'update'])->whereUuid('timesheetId');
            Route::post('/timesheets/{timesheetId}/submit', [ProjectTimesheetController::class, 'submit'])->whereUuid('timesheetId')->middleware('idempotent');

            Route::post('/', [ProjectController::class, 'store'])->middleware('idempotent');
            Route::patch('/{projectId}', [ProjectController::class, 'update'])->whereUuid('projectId');
            Route::post('/{projectId}/members', [ProjectController::class, 'upsertMember'])->whereUuid('projectId')->middleware('idempotent');
            Route::delete('/{projectId}/members/{memberId}', [ProjectController::class, 'removeMember'])->whereUuid(['projectId', 'memberId']);
            Route::post('/{projectId}/close', [ProjectController::class, 'close'])->whereUuid('projectId')->middleware('idempotent');

            Route::post('/{projectId}/milestones', [ProjectMilestoneController::class, 'store'])->whereUuid('projectId')->middleware('idempotent');
            Route::patch('/{projectId}/milestones/{milestoneId}', [ProjectMilestoneController::class, 'update'])->whereUuid(['projectId', 'milestoneId']);
            Route::post('/{projectId}/milestones/{milestoneId}/deliverables', [ProjectMilestoneController::class, 'uploadDeliverable'])->whereUuid(['projectId', 'milestoneId'])->middleware('idempotent');
            Route::post('/{projectId}/milestones/{milestoneId}/request-billing', [ProjectMilestoneController::class, 'requestBilling'])->whereUuid(['projectId', 'milestoneId'])->middleware('idempotent');
        });
    });

// Sprint 8B: Asset & Maintenance Add-on (ASSET_MAINTENANCE: Register, Barcode Tag, Maintenance Approval, Straight-Line Depreciation, Multi-Stage Disposal)
Route::prefix('assets')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:assets.view,assets.manage,assets.verify_depreciation')->group(function (): void {
            Route::get('/maintenance/schedules', [AssetMaintenanceController::class, 'listSchedules']);
            Route::get('/maintenance/tickets', [AssetMaintenanceController::class, 'listTickets']);
            Route::get('/depreciation/preview', [AssetDepreciationController::class, 'preview']);
            Route::get('/depreciation/runs', [AssetDepreciationController::class, 'index']);
            Route::get('/fiscal/reconciliation', [FixedAssetController::class, 'fiscalReconciliation']);
            Route::get('/fiscal/reconciliation/export', [FixedAssetController::class, 'exportFiscalReconciliation']);
            Route::get('/disposals', [AssetDisposalController::class, 'index']);
            Route::get('/scan/{tagCode}', [FixedAssetController::class, 'scanByTag']);
            Route::get('/', [FixedAssetController::class, 'index']);
            Route::get('/{assetId}', [FixedAssetController::class, 'show'])->whereUuid('assetId');
            Route::get('/{assetId}/dual-book', [FixedAssetController::class, 'dualBook'])->whereUuid('assetId');
            Route::get('/{assetId}/tag', [FixedAssetController::class, 'tag'])->whereUuid('assetId');
        });

        Route::middleware('permission:assets.manage,assets.verify_depreciation,approvals.approve_level1')->group(function (): void {
            Route::post('/maintenance/tickets/{ticketId}/decide', [AssetMaintenanceController::class, 'decideTicket'])->whereUuid('ticketId')->middleware('idempotent');
            Route::post('/depreciation/runs', [AssetDepreciationController::class, 'store'])->middleware('idempotent');
            Route::post('/depreciation/runs/{runId}/verify', [AssetDepreciationController::class, 'verify'])->whereUuid('runId')->middleware('idempotent');
            Route::post('/depreciation/runs/{runId}/escalate', [AssetDepreciationController::class, 'escalate'])->whereUuid('runId')->middleware('idempotent');
            Route::post('/depreciation/runs/{runId}/decide', [AssetDepreciationController::class, 'decide'])->whereUuid('runId')->middleware('idempotent');
            Route::post('/disposals/{disposalId}/verify-book-value', [AssetDisposalController::class, 'verifyBookValue'])->whereUuid('disposalId')->middleware('idempotent');
            Route::post('/disposals/{disposalId}/decide', [AssetDisposalController::class, 'decide'])->whereUuid('disposalId')->middleware('idempotent');
        });

        Route::middleware('permission:assets.manage')->group(function (): void {
            Route::post('/maintenance/schedules', [AssetMaintenanceController::class, 'storeSchedule'])->middleware('idempotent');
            Route::patch('/maintenance/schedules/{scheduleId}', [AssetMaintenanceController::class, 'updateSchedule'])->whereUuid('scheduleId');
            Route::post('/maintenance/tickets', [AssetMaintenanceController::class, 'storeTicket'])->middleware('idempotent');
            Route::post('/maintenance/tickets/{ticketId}/submit', [AssetMaintenanceController::class, 'submitTicket'])->whereUuid('ticketId')->middleware('idempotent');
            Route::post('/maintenance/tickets/{ticketId}/complete', [AssetMaintenanceController::class, 'completeTicket'])->whereUuid('ticketId')->middleware('idempotent');
            Route::post('/maintenance/tickets/{ticketId}/cancel', [AssetMaintenanceController::class, 'cancelTicket'])->whereUuid('ticketId')->middleware('idempotent');
            Route::post('/disposals/{disposalId}/submit', [AssetDisposalController::class, 'submit'])->whereUuid('disposalId')->middleware('idempotent');
            Route::post('/', [FixedAssetController::class, 'store'])->middleware('idempotent');
            Route::patch('/{assetId}', [FixedAssetController::class, 'update'])->whereUuid('assetId');
            Route::post('/{assetId}/activate', [FixedAssetController::class, 'activate'])->whereUuid('assetId')->middleware('idempotent');
            Route::post('/{assetId}/dispose', [AssetDisposalController::class, 'dispose'])->whereUuid('assetId')->middleware('idempotent');
        });
    });

// Sprint 4: HR & Multi-Sub-Batch Payroll (RLS + Anti-Self-Action + PPh21/BPJS + PP36/2021 + Auditor Oversight)
Route::prefix('hr')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::get('/staff', [StaffController::class, 'index'])
            ->middleware('permission:hr.view,hr.manage_staff,hr.payroll_draft,hr.payroll_verify');
        Route::get('/attendance', [AttendanceController::class, 'index'])
            ->middleware('permission:hr.view,hr.manage_staff,hr.payroll_draft');
        Route::middleware('permission:hr.view,hr.manage_staff')->group(function (): void {
            Route::get('/shifts', [ShiftController::class, 'index']);
            Route::get('/leave', [LeaveController::class, 'index']);
        });

        Route::middleware('permission:hr.manage_staff')->group(function (): void {
            Route::post('/staff', [StaffController::class, 'store']);
            Route::patch('/staff/{employeeId}', [StaffController::class, 'update']);
            Route::post('/staff/{employeeId}/reset-credentials', [StaffController::class, 'resetCredentials']);
            Route::post('/attendance', [AttendanceController::class, 'store']);
            Route::post('/attendance/{attendanceId}/verify', [AttendanceController::class, 'verify']);
            Route::post('/shifts', [ShiftController::class, 'store']);
            Route::patch('/shifts/{shiftId}', [ShiftController::class, 'update']);
            Route::post('/leave', [LeaveController::class, 'store']);
            Route::post('/leave/{leaveId}/decide', [LeaveController::class, 'decide']);
        });

        Route::middleware('permission:hr.payroll_draft,hr.payroll_verify,hr.payroll_disburse,hr.manage_staff')->group(function (): void {
            Route::get('/payroll/batches', [PayrollController::class, 'index']);
            Route::get('/payroll/batches/{batchId}', [PayrollController::class, 'show']);
        });
        Route::middleware('permission:hr.payroll_draft,hr.manage_staff')->group(function (): void {
            Route::post('/payroll/batches', [PayrollController::class, 'store'])->middleware('idempotent');
            Route::post('/payroll/batches/{batchId}/submit', [PayrollController::class, 'submit']);
        });
        Route::post('/payroll/batches/{batchId}/verify', [PayrollController::class, 'verify'])
            ->middleware(['idempotent', 'permission:hr.payroll_verify']);
        Route::middleware('permission:hr.payroll_disburse,hr.payroll_verify')->group(function (): void {
            Route::post('/payroll/batches/{batchId}/disburse', [PayrollController::class, 'disburse'])->middleware('idempotent');
            Route::post('/payroll/batches/{batchId}/retry-failed-payouts', [PayrollController::class, 'retryFailedPayouts'])->middleware('idempotent');
            Route::post('/payroll/batches/{batchId}/bank-transfer/confirm', [PayrollController::class, 'confirmBankTransfer'])->middleware('idempotent');
        });
        Route::get('/payroll/batches/{batchId}/bank-export', [PayrollController::class, 'exportBankFile'])
            ->middleware('permission:hr.payroll_disburse,hr.payroll_verify,hr.export');
        Route::get('/payroll/batches/{batchId}/items/{itemId}/payslip', [PayrollController::class, 'downloadPayslip'])
            ->middleware(['throttle:payslip-download', 'permission:hr.view,hr.payroll_draft,hr.payroll_verify,hr.payroll_disburse,hr.manage_staff,hr.export']);
        Route::post('/payroll/batches/{batchId}/payslips/distribute', [PayrollController::class, 'distributePayslips'])
            ->middleware(['idempotent', 'permission:hr.payroll_disburse,hr.payroll_draft,hr.payroll_verify,hr.manage_staff']);
        Route::get('/payroll/batches/{batchId}/payslips/distributions', [PayrollController::class, 'listPayslipDistributions'])
            ->middleware('permission:hr.payroll_draft,hr.payroll_verify,hr.payroll_disburse,hr.manage_staff,hr.view');

        // L2-HR-01, L2-HR-02, L2-HR-05: Statutory BPJS Config, THR Preview, and SIPP / e-Dabu / 1721-A1 / Coretax e-Bupot 21 Exports
        Route::get('/payroll/statutory-config', [PayrollStatutoryController::class, 'showConfig'])
            ->middleware('permission:hr.view,hr.manage_staff,hr.payroll_draft,hr.payroll_verify,hr.payroll_disburse');
        Route::put('/payroll/statutory-config', [PayrollStatutoryController::class, 'updateConfig'])
            ->middleware(['idempotent', 'permission:hr.manage_staff,hr.payroll_draft']);
        Route::get('/payroll/thr-preview', [PayrollStatutoryController::class, 'thrPreview'])
            ->middleware('permission:hr.payroll_draft,hr.manage_staff');

        Route::middleware('permission:hr.export,hr.payroll_draft,hr.payroll_verify,hr.payroll_disburse')->group(function (): void {
            Route::get('/payroll/exports/sipp', [PayrollStatutoryController::class, 'exportSipp']);
            Route::get('/payroll/exports/edabu', [PayrollStatutoryController::class, 'exportEdabu']);
            Route::get('/payroll/exports/1721-a1', [PayrollStatutoryController::class, 'export1721A1']);
            Route::get('/payroll/exports/coretax-ebupot21', [PayrollStatutoryController::class, 'exportCoretaxEbupot21']);
        });
    });

// Sprint 2A: Self-Service Profile > Security (All authenticated ERP roles)
Route::prefix('profile/security')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::patch('/name', [ProfileSecurityController::class, 'updateName']);
        Route::patch('/contact', [ProfileSecurityController::class, 'updateContact']);
        Route::post('/avatar', [ProfileSecurityController::class, 'updateAvatar']);
        Route::delete('/avatar', [ProfileSecurityController::class, 'deleteAvatar']);
        Route::post('/password', [ProfileSecurityController::class, 'updatePassword']);
        Route::post('/pos-pin', [ProfileSecurityController::class, 'updatePosPin']);
        Route::post('/online-pin', [ProfileSecurityController::class, 'updateOnlinePin']);
        Route::post('/signature', [ProfileSecurityController::class, 'updateSignature']);
        Route::delete('/signature', [ProfileSecurityController::class, 'deleteSignature']);
        Route::put('/quick-nav', [ProfileSecurityController::class, 'updateQuickNav']);
        Route::delete('/quick-nav', [ProfileSecurityController::class, 'resetQuickNav']);
        Route::post('/mfa/setup', [ProfileSecurityController::class, 'setupMfa']);
        Route::post('/mfa/enable', [ProfileSecurityController::class, 'enableMfa']);
        Route::post('/mfa/reset', [ProfileSecurityController::class, 'resetMfa']);
    });

// Sprint 5: POS Terminal, Offline Sync Engine, Dynamic QRIS & ERP Resolution Center
Route::post('/pos/auth/exchange-handoff', [PosTerminalController::class, 'exchangeHandoff'])
    ->middleware(['throttle:auth-strict', 'throttle:auth-handoff']);

Route::prefix('pos')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::middleware('permission:pos.view_reports,pos.manage_shifts,pos.reconcile_quarantine,pos.operate_register')->group(function (): void {
            Route::get('/devices', [PosDeviceController::class, 'index']);
            Route::get('/bootstrap', [PosTerminalController::class, 'bootstrap']);
            Route::get('/shifts', [PosShiftController::class, 'index']);
            Route::get('/sync/inbox', [PosSyncController::class, 'inbox']);
            Route::get('/sync/batch/{batchId}', [PosSyncController::class, 'batchStatus']);
            Route::get('/orders', [PosOrderAndCheckoutController::class, 'index']);
            Route::get('/checkout-intents/{intentId}', [PosOrderAndCheckoutController::class, 'checkIntentStatus']);
            Route::get('/refunds', [PosOrderAndCheckoutController::class, 'listRefunds']);
        });
        Route::get('/crm/customers', [PosTerminalController::class, 'lookupCustomers'])
            ->middleware('permission:pos.operate_register,crm.view,pos.manage_shifts');
        Route::post('/prices/resolve', [PriceListController::class, 'resolve'])
            ->middleware('permission:pos.operate_register,sales.view');

        // Payment Channels & Settlement Reconciliation (L2-POSBO-01)
        Route::get('/payment-channels', [PosPaymentChannelController::class, 'index'])
            ->middleware('permission:pos.view_reports,pos.manage_shifts,pos.operate_register,finance.view,finance.reconcile_bank');
        Route::middleware('permission:pos.manage_shifts,finance.reconcile_bank,finance.journal_create')->group(function (): void {
            Route::post('/payment-channels', [PosPaymentChannelController::class, 'store'])->middleware('idempotent');
            Route::patch('/payment-channels/{channelId}', [PosPaymentChannelController::class, 'update'])->whereUuid('channelId');
            Route::post('/settlement-batches', [PosSettlementController::class, 'store'])->middleware('idempotent');
        });
        Route::get('/settlement-batches', [PosSettlementController::class, 'index'])
            ->middleware('permission:pos.view_reports,pos.manage_shifts,finance.view,finance.reconcile_bank');
        Route::post('/settlement-batches/{batchId}/post', [PosSettlementController::class, 'post'])
            ->whereUuid('batchId')
            ->middleware(['idempotent', 'permission:pos.manage_shifts,finance.reconcile_bank,finance.journal_create,approvals.approve_level1']);

        // Device Pairing, Sandbox Provisioning, EOEK Rotation & Force Decommission
        Route::middleware('permission:pos.manage_shifts,pos.operate_register')->group(function (): void {
            Route::post('/devices/pair', [PosDeviceController::class, 'pair']);
            Route::post('/devices/sandbox', [PosDeviceController::class, 'provisionSandbox']);
            Route::post('/devices/{deviceId}/rotate-eoek', [PosDeviceController::class, 'rotateEoek']);
            Route::post('/devices/{deviceId}/force-decommission', [PosDeviceController::class, 'forceDecommission'])->middleware('idempotent');
            Route::post('/devices/{deviceId}/force-close-shift', [PosShiftController::class, 'forceCloseByDevice'])->middleware('idempotent');
        });

        // Terminal Heartbeat, Shifts, Sync & Checkout
        Route::post('/heartbeat', [PosTerminalController::class, 'heartbeat'])
            ->middleware('permission:pos.operate_register,pos.manage_shifts,pos.view_reports');
        Route::middleware('permission:pos.operate_register,pos.manage_shifts')->group(function (): void {
            Route::post('/shifts/open', [PosShiftController::class, 'open'])->middleware('idempotent');
            Route::post('/shifts/{shiftId}/cash-movement', [PosShiftController::class, 'cashMovement'])->middleware('idempotent');
            Route::post('/shifts/{shiftId}/close', [PosShiftController::class, 'close'])->middleware('idempotent');
            Route::post('/sync', [PosSyncController::class, 'sync']);
            Route::post('/checkout-intents/qris', [PosOrderAndCheckoutController::class, 'createQrisIntent'])->middleware('idempotent');
            Route::post('/orders/{orderId}/void', [PosOrderAndCheckoutController::class, 'voidOrder'])->middleware('idempotent');
        });
        Route::post('/refunds', [PosOrderAndCheckoutController::class, 'submitRefund'])
            ->middleware(['idempotent', 'permission:pos.operate_register,pos.manage_shifts,sales.create_order']);

        // Anomaly Audits, Concurrent Opname Reviews, Backup Import & Quarantine Reconciliation
        Route::middleware('permission:pos.view_reports,pos.manage_shifts,pos.reconcile_quarantine,inventory.view,inventory.reconcile_offline')->group(function (): void {
            Route::get('/anomalies', [PosResolutionController::class, 'listAnomalies']);
            Route::get('/opname-reviews', [PosResolutionController::class, 'listOpnameReviews']);
            Route::get('/quarantined-batches', [PosResolutionController::class, 'listQuarantinedBatches']);
        });
        Route::middleware('permission:pos.manage_shifts,pos.reconcile_quarantine,inventory.manage_products,inventory.reconcile_offline,inventory.stock_opname,approvals.approve_level1')->group(function (): void {
            Route::post('/sync/failed-items/{itemId}/resolve', [PosResolutionController::class, 'resolveFailedItem'])->middleware('idempotent');
            Route::post('/anomalies/{auditId}/resolve', [PosResolutionController::class, 'resolveAnomaly'])->middleware('idempotent');
            Route::post('/opname-reviews/{reviewId}/resolve', [PosResolutionController::class, 'resolveOpnameReview'])->middleware('idempotent');
            Route::post('/import-backup', [PosResolutionController::class, 'importBackup'])->middleware('idempotent');
            Route::post('/quarantined-batches/{batchId}/reconcile', [PosResolutionController::class, 'reconcileQuarantinedBatch'])->middleware('idempotent');
        });
    });

// Path 3: Isolated Super Admin Platform Console (admin.japra.com ONLY)
Route::prefix('platform')
    ->middleware(['platform.host'])
    ->group(function (): void {
        Route::prefix('auth')->group(function (): void {
            Route::middleware(['throttle:auth-strict'])->group(function (): void {
                Route::post('/login', [PlatformAuthController::class, 'login'])
                    ->middleware(['turnstile']);
                Route::post('/mfa/verify', [PlatformAuthController::class, 'verifyMfa'])
                    ->middleware(['throttle:auth-mfa']);
                Route::post('/mfa/activate', [PlatformAuthController::class, 'activateMfa'])
                    ->middleware(['throttle:auth-mfa']);
            });

            Route::middleware(['platform.auth'])->group(function (): void {
                Route::get('/me', [PlatformAuthController::class, 'me']);
                Route::post('/logout', [PlatformAuthController::class, 'logout']);
                Route::post('/mfa/recovery-codes/regenerate', [PlatformAuthController::class, 'regenerateRecoveryCodes']);
            });
        });

        Route::middleware(['platform.auth'])->group(function (): void {
            // 1. Tenants (Directory, Demo Leads, Recovery Queue)
            Route::get('/tenants', [PlatformTenantController::class, 'index'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING,COMPLIANCE_OFFICER,PLATFORM_SUPPORT');
            Route::patch('/tenants/{tenantId}', [PlatformTenantController::class, 'update'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');
            Route::get('/demo-leads', [PlatformTenantController::class, 'listDemoLeads'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');
            Route::patch('/demo-leads/{leadId}', [PlatformTenantController::class, 'updateDemoLead'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');
            Route::get('/recovery-requests', [PlatformTenantController::class, 'listRecoveryRequests'])
                ->middleware('platform.role:SUPER_ADMIN,COMPLIANCE_OFFICER');
            Route::post('/recovery-requests', [PlatformTenantController::class, 'createRecoveryRequest'])
                ->middleware('platform.role:SUPER_ADMIN,COMPLIANCE_OFFICER');
            Route::post('/recovery-requests/{requestId}/decide', [PlatformTenantController::class, 'decideRecoveryRequest'])
                ->middleware('platform.role:SUPER_ADMIN,COMPLIANCE_OFFICER');

            // 2. Plans & Pricing
            Route::get('/plans', [PlatformPlanController::class, 'index'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING,COMPLIANCE_OFFICER,PLATFORM_SUPPORT');
            Route::post('/plans', [PlatformPlanController::class, 'store'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');
            Route::patch('/plans/{planId}', [PlatformPlanController::class, 'update'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');

            // 3. Subscriptions & Invoices + Purge Monitor
            Route::get('/subscriptions/invoices', [PlatformSubscriptionController::class, 'index'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING,COMPLIANCE_OFFICER');
            Route::post('/subscriptions/invoices', [PlatformSubscriptionController::class, 'store'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');
            Route::patch('/subscriptions/invoices/{invoiceId}', [PlatformSubscriptionController::class, 'update'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');

            // 4. Module Catalog & Tenant Entitlements
            Route::get('/modules', [PlatformModuleController::class, 'index'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING,COMPLIANCE_OFFICER,PLATFORM_SUPPORT');
            Route::post('/modules', [PlatformModuleController::class, 'store'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');
            Route::patch('/modules/{moduleId}', [PlatformModuleController::class, 'update'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');
            Route::post('/tenants/{tenantId}/modules', [PlatformModuleController::class, 'upsertTenantEntitlement'])
                ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');

            // 5. Compliance & Audits
            Route::prefix('compliance')->group(function (): void {
                Route::get('/period-reopens', [PlatformComplianceController::class, 'listPeriodReopens'])
                    ->middleware('platform.role:SUPER_ADMIN,COMPLIANCE_OFFICER');
                Route::post('/period-reopens/{periodId}/decide', [PlatformComplianceController::class, 'decidePeriodReopen'])
                    ->middleware('platform.role:SUPER_ADMIN,COMPLIANCE_OFFICER');
            });

            // 6. Support & Read-Only Impersonate (60-minute Handoff)
            Route::prefix('support')->middleware('platform.role:SUPER_ADMIN,PLATFORM_SUPPORT')->group(function (): void {
                Route::get('/sessions', [PlatformSupportController::class, 'index']);
                Route::post('/sessions', [PlatformSupportController::class, 'store']);
                Route::post('/sessions/{sessionId}/handoff', [PlatformSupportController::class, 'issueHandoff']);
                Route::post('/sessions/{sessionId}/revoke', [PlatformSupportController::class, 'revoke']);
            });

            // 7. Public Website CMS (Option B — pgsql_platform_cms ONLY)
            Route::prefix('public-site')->middleware('platform.role:SUPER_ADMIN,CONTENT_EDITOR')->group(function (): void {
                Route::get('/', [PlatformPublicSiteController::class, 'index']);
                Route::put('/{sectionKey}/draft', [PlatformPublicSiteController::class, 'saveDraft']);
                Route::post('/{sectionKey}/publish', [PlatformPublicSiteController::class, 'publish']);
            });

            // 8. Platform System (Health, Audit Trail, System Holidays, Platform Admins)
            Route::prefix('system')->group(function (): void {
                Route::get('/health', [PlatformSystemController::class, 'health'])
                    ->middleware('platform.role:SUPER_ADMIN,PLATFORM_SUPPORT');
                Route::get('/audit-logs', [PlatformSystemController::class, 'auditLogs'])
                    ->middleware('platform.role:SUPER_ADMIN,COMPLIANCE_OFFICER');
                Route::get('/holidays', [PlatformSystemController::class, 'listHolidays'])
                    ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING,COMPLIANCE_OFFICER,PLATFORM_SUPPORT');
                Route::post('/holidays', [PlatformSystemController::class, 'createHoliday'])
                    ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');
                Route::delete('/holidays/{holidayId}', [PlatformSystemController::class, 'deleteHoliday'])
                    ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING');
                Route::get('/admins', [PlatformSystemController::class, 'listAdmins'])
                    ->middleware('platform.role:SUPER_ADMIN');
                Route::post('/admins', [PlatformSystemController::class, 'createAdmin'])
                    ->middleware('platform.role:SUPER_ADMIN');
                Route::patch('/admins/{adminId}', [PlatformSystemController::class, 'updateAdmin'])
                    ->middleware('platform.role:SUPER_ADMIN');
                Route::get('/queue', [PlatformQueueOpsController::class, 'overview'])
                    ->middleware('platform.role:SUPER_ADMIN,OPS_BILLING,PLATFORM_SUPPORT');
                Route::post('/queue/failed-jobs/retry', [PlatformQueueOpsController::class, 'retryFailedJobs'])
                    ->middleware(['platform.role:SUPER_ADMIN,OPS_BILLING', 'idempotent']);
                Route::post('/queue/failed-jobs/forget', [PlatformQueueOpsController::class, 'forgetFailedJobs'])
                    ->middleware(['platform.role:SUPER_ADMIN', 'idempotent']);
                Route::post('/queue/webhooks/replay', [PlatformQueueOpsController::class, 'replayWebhooks'])
                    ->middleware(['platform.role:SUPER_ADMIN,OPS_BILLING', 'idempotent']);
            });
        });
    });
