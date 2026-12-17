<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManageSupplierBillAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\StoreSupplierBillRequest;
use App\Http\Requests\Purchasing\UpdateSupplierBillRequest;
use App\Http\Resources\Purchasing\SupplierBillResource;
use App\Models\Branch;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Assets\AssetEntitlementGuard;
use App\Services\Assets\CapitalizeSupplierBillAssetsService;
use App\Services\Purchasing\PurchasingExportCsvGenerator;
use App\Services\Purchasing\PurchasingScopedDocumentLookup;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class SupplierBillController extends Controller
{
    private const VIEW_PERMISSIONS = ['purchasing.view', 'purchasing.create_po', 'purchasing.verify_3way', 'purchasing.pay_bill'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageSupplierBillAction $manageBill,
        private readonly SupplierBillResource $resource,
        private readonly PurchasingScopedDocumentLookup $documentLookup,
        private readonly PurchasingExportCsvGenerator $csvGenerator,
        private readonly AssetEntitlementGuard $assetEntitlement,
        private readonly CapitalizeSupplierBillAssetsService $capitalizeService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $ctx = $this->authorizeList($request);

        return $ctx instanceof JsonResponse ? $ctx : response()->json($this->resource->indexPayload($request, $ctx[0], $ctx[1]));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeList($request);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        return $this->csvGenerator->billsResponse($this->resource->exportRows($request, $ctx[0], $ctx[1]), $ctx[1]);
    }

    public function show(Request $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindBill($tenant, $actor, $billId, self::VIEW_PERMISSIONS, SupplierBillResource::relations());

        return ! $resolved['ok'] ? $this->respondFailure($resolved, $request, $actor, 'supplier_bill', $billId) : response()->json($this->resource->detailPayload($resolved['bill'], $tenant, $actor));
    }

    public function store(StoreSupplierBillRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $requiredPerms = empty($data['purchase_order_id']) ? ['purchasing.create_po', 'finance.journal_create'] : ['purchasing.create_po'];
        $auth = $this->accessGuard->authorize($tenant, $actor, $requiredPerms, isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill');
        }
        /** @var Branch $branch */
        $branch = $auth['branch'];
        $idempotencyKey = $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null;
        $result = $this->manageBill->create($tenant, $branch, $actor, $data, $idempotencyKey, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->resource->formatMutationBill($result['bill'])], Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'supplier_bill');
    }

    public function update(UpdateSupplierBillRequest $request, string $billId): JsonResponse
    {
        $data = $request->validated();

        return $this->runBillMutation($request, $billId, fn (Tenant $t, User $u, SupplierBill $bill): array => $this->manageBill->updateDraft($t, $u, $bill, $data, $request->ip()), $data);
    }

    public function submit(Request $request, string $billId): JsonResponse
    {
        return $this->runBillMutation($request, $billId, fn (Tenant $t, User $u, SupplierBill $bill): array => $this->manageBill->submitForVerification($t, $u, $bill, $request->ip()));
    }

    public function cancel(Request $request, string $billId): JsonResponse
    {
        return $this->runBillMutation($request, $billId, fn (Tenant $t, User $u, SupplierBill $bill): array => $this->manageBill->cancel($t, $u, $bill, $request->ip()));
    }

    public function capitalizeAssets(Request $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->assetEntitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $resolved = $this->documentLookup->authorizeAndFindBill(
            $tenant,
            $actor,
            $billId,
            ['assets.manage', 'purchasing.create_po', 'purchasing.verify_3way'],
            SupplierBillResource::relations(),
        );
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'supplier_bill', $billId);
        }

        $validated = $request->validate([
            'category' => ['nullable', 'string', 'max:80'],
            'location_label' => ['nullable', 'string', 'max:150'],
            'useful_life_months' => ['nullable', 'integer', 'min:1', 'max:600'],
            'depreciation_method' => ['nullable', 'string', 'in:STRAIGHT_LINE,DECLINING_BALANCE,UNITS_OF_PRODUCTION'],
            'total_units' => ['nullable', 'numeric', 'gt:0'],
            'fiscal_group' => ['nullable', 'string', 'in:KEL_1,KEL_2,KEL_3,KEL_4,BANGUNAN_PERMANEN,BANGUNAN_NON_PERMANEN'],
            'fiscal_depreciation_method' => ['nullable', 'string', 'in:FISCAL_STRAIGHT_LINE,FISCAL_DECLINING_BALANCE'],
        ]);

        $res = $this->capitalizeService->capitalizeFromBill($tenant, $resolved['bill'], $actor, $validated, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'supplier_bill', $resolved['bill']->id);
        }

        $bill = $resolved['bill']->fresh(SupplierBillResource::relations());

        return response()->json([
            'created_count' => $res['created_count'],
            'existing_count' => $res['existing_count'],
            'assets' => $res['assets'],
            'bill' => $bill ? $this->resource->formatBill($bill) : null,
        ]);
    }

    /** @return array{0: Tenant, 1: ?Branch}|JsonResponse */
    private function authorizeList(Request $request): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);

        return ! $auth['ok'] ? $this->respondFailure($auth, $request, $actor, 'supplier_bill') : [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }

    /**
     * @param  callable(Tenant, User, SupplierBill): array<string, mixed>  $action
     * @param  ?array<string, mixed>  $validatedData
     */
    private function runBillMutation(Request $request, string $billId, callable $action, ?array $validatedData = null): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindMutableBill($tenant, $actor, $billId, $validatedData);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'supplier_bill', $billId);
        }
        $result = $action($tenant, $actor, $resolved['bill']);

        return $result['ok']
            ? response()->json(['data' => $this->resource->formatMutationBill($result['bill'])])
            : $this->respondFailure($result, $request, $actor, 'supplier_bill', $resolved['bill']->id);
    }
}
