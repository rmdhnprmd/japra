<?php

declare(strict_types=1);

namespace App\Http\Controllers\Assets;

use App\Actions\Assets\ManageAssetMaintenanceAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Assets\StoreMaintenanceTicketRequest;
use App\Models\AssetMaintenanceSchedule;
use App\Models\AssetMaintenanceTicket;
use App\Models\Branch;
use App\Models\FixedAsset;
use App\Services\Assets\AssetAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class AssetMaintenanceController extends Controller
{
    public function __construct(
        private readonly AssetAccessService $access,
        private readonly ManageAssetMaintenanceAction $maintenanceAction,
    ) {}

    public function listSchedules(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $requestedBranchId = $this->access->resolveRequestedBranchId($request);
        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.view', 'assets.manage', 'assets.verify_depreciation'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_maintenance_schedule');
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;

        return response()->json([
            'schedules' => $this->maintenanceAction->listSchedules($tenant, $branchScope),
        ]);
    }

    public function storeSchedule(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $validated = $request->validate([
            'asset_id' => ['required', 'uuid'],
            'schedule_code' => ['nullable', 'string', 'max:60'],
            'title' => ['required', 'string', 'max:180'],
            'maintenance_type' => ['nullable', 'string', 'in:PREVENTIVE,INSPECTION,CALIBRATION'],
            'interval_days' => ['required', 'integer', 'min:1', 'max:3650'],
            'next_due_date' => ['required', 'date_format:Y-m-d'],
            'estimated_cost' => ['nullable', 'numeric', 'min:0'],
            'vendor_name' => ['nullable', 'string', 'max:150'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $asset = FixedAsset::query()->where('tenant_id', $tenant->id)->find($validated['asset_id']);
        if (! $asset instanceof FixedAsset) {
            return response()->json(['error' => 'ASSET_NOT_FOUND', 'message' => 'Fixed asset not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.manage'],
            requestedBranchId: $asset->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_maintenance_schedule');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->maintenanceAction->createSchedule($tenant, $branch, $actor, $asset, $validated, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_maintenance_schedule');
        }

        return response()->json(['schedule' => $res['schedule']], Response::HTTP_CREATED);
    }

    public function updateSchedule(Request $request, string $scheduleId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $schedule = AssetMaintenanceSchedule::query()->where('tenant_id', $tenant->id)->find($scheduleId);
        if (! $schedule instanceof AssetMaintenanceSchedule) {
            return response()->json(['error' => 'SCHEDULE_NOT_FOUND', 'message' => 'Maintenance schedule not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.manage'],
            requestedBranchId: $schedule->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_maintenance_schedule', $schedule->id);
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:180'],
            'interval_days' => ['sometimes', 'integer', 'min:1', 'max:3650'],
            'next_due_date' => ['sometimes', 'date_format:Y-m-d'],
            'estimated_cost' => ['nullable', 'numeric', 'min:0'],
            'vendor_name' => ['nullable', 'string', 'max:150'],
            'status' => ['nullable', 'string', 'in:ACTIVE,PAUSED,COMPLETED'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $res = $this->maintenanceAction->updateSchedule($schedule, $validated);

        return response()->json(['schedule' => $res['schedule']]);
    }

    public function listTickets(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $requestedBranchId = $this->access->resolveRequestedBranchId($request);
        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.view', 'assets.manage', 'assets.verify_depreciation'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_maintenance_ticket');
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;

        return response()->json([
            'tickets' => $this->maintenanceAction->listTickets($tenant, $branchScope),
        ]);
    }

    public function storeTicket(StoreMaintenanceTicketRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $data = $request->validated();
        $asset = FixedAsset::query()->where('tenant_id', $tenant->id)->find($data['asset_id']);
        if (! $asset instanceof FixedAsset) {
            return response()->json(['error' => 'ASSET_NOT_FOUND', 'message' => 'Fixed asset not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.manage'],
            requestedBranchId: $asset->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_maintenance_ticket');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->maintenanceAction->createTicket($tenant, $branch, $actor, $asset, $data, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_maintenance_ticket');
        }

        return response()->json(['ticket' => $res['ticket']], Response::HTTP_CREATED);
    }

    public function submitTicket(Request $request, string $ticketId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $ticket = AssetMaintenanceTicket::query()->where('tenant_id', $tenant->id)->find($ticketId);
        if (! $ticket instanceof AssetMaintenanceTicket) {
            return response()->json(['error' => 'TICKET_NOT_FOUND', 'message' => 'Maintenance ticket not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.manage'],
            requestedBranchId: $ticket->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_maintenance_ticket', $ticket->id);
        }

        $validated = $request->validate([
            'estimated_cost' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->maintenanceAction->submitTicketForApproval($tenant, $branch, $actor, $ticket, $validated, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_maintenance_ticket', $ticket->id);
        }

        return response()->json([
            'ticket' => $res['ticket'],
            'approval_item_id' => $res['approval_item_id'],
            'tier_level' => $res['tier_level'],
            'approval_status' => $res['approval_status'],
            'rule_code' => $res['rule_code'],
        ]);
    }

    public function decideTicket(Request $request, string $ticketId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $ticket = AssetMaintenanceTicket::query()->where('tenant_id', $tenant->id)->find($ticketId);
        if (! $ticket instanceof AssetMaintenanceTicket) {
            return response()->json(['error' => 'TICKET_NOT_FOUND', 'message' => 'Maintenance ticket not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'decision' => ['required', 'string', 'in:APPROVE,REQUEST_REVISION,REQUEST_CHANGES,REJECT'],
            'decision_notes' => ['nullable', 'string', 'max:1000'],
            'version' => ['nullable', 'integer', 'min:1'],
            'online_pin' => ['nullable', 'string'],
            'override_reason' => ['nullable', 'string', 'max:500'],
        ]);

        $res = $this->maintenanceAction->decideTicket(
            tenant: $tenant,
            actor: $actor,
            ticket: $ticket,
            decision: (string) $validated['decision'],
            data: $validated,
            ipAddress: $request->ip(),
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_maintenance_ticket', $ticket->id);
        }

        return response()->json([
            'ticket' => $res['ticket'],
            'approval_status' => $res['approval_status'],
            'escalated' => $res['escalated'],
        ]);
    }

    public function completeTicket(Request $request, string $ticketId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $ticket = AssetMaintenanceTicket::query()->where('tenant_id', $tenant->id)->find($ticketId);
        if (! $ticket instanceof AssetMaintenanceTicket) {
            return response()->json(['error' => 'TICKET_NOT_FOUND', 'message' => 'Maintenance ticket not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.manage'],
            requestedBranchId: $ticket->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_maintenance_ticket', $ticket->id);
        }

        $validated = $request->validate([
            'actual_cost' => ['nullable', 'numeric', 'min:0'],
            'completed_date' => ['nullable', 'date_format:Y-m-d'],
            'settlement_coa_code' => ['nullable', 'string', 'in:1101,1102,2101'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $res = $this->maintenanceAction->completeTicket($tenant, $actor, $ticket, $validated, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_maintenance_ticket', $ticket->id);
        }

        return response()->json(['ticket' => $res['ticket']]);
    }

    public function cancelTicket(Request $request, string $ticketId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $ticket = AssetMaintenanceTicket::query()->where('tenant_id', $tenant->id)->find($ticketId);
        if (! $ticket instanceof AssetMaintenanceTicket) {
            return response()->json(['error' => 'TICKET_NOT_FOUND', 'message' => 'Maintenance ticket not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.manage'],
            requestedBranchId: $ticket->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_maintenance_ticket', $ticket->id);
        }

        $res = $this->maintenanceAction->cancelTicket($tenant, $actor, $ticket, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_maintenance_ticket', $ticket->id);
        }

        return response()->json(['ticket' => $res['ticket']]);
    }
}
