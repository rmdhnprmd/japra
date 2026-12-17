<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\TaxMapping;
use App\Models\WithholdingTaxCertificate;
use App\Services\Purchasing\WithholdingTaxResolverService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class PurchasingWithholdingTaxController extends Controller
{
    private const VIEW_PERMS = [
        'purchasing.view',
        'purchasing.create_po',
        'purchasing.verify_3way',
        'purchasing.pay_bill',
        'finance.view',
    ];

    private const MANAGE_PERMS = [
        'purchasing.create_po',
        'purchasing.verify_3way',
        'purchasing.pay_bill',
        'finance.journal_create',
        'finance.reconcile_bank',
    ];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly WithholdingTaxResolverService $resolver,
    ) {}

    public function mappings(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMS,
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_mapping');
        }

        $mappings = TaxMapping::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('tax_category', WithholdingTaxResolverService::CATEGORIES)
            ->where('is_active', true)
            ->orderBy('tax_category')
            ->orderBy('code')
            ->get();

        return response()->json([
            'data' => $mappings->map(static fn (TaxMapping $m): array => [
                'id' => $m->id,
                'code' => $m->code,
                'name' => $m->name,
                'tax_category' => $m->tax_category,
                'tax_object_code' => $m->tax_object_code,
                'rate_npwp' => (float) $m->rate_npwp,
                'rate_non_npwp' => (float) $m->rate_non_npwp,
                'coa_payable_id' => $m->coa_payable_id,
                'is_active' => (bool) $m->is_active,
            ])->values()->all(),
            'statutory_presets' => $this->resolver->statutoryPresets(),
        ]);
    }

    public function seedDefaults(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMS,
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_mapping');
        }

        $seeded = $this->resolver->seedDefaultMappings($tenant);

        return response()->json([
            'created_count' => count($seeded),
            'message' => count($seeded) > 0
                ? sprintf('Seeded %d default PPh 23 / 4(2) / 22 tax mappings.', count($seeded))
                : 'Default PPh tax mappings are already configured.',
        ], Response::HTTP_OK);
    }

    public function certificates(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'withholding_tax_certificate');
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $periodYm = $request->query('period_ym') ? trim((string) $request->query('period_ym')) : null;
        $taxCategory = $request->query('tax_category') ? strtoupper(trim((string) $request->query('tax_category'))) : null;
        $status = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;
        $q = trim((string) $request->query('q', ''));

        $rows = WithholdingTaxCertificate::query()
            ->with(['branch:id,code,name', 'mapping:id,code,name'])
            ->where('tenant_id', $tenant->id)
            ->where('direction', 'PAYABLE')
            ->when($branch instanceof Branch, static fn ($qb) => $qb->where('branch_id', $branch->id))
            ->when($periodYm !== null && $periodYm !== '', static fn ($qb) => $qb->where('period_ym', $periodYm))
            ->when($taxCategory !== null && $taxCategory !== '' && $taxCategory !== 'ALL', static fn ($qb) => $qb->where('tax_category', $taxCategory))
            ->when($status !== null && $status !== '' && $status !== 'ALL', static fn ($qb) => $qb->where('status', $status))
            ->when($q !== '', static function ($qb) use ($q): void {
                $like = '%'.addcslashes($q, '%_\\').'%';
                $qb->where(static function ($sub) use ($like): void {
                    $sub->where('certificate_number', 'ilike', $like)
                        ->orWhere('counterparty_name', 'ilike', $like)
                        ->orWhere('counterparty_npwp', 'ilike', $like)
                        ->orWhere('tax_object_code', 'ilike', $like);
                });
            })
            ->orderByDesc('certificate_date')
            ->orderByDesc('created_at')
            ->limit(250)
            ->get();

        return response()->json([
            'data' => $rows->map(static fn (WithholdingTaxCertificate $c): array => [
                'id' => $c->id,
                'branch_id' => $c->branch_id,
                'branch_code' => $c->branch?->code,
                'branch_name' => $c->branch?->name,
                'period_ym' => $c->period_ym,
                'direction' => $c->direction,
                'tax_category' => $c->tax_category,
                'tax_mapping_id' => $c->tax_mapping_id,
                'mapping_code' => $c->mapping?->code,
                'mapping_name' => $c->mapping?->name,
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
                'created_at' => $c->created_at?->toIso8601String(),
            ])->values()->all(),
        ]);
    }

    public function updateCertificate(Request $request, string $certificateId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $cert = WithholdingTaxCertificate::query()
            ->where('tenant_id', $tenant->id)
            ->where('direction', 'PAYABLE')
            ->find($certificateId);

        if (! $cert instanceof WithholdingTaxCertificate) {
            return response()->json(['error' => 'CERTIFICATE_NOT_FOUND', 'message' => 'Withholding tax certificate not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMS,
            requestedBranchId: $cert->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'withholding_tax_certificate', $cert->id);
        }

        $validated = $request->validate([
            'certificate_number' => ['sometimes', 'string', 'max:80'],
            'certificate_date' => ['sometimes', 'date_format:Y-m-d'],
            'status' => ['sometimes', 'in:DRAFT,ISSUED,REPORTED,VOID'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        if (isset($validated['certificate_number'])) {
            $cert->certificate_number = trim((string) $validated['certificate_number']);
        }
        if (isset($validated['certificate_date'])) {
            $cert->certificate_date = (string) $validated['certificate_date'];
            $cert->period_ym = substr((string) $validated['certificate_date'], 0, 7);
        }
        if (isset($validated['status'])) {
            $cert->status = (string) $validated['status'];
        }
        if (array_key_exists('notes', $validated)) {
            $cert->notes = $validated['notes'] !== null ? trim((string) $validated['notes']) : null;
        }
        $cert->save();

        return response()->json(['data' => $cert->fresh(['branch:id,code,name', 'mapping:id,code,name'])]);
    }
}
