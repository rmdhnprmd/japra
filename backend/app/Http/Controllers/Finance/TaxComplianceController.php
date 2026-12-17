<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\FiscalReconciliationItem;
use App\Models\PayrollBatch;
use App\Models\TaxAmendmentRecord;
use App\Models\TaxMapping;
use App\Models\TaxPeriod;
use App\Models\WithholdingTaxCertificate;
use App\Services\Finance\CorporateTaxComplianceService;
use App\Services\Finance\DjpExportService;
use App\Services\Finance\SptPpn1111Service;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class TaxComplianceController extends Controller
{
    /** @var list<string> */
    private const VIEW_PERMISSIONS = [
        'finance.view',
        'finance.export',
        'finance.reconcile_bank',
        'finance.journal_create',
    ];

    /** @var list<string> */
    private const MANAGE_PERMISSIONS = [
        'finance.reconcile_bank',
        'finance.journal_create',
    ];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly SptPpn1111Service $sptPpn,
        private readonly DjpExportService $djpExport,
        private readonly CorporateTaxComplianceService $corporateTax,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_compliance');
        }

        $validated = $request->validate([
            'period_ym' => ['nullable', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'fiscal_year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
        ]);

        $periodYm = (string) ($validated['period_ym'] ?? now('Asia/Jakarta')->format('Y-m'));
        $fiscalYear = (int) ($validated['fiscal_year'] ?? substr($periodYm, 0, 4));
        /** @var ?Branch $branch */
        $branch = $auth['branch'];

        $ppnPreview = $this->sptPpn->previewOrCalculate($tenant->id, $branch?->id, $periodYm, persist: false);
        $pph25 = $this->corporateTax->estimatePph25($tenant->id, $branch, $fiscalYear);

        $ebupotStats = WithholdingTaxCertificate::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->where('period_ym', $periodYm)
            ->where('status', '!=', 'VOID')
            ->selectRaw('COUNT(*) as total_count, COALESCE(SUM(tax_amount), 0) as total_tax')
            ->first();

        $amendmentsCount = TaxAmendmentRecord::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->where(static fn ($q) => $q->where('original_period_ym', $periodYm)->orWhere('amended_period_ym', $periodYm))
            ->count();

        $pph21Stats = PayrollBatch::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->where('period_year_month', $periodYm)
            ->whereNotIn('status', ['REJECTED', 'REJECTED_BY_AUDITOR'])
            ->selectRaw('COUNT(*) as batch_count, COALESCE(SUM(total_gross_amount), 0) as total_gross, COALESCE(SUM(total_pph21_amount), 0) as total_pph21')
            ->first();

        return response()->json([
            'period_ym' => $periodYm,
            'fiscal_year' => $fiscalYear,
            'ppn_preview' => $ppnPreview,
            'pph25_estimate' => $pph25,
            'ebupot_count' => (int) ($ebupotStats?->total_count ?? 0),
            'ebupot_total_tax' => round((float) ($ebupotStats?->total_tax ?? 0.0), 2),
            'pph21_payroll_batch_count' => (int) ($pph21Stats?->batch_count ?? 0),
            'pph21_payroll_gross' => round((float) ($pph21Stats?->total_gross ?? 0.0), 2),
            'pph21_payroll_withheld' => round((float) ($pph21Stats?->total_pph21 ?? 0.0), 2),
            'tax_amendments_count' => $amendmentsCount,
            'tax_mappings_count' => TaxMapping::query()->where('tenant_id', $tenant->id)->where('is_active', true)->count(),
        ]);
    }

    public function listPeriods(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_period');
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $rows = TaxPeriod::query()
            ->with(['branch:id,code,name', 'submitter:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('period_ym')
            ->limit(60)
            ->get();

        return response()->json([
            'data' => $rows->map(fn (TaxPeriod $p): array => $this->sptPpn->formatTaxPeriod($p))->values()->all(),
        ]);
    }

    public function calculatePeriod(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'period_ym' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'prior_period_compensation' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: isset($validated['branch_id']) ? (string) $validated['branch_id'] : null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_period');
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $result = $this->sptPpn->previewOrCalculate(
            tenantId: $tenant->id,
            branchId: $branch?->id,
            periodYm: (string) $validated['period_ym'],
            priorCompensation: (float) ($validated['prior_period_compensation'] ?? 0.0),
            persist: true,
            actor: $actor,
            notes: isset($validated['notes']) ? (string) $validated['notes'] : null,
        );

        return response()->json(['data' => $result]);
    }

    public function submitPeriod(Request $request, string $periodId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'bpe_number' => ['required', 'string', 'max:80'],
            'ntpn_number' => ['nullable', 'string', 'max:80'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $period = TaxPeriod::query()->where('tenant_id', $tenant->id)->find($periodId);
        if (! $period instanceof TaxPeriod) {
            return response()->json(['error' => 'TAX_PERIOD_NOT_FOUND', 'message' => 'Tax period not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: $period->branch_id,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_period', $period->id);
        }

        $period->forceFill([
            'status' => 'SUBMITTED',
            'bpe_number' => trim((string) $validated['bpe_number']),
            'ntpn_number' => isset($validated['ntpn_number']) && trim((string) $validated['ntpn_number']) !== '' ? trim((string) $validated['ntpn_number']) : null,
            'notes' => isset($validated['notes']) ? trim((string) $validated['notes']) : $period->notes,
            'submitted_by' => $actor->id,
            'submitted_at' => now(),
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $period->branch_id,
            actorId: $actor->id,
            eventType: 'TAX_PERIOD_SUBMITTED',
            targetType: 'tax_period',
            targetId: $period->id,
            auditMetadata: ['period_ym' => $period->period_ym, 'bpe_number' => $period->bpe_number],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'data' => $this->sptPpn->formatTaxPeriod($period->fresh(['branch:id,code,name', 'submitter:id,full_name'])),
        ]);
    }

    public function exportEfakturCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_export');
        }

        $validated = $request->validate([
            'period_ym' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'direction' => ['nullable', 'in:OUTPUT,INPUT,output,input'],
        ]);

        $direction = strtoupper((string) ($validated['direction'] ?? 'OUTPUT'));
        $periodYm = (string) $validated['period_ym'];
        $csv = $this->djpExport->exportEfakturCsv($tenant->id, $auth['branch']?->id, $periodYm, $direction);
        $filename = sprintf('efaktur-%s-%s.csv', strtolower($direction), $periodYm);

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function exportCoretaxXml(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_export');
        }

        $validated = $request->validate([
            'period_ym' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'direction' => ['nullable', 'in:OUTPUT,INPUT,output,input'],
        ]);

        $direction = strtoupper((string) ($validated['direction'] ?? 'OUTPUT'));
        $periodYm = (string) $validated['period_ym'];
        $xml = $this->djpExport->exportCoretaxXml($tenant, $auth['branch']?->id, $periodYm, $direction);
        $filename = sprintf('coretax-ppn-%s-%s.xml', strtolower($direction), $periodYm);

        return response($xml, Response::HTTP_OK, [
            'Content-Type' => 'application/xml; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function listMappings(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_mapping');
        }

        $rows = TaxMapping::query()
            ->with(['payableAccount:id,code,name', 'prepaidAccount:id,code,name'])
            ->where('tenant_id', $tenant->id)
            ->orderBy('tax_category')
            ->orderBy('code')
            ->get();

        return response()->json([
            'data' => $rows->map(fn (TaxMapping $m): array => $this->formatMapping($m))->values()->all(),
        ]);
    }

    public function seedDefaultMappings(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_mapping');
        }

        $seeded = $this->corporateTax->seedDefaultMappings($tenant->id);

        return response()->json([
            'data' => array_map(fn (TaxMapping $m): array => $this->formatMapping($m), $seeded),
        ]);
    }

    public function storeMapping(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:40'],
            'name' => ['required', 'string', 'max:160'],
            'tax_category' => ['required', 'in:PPN,PPH_23,PPH_4_2,PPH_22,PPH_21'],
            'tax_object_code' => ['required', 'string', 'max:40'],
            'rate_npwp' => ['required', 'numeric', 'min:0', 'max:100'],
            'rate_non_npwp' => ['required', 'numeric', 'min:0', 'max:100'],
            'coa_payable_id' => ['nullable', 'uuid'],
            'coa_prepaid_id' => ['nullable', 'uuid'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_mapping');
        }

        $code = strtoupper(trim((string) $validated['code']));
        if (TaxMapping::query()->where('tenant_id', $tenant->id)->where('code', $code)->exists()) {
            return response()->json(['error' => 'TAX_MAPPING_EXISTS', 'message' => "Tax mapping [{$code}] already exists."], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $item = TaxMapping::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'code' => $code,
            'name' => trim((string) $validated['name']),
            'tax_category' => (string) $validated['tax_category'],
            'tax_object_code' => trim((string) $validated['tax_object_code']),
            'rate_npwp' => number_format((float) $validated['rate_npwp'], 4, '.', ''),
            'rate_non_npwp' => number_format((float) $validated['rate_non_npwp'], 4, '.', ''),
            'coa_payable_id' => $validated['coa_payable_id'] ?? null,
            'coa_prepaid_id' => $validated['coa_prepaid_id'] ?? null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        return response()->json(['data' => $this->formatMapping($item->load(['payableAccount:id,code,name', 'prepaidAccount:id,code,name']))], Response::HTTP_CREATED);
    }

    public function updateMapping(Request $request, string $mappingId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:160'],
            'tax_object_code' => ['sometimes', 'string', 'max:40'],
            'rate_npwp' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'rate_non_npwp' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'coa_payable_id' => ['nullable', 'uuid'],
            'coa_prepaid_id' => ['nullable', 'uuid'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $item = TaxMapping::query()->where('tenant_id', $tenant->id)->find($mappingId);
        if (! $item instanceof TaxMapping) {
            return response()->json(['error' => 'TAX_MAPPING_NOT_FOUND', 'message' => 'Tax mapping not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_mapping', $item->id);
        }

        if (isset($validated['name'])) {
            $item->name = trim((string) $validated['name']);
        }
        if (isset($validated['tax_object_code'])) {
            $item->tax_object_code = trim((string) $validated['tax_object_code']);
        }
        if (array_key_exists('rate_npwp', $validated)) {
            $item->rate_npwp = number_format((float) $validated['rate_npwp'], 4, '.', '');
        }
        if (array_key_exists('rate_non_npwp', $validated)) {
            $item->rate_non_npwp = number_format((float) $validated['rate_non_npwp'], 4, '.', '');
        }
        if (array_key_exists('coa_payable_id', $validated)) {
            $item->coa_payable_id = $validated['coa_payable_id'] ?: null;
        }
        if (array_key_exists('coa_prepaid_id', $validated)) {
            $item->coa_prepaid_id = $validated['coa_prepaid_id'] ?: null;
        }
        if (array_key_exists('is_active', $validated)) {
            $item->is_active = (bool) $validated['is_active'];
        }
        $item->save();

        return response()->json(['data' => $this->formatMapping($item->load(['payableAccount:id,code,name', 'prepaidAccount:id,code,name']))]);
    }

    public function deleteMapping(Request $request, string $mappingId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $item = TaxMapping::query()->where('tenant_id', $tenant->id)->find($mappingId);
        if (! $item instanceof TaxMapping) {
            return response()->json(['error' => 'TAX_MAPPING_NOT_FOUND', 'message' => 'Tax mapping not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_mapping', $item->id);
        }

        $item->delete();

        return response()->json(['message' => 'Tax mapping deleted.', 'deleted_id' => $mappingId]);
    }

    public function listEbupot(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'ebupot');
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $periodYm = $request->query('period_ym') ? (string) $request->query('period_ym') : null;
        $taxCategory = $request->query('tax_category') ? strtoupper(trim((string) $request->query('tax_category'))) : null;

        $rows = WithholdingTaxCertificate::query()
            ->with(['branch:id,code,name', 'mapping:id,code,name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($periodYm !== null && $periodYm !== '', static fn ($q) => $q->where('period_ym', $periodYm))
            ->when($taxCategory !== null && $taxCategory !== '', static fn ($q) => $q->where('tax_category', $taxCategory))
            ->orderByDesc('certificate_date')
            ->orderByDesc('created_at')
            ->limit(200)
            ->get();

        return response()->json([
            'data' => $rows->map(fn (WithholdingTaxCertificate $c): array => $this->formatCertificate($c))->values()->all(),
        ]);
    }

    public function storeEbupot(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'period_ym' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'direction' => ['required', 'in:PAYABLE,PREPAID'],
            'tax_category' => ['required', 'in:PPH_23,PPH_4_2,PPH_22'],
            'tax_mapping_id' => ['nullable', 'uuid'],
            'tax_object_code' => ['required', 'string', 'max:40'],
            'certificate_number' => ['nullable', 'string', 'max:80'],
            'certificate_date' => ['required', 'date_format:Y-m-d'],
            'counterparty_type' => ['required', 'in:SUPPLIER,CUSTOMER,OTHER'],
            'counterparty_id' => ['nullable', 'uuid'],
            'counterparty_name' => ['required', 'string', 'max:160'],
            'counterparty_npwp' => ['nullable', 'string', 'max:40'],
            'source_type' => ['nullable', 'string', 'max:30'],
            'source_id' => ['nullable', 'uuid'],
            'dpp_amount' => ['required', 'numeric', 'gt:0'],
            'tax_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'status' => ['nullable', 'in:DRAFT,ISSUED,REPORTED'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: isset($validated['branch_id']) ? (string) $validated['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'ebupot');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $dpp = round((float) $validated['dpp_amount'], 4);
        $rate = round((float) $validated['tax_rate'], 4);
        $taxAmount = round($dpp * ($rate / 100.0), 4);
        $certNumber = isset($validated['certificate_number']) && trim((string) $validated['certificate_number']) !== ''
            ? trim((string) $validated['certificate_number'])
            : $this->numberGenerator->next($tenant->id, 'withholding_tax_certificates', 'certificate_number', 'BUPOT');

        $cert = WithholdingTaxCertificate::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'period_ym' => (string) $validated['period_ym'],
            'direction' => (string) $validated['direction'],
            'tax_category' => (string) $validated['tax_category'],
            'tax_mapping_id' => $validated['tax_mapping_id'] ?? null,
            'tax_object_code' => trim((string) $validated['tax_object_code']),
            'certificate_number' => $certNumber,
            'certificate_date' => (string) $validated['certificate_date'],
            'counterparty_type' => (string) $validated['counterparty_type'],
            'counterparty_id' => $validated['counterparty_id'] ?? null,
            'counterparty_name' => trim((string) $validated['counterparty_name']),
            'counterparty_npwp' => isset($validated['counterparty_npwp']) ? trim((string) $validated['counterparty_npwp']) : null,
            'source_type' => strtoupper((string) ($validated['source_type'] ?? 'MANUAL')),
            'source_id' => $validated['source_id'] ?? null,
            'dpp_amount' => number_format($dpp, 4, '.', ''),
            'tax_rate' => number_format($rate, 4, '.', ''),
            'tax_amount' => number_format($taxAmount, 4, '.', ''),
            'status' => (string) ($validated['status'] ?? 'ISSUED'),
            'notes' => isset($validated['notes']) ? trim((string) $validated['notes']) : null,
            'created_by' => $actor->id,
        ]);

        return response()->json(['data' => $this->formatCertificate($cert->load(['branch:id,code,name', 'mapping:id,code,name']))], Response::HTTP_CREATED);
    }

    public function updateEbupot(Request $request, string $certificateId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'status' => ['sometimes', 'in:DRAFT,ISSUED,REPORTED,VOID'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $cert = WithholdingTaxCertificate::query()->where('tenant_id', $tenant->id)->find($certificateId);
        if (! $cert instanceof WithholdingTaxCertificate) {
            return response()->json(['error' => 'EBUPOT_NOT_FOUND', 'message' => 'Withholding certificate not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: $cert->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'ebupot', $cert->id);
        }

        if (isset($validated['status'])) {
            $cert->status = (string) $validated['status'];
        }
        if (array_key_exists('notes', $validated)) {
            $cert->notes = $validated['notes'] !== null ? trim((string) $validated['notes']) : null;
        }
        $cert->save();

        return response()->json(['data' => $this->formatCertificate($cert->load(['branch:id,code,name', 'mapping:id,code,name']))]);
    }

    public function exportEbupotCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'ebupot');
        }

        $validated = $request->validate([
            'period_ym' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'tax_category' => ['nullable', 'in:PPH_23,PPH_4_2,PPH_22'],
        ]);

        $periodYm = (string) $validated['period_ym'];
        $category = isset($validated['tax_category']) ? (string) $validated['tax_category'] : null;
        $csv = $this->djpExport->exportEbupotCsv($tenant->id, $auth['branch']?->id, $periodYm, $category);

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="ebupot-unifikasi-'.$periodYm.'.csv"',
        ]);
    }

    public function exportEbupotXml(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'ebupot');
        }

        $validated = $request->validate([
            'period_ym' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'tax_category' => ['nullable', 'in:PPH_23,PPH_4_2,PPH_22'],
        ]);

        $periodYm = (string) $validated['period_ym'];
        $category = isset($validated['tax_category']) ? (string) $validated['tax_category'] : null;
        $xml = $this->djpExport->exportEbupotXml($tenant, $auth['branch']?->id, $periodYm, $category);

        return response($xml, Response::HTTP_OK, [
            'Content-Type' => 'application/xml; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="ebupot-unifikasi-'.$periodYm.'.xml"',
        ]);
    }

    public function fiscalReconciliation(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fiscal_reconciliation');
        }

        $validated = $request->validate([
            'fiscal_year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
        ]);

        $fiscalYear = (int) ($validated['fiscal_year'] ?? now('Asia/Jakarta')->year);

        return response()->json([
            'data' => $this->corporateTax->fiscalReconciliation($tenant->id, $auth['branch'], $fiscalYear),
        ]);
    }

    public function storeFiscalReconciliationItem(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'fiscal_year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'coa_id' => ['required', 'uuid'],
            'adjustment_type' => ['required', 'in:POSITIVE_PERMANENT,POSITIVE_TEMPORARY,NEGATIVE_PERMANENT,NEGATIVE_TEMPORARY'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'tax_basis_reference' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: isset($validated['branch_id']) ? (string) $validated['branch_id'] : null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fiscal_reconciliation');
        }

        if (! ChartOfAccount::query()->where('tenant_id', $tenant->id)->where('id', $validated['coa_id'])->exists()) {
            return response()->json(['error' => 'COA_NOT_FOUND', 'message' => 'Chart of Account not found.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $item = FiscalReconciliationItem::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch?->id,
            'fiscal_year' => (int) $validated['fiscal_year'],
            'coa_id' => (string) $validated['coa_id'],
            'adjustment_type' => (string) $validated['adjustment_type'],
            'amount' => number_format((float) $validated['amount'], 4, '.', ''),
            'tax_basis_reference' => isset($validated['tax_basis_reference']) ? trim((string) $validated['tax_basis_reference']) : null,
            'notes' => isset($validated['notes']) ? trim((string) $validated['notes']) : null,
            'created_by' => $actor->id,
        ]);

        return response()->json([
            'data' => $this->corporateTax->fiscalReconciliation($tenant->id, $branch, (int) $validated['fiscal_year']),
            'created_item_id' => $item->id,
        ], Response::HTTP_CREATED);
    }

    public function deleteFiscalReconciliationItem(Request $request, string $itemId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $item = FiscalReconciliationItem::query()->where('tenant_id', $tenant->id)->find($itemId);
        if (! $item instanceof FiscalReconciliationItem) {
            return response()->json(['error' => 'RECONCILIATION_ITEM_NOT_FOUND', 'message' => 'Fiscal reconciliation item not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: $item->branch_id,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fiscal_reconciliation', $item->id);
        }

        $item->delete();

        return response()->json(['message' => 'Fiscal reconciliation item deleted.', 'deleted_id' => $itemId]);
    }

    public function pph25Estimate(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pph25');
        }

        $validated = $request->validate([
            'fiscal_year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
        ]);
        $fiscalYear = (int) ($validated['fiscal_year'] ?? now('Asia/Jakarta')->year);

        return response()->json([
            'data' => $this->corporateTax->estimatePph25($tenant->id, $auth['branch'], $fiscalYear),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatMapping(TaxMapping $m): array
    {
        return [
            'id' => $m->id,
            'code' => $m->code,
            'name' => $m->name,
            'tax_category' => $m->tax_category,
            'tax_object_code' => $m->tax_object_code,
            'rate_npwp' => (float) $m->rate_npwp,
            'rate_non_npwp' => (float) $m->rate_non_npwp,
            'coa_payable_id' => $m->coa_payable_id,
            'coa_payable_code' => $m->payableAccount?->code,
            'coa_prepaid_id' => $m->coa_prepaid_id,
            'coa_prepaid_code' => $m->prepaidAccount?->code,
            'is_active' => (bool) $m->is_active,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatCertificate(WithholdingTaxCertificate $c): array
    {
        return [
            'id' => $c->id,
            'branch_id' => $c->branch_id,
            'branch_name' => $c->branch?->name,
            'period_ym' => $c->period_ym,
            'direction' => $c->direction,
            'tax_category' => $c->tax_category,
            'tax_mapping_id' => $c->tax_mapping_id,
            'tax_mapping_name' => $c->mapping?->name,
            'tax_object_code' => $c->tax_object_code,
            'certificate_number' => $c->certificate_number,
            'certificate_date' => $c->certificate_date?->toDateString(),
            'counterparty_type' => $c->counterparty_type,
            'counterparty_id' => $c->counterparty_id,
            'counterparty_name' => $c->counterparty_name,
            'counterparty_npwp' => $c->counterparty_npwp,
            'source_type' => $c->source_type,
            'source_id' => $c->source_id,
            'dpp_amount' => (float) $c->dpp_amount,
            'tax_rate' => (float) $c->tax_rate,
            'tax_amount' => (float) $c->tax_amount,
            'status' => $c->status,
            'notes' => $c->notes,
        ];
    }
}
