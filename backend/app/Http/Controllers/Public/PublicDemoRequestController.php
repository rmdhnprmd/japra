<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Public Demo Lead Capture endpoint (L2-PUB-01).
 * Protected by VerifyTurnstile + Redis throttle:tier0-public-demo and persisted to demo_requests.
 */
final class PublicDemoRequestController extends Controller
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function store(Request $request): JsonResponse
    {
        $normalized = [
            'full_name' => $request->input('full_name'),
            'company_name' => $request->input('company_name'),
            'work_email' => $request->input('work_email', $request->input('email')),
            'phone_number' => $request->input('phone_number', $request->input('whatsapp')),
            'branch_count_range' => $request->input('branch_count_range', $request->input('branch_count_tier')),
            'plan_interest' => $request->input('plan_interest'),
            'notes' => $request->input('notes', $request->input('primary_need')),
        ];

        $validated = validator($normalized, [
            'full_name' => ['required', 'string', 'min:2', 'max:150'],
            'company_name' => ['required', 'string', 'min:2', 'max:200'],
            'work_email' => ['required', 'email', 'max:255'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'branch_count_range' => ['nullable', 'string', 'max:40'],
            'plan_interest' => ['nullable', 'string', 'max:40'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ])->validate();

        $id = Uuid::v7()->toRfc4122();
        $now = now();
        $workEmail = strtolower(trim((string) $validated['work_email']));
        $planInterest = isset($validated['plan_interest']) && trim((string) $validated['plan_interest']) !== ''
            ? strtoupper(trim((string) $validated['plan_interest']))
            : null;
        $phoneNumber = isset($validated['phone_number']) && trim((string) $validated['phone_number']) !== ''
            ? trim((string) $validated['phone_number'])
            : null;
        $branchRange = isset($validated['branch_count_range']) && trim((string) $validated['branch_count_range']) !== ''
            ? trim((string) $validated['branch_count_range'])
            : null;
        $notes = isset($validated['notes']) && trim((string) $validated['notes']) !== ''
            ? trim((string) $validated['notes'])
            : null;

        DB::connection('pgsql_write')->table('demo_requests')->insert([
            'id' => $id,
            'full_name' => trim((string) $validated['full_name']),
            'work_email' => $workEmail,
            'company_name' => trim((string) $validated['company_name']),
            'phone_number' => $phoneNumber,
            'plan_interest' => $planInterest,
            'branch_count_range' => $branchRange,
            'notes' => $notes,
            'status' => 'NEW',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->auditLogger->logPlatformEvent(
            platformUserId: null,
            action: 'PUBLIC_DEMO_REQUEST_SUBMITTED',
            targetType: 'demo_request',
            targetId: $id,
            auditMetadata: [
                'plan_interest' => $planInterest,
                'branch_count_range' => $branchRange,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'received',
            'demo_request' => [
                'id' => $id,
                'full_name' => trim((string) $validated['full_name']),
                'work_email' => $workEmail,
                'company_name' => trim((string) $validated['company_name']),
                'phone_number' => $phoneNumber,
                'plan_interest' => $planInterest,
                'branch_count_range' => $branchRange,
                'status' => 'NEW',
                'created_at' => $now->toIso8601String(),
            ],
        ], Response::HTTP_CREATED);
    }
}
