<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Actions\Compliance\ManagePdpComplianceAction;
use App\Http\Controllers\Controller;
use App\Services\Compliance\EscalationFatigueService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PdpComplianceController extends Controller
{
    public function __construct(
        private readonly ManagePdpComplianceAction $action,
        private readonly EscalationFatigueService $escalationGuard,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);

        return response()->json($this->action->getOverview($tenant));
    }

    public function escalationGuard(Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);

        return response()->json($this->escalationGuard->evaluate($tenant->id));
    }

    public function exportSubject(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        $validated = $request->validate([
            'subject_type' => ['required', 'string', 'in:USER,EMPLOYEE,CUSTOMER,SUPPLIER'],
            'subject_id' => ['required', 'uuid'],
        ]);

        $result = $this->action->exportSubjectData(
            tenant: $tenant,
            actor: $actor,
            subjectType: (string) $validated['subject_type'],
            subjectId: (string) $validated['subject_id'],
            ipAddress: $request->ip(),
        );

        if (($result['not_found'] ?? false) === true) {
            return response()->json(['code' => 'SUBJECT_NOT_FOUND', 'message' => 'Data subject not found in tenant.'], 404);
        }

        return response()->json($result, 201);
    }

    public function eraseSubject(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        $validated = $request->validate([
            'subject_type' => ['required', 'string', 'in:USER,EMPLOYEE,CUSTOMER,SUPPLIER'],
            'subject_id' => ['required', 'uuid'],
            'legal_basis_note' => ['nullable', 'string', 'max:500'],
            'tax_data' => ['nullable', 'array'],
            'tax_data.nik' => ['nullable', 'string', 'max:32'],
            'tax_data.npwp' => ['nullable', 'string', 'max:32'],
        ]);

        $result = $this->action->eraseSubjectData(
            tenant: $tenant,
            actor: $actor,
            subjectType: (string) $validated['subject_type'],
            subjectId: (string) $validated['subject_id'],
            legalBasisNote: isset($validated['legal_basis_note']) ? (string) $validated['legal_basis_note'] : null,
            taxData: is_array($validated['tax_data'] ?? null) ? $validated['tax_data'] : [],
            ipAddress: $request->ip(),
        );

        if (($result['not_found'] ?? false) === true) {
            return response()->json(['code' => 'SUBJECT_NOT_FOUND', 'message' => 'Data subject not found in tenant.'], 404);
        }

        return response()->json($result, 201);
    }

    public function upsertRopa(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        $validated = $request->validate([
            'activity_code' => ['required', 'string', 'max:60'],
            'activity_name' => ['required', 'string', 'max:150'],
            'purpose' => ['required', 'string', 'max:1000'],
            'legal_basis' => ['required', 'string', 'max:80'],
            'processing_classification' => ['nullable', 'string', 'in:PSEUDONYMIZATION,ENCRYPTION,ANONYMIZATION'],
            'data_categories' => ['nullable', 'array'],
            'data_categories.*' => ['string', 'max:80'],
            'retention_policy' => ['required', 'string', 'max:120'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        return response()->json(
            $this->action->upsertRopaRecord($tenant, $actor, $validated, $request->ip()),
            201,
        );
    }
}
