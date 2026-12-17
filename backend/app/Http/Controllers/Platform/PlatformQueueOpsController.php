<?php

declare(strict_types=1);

namespace App\Http\Controllers\Platform;

use App\Actions\Platform\ManagePlatformQueueOpsAction;
use App\Http\Controllers\Controller;
use App\Models\PlatformUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PlatformQueueOpsController extends Controller
{
    public function __construct(
        private readonly ManagePlatformQueueOpsAction $queueOps,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        $filter = $request->query('webhook_status');

        return response()->json(
            $this->queueOps->getOverview($filter !== null ? (string) $filter : null),
        );
    }

    public function retryFailedJobs(Request $request): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'uuids' => ['required', 'array', 'min:1', 'max:50'],
            'uuids.*' => ['required', 'uuid'],
        ]);

        /** @var list<string> $uuids */
        $uuids = $validated['uuids'];

        return response()->json(
            $this->queueOps->retryFailedJobs($actor, $uuids, $request->ip()),
        );
    }

    public function forgetFailedJobs(Request $request): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'uuids' => ['required', 'array', 'min:1', 'max:50'],
            'uuids.*' => ['required', 'uuid'],
        ]);

        /** @var list<string> $uuids */
        $uuids = $validated['uuids'];

        return response()->json(
            $this->queueOps->forgetFailedJobs($actor, $uuids, $request->ip()),
        );
    }

    public function replayWebhooks(Request $request): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'kind' => ['required', 'string', 'in:PAYMENT,CHANNEL'],
            'ids' => ['required', 'array', 'min:1', 'max:50'],
            'ids.*' => ['required', 'uuid'],
        ]);

        /** @var list<string> $ids */
        $ids = $validated['ids'];

        return response()->json(
            $this->queueOps->replayWebhooks(
                $actor,
                (string) $validated['kind'],
                $ids,
                $request->ip(),
            ),
        );
    }
}
