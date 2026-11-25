<?php

declare(strict_types=1);

use App\Http\Controllers\Approvals\ApprovalController;
use App\Http\Controllers\Auth\PlatformAuthController;
use App\Http\Controllers\Auth\TenantAuthController;
use App\Http\Controllers\Dashboard\DashboardController;
use App\Http\Controllers\Onboarding\OnboardingController;
use App\Http\Controllers\Profile\ProfileSecurityController;
use App\Http\Controllers\Workspace\ActivityLogController;
use App\Http\Controllers\Workspace\BranchController;
use App\Http\Controllers\Workspace\BusinessUnitController;
use App\Http\Controllers\Workspace\ControlsController;
use App\Http\Controllers\Workspace\DeputyController;
use App\Http\Controllers\Workspace\MemberController;
use App\Http\Controllers\Workspace\RoleController;
use Illuminate\Support\Facades\Route;

// Public health probe
Route::get('/health', static fn () => response()->json([
    'status' => 'ok',
    'service' => 'japra-erp-api',
    'timestamp' => now()->toIso8601String(),
]));

// Path 1 & Path 2: Tenant Portal Authentication (app.japra.com)
Route::prefix('auth')->group(function (): void {
    Route::post('/signup', [TenantAuthController::class, 'signup']);
    Route::post('/exchange-handoff', [TenantAuthController::class, 'exchangeHandoff']);
    Route::post('/login/email', [TenantAuthController::class, 'loginEmail']);
    Route::post('/login/staff', [TenantAuthController::class, 'loginStaff']);
    Route::post('/mfa/verify', [TenantAuthController::class, 'verifyMfa']);
    Route::post('/mfa/activate', [TenantAuthController::class, 'activateMfa']);
    Route::post('/mfa/skip-trial', [TenantAuthController::class, 'skipTrialMfa']);
    Route::post('/forgot-password', [TenantAuthController::class, 'forgotPassword']);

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
        Route::get('/units', [BusinessUnitController::class, 'index']);
        Route::post('/units', [BusinessUnitController::class, 'store']);
        Route::patch('/units/{unitId}', [BusinessUnitController::class, 'update']);
        Route::post('/branches', [BranchController::class, 'store']);
        Route::patch('/branches/{branchId}', [BranchController::class, 'update']);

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
    });

// Sprint 2B: Role-Aware Dashboard Summary (Replica analytics + Primary realtime approval badges)
Route::prefix('dashboard')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::get('/summary', [DashboardController::class, 'summary']);
    });

// Sprint 2B: Multi-Tier Approval Inbox (Primary Read #[RequiresPrimaryRead] + SoD & Deputy COI Enforcement)
Route::prefix('approvals')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::get('/', [ApprovalController::class, 'index']);
        Route::post('/submit', [ApprovalController::class, 'submit']);
        Route::post('/bulk-approve', [ApprovalController::class, 'bulkApprove']);
        Route::post('/{approvalId}/approve', [ApprovalController::class, 'approve']);
        Route::post('/{approvalId}/reject', [ApprovalController::class, 'reject']);
        Route::post('/{approvalId}/request-changes', [ApprovalController::class, 'requestChanges']);
        Route::post('/{approvalId}/resubmit', [ApprovalController::class, 'resubmit']);
    });

// Sprint 2A: Self-Service Profile > Security (All authenticated ERP roles)
Route::prefix('profile/security')
    ->middleware(['auth:sanctum,web', 'tenant.scope', 'workspace.status'])
    ->group(function (): void {
        Route::post('/password', [ProfileSecurityController::class, 'updatePassword']);
        Route::post('/pos-pin', [ProfileSecurityController::class, 'updatePosPin']);
        Route::post('/online-pin', [ProfileSecurityController::class, 'updateOnlinePin']);
        Route::post('/mfa/setup', [ProfileSecurityController::class, 'setupMfa']);
        Route::post('/mfa/enable', [ProfileSecurityController::class, 'enableMfa']);
    });

// Path 3: Isolated Super Admin Platform Console (admin.japra.com ONLY)
Route::prefix('platform/auth')
    ->middleware(['platform.host'])
    ->group(function (): void {
        Route::post('/login', [PlatformAuthController::class, 'login']);
        Route::post('/mfa/verify', [PlatformAuthController::class, 'verifyMfa']);

        Route::middleware(['platform.auth'])->group(function (): void {
            Route::get('/me', [PlatformAuthController::class, 'me']);
            Route::post('/logout', [PlatformAuthController::class, 'logout']);
        });
    });

