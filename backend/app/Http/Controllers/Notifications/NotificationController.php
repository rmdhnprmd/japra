<?php

declare(strict_types=1);

namespace App\Http\Controllers\Notifications;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Models\TenantNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * User-scoped in-app Notification Center API (Primary read for zero read-after-write lag).
 */
#[RequiresPrimaryRead]
class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $actor = $this->actor($request);
        $unreadOnly = filter_var($request->query('unread_only', false), FILTER_VALIDATE_BOOLEAN);
        $limit = max(1, min(50, (int) $request->query('limit', 20)));

        $baseQuery = TenantNotification::query()
            ->where('tenant_id', $actor->tenant_id)
            ->where('user_id', $actor->id);

        $unreadCount = (clone $baseQuery)->whereNull('read_at')->count();

        $listQuery = (clone $baseQuery)
            ->orderByRaw('read_at IS NOT NULL ASC')
            ->orderByDesc('created_at')
            ->limit($limit);

        if ($unreadOnly) {
            $listQuery->whereNull('read_at');
        }

        $items = $listQuery->get()->map(static fn (TenantNotification $n): array => [
            'id' => $n->id,
            'category' => $n->category,
            'severity' => $n->severity,
            'scope' => strtoupper((string) ($n->metadata['scope'] ?? 'PERSONAL')),
            'title' => $n->title,
            'body' => $n->body,
            'branch_id' => $n->branch_id,
            'action_url' => $n->action_url,
            'target_type' => $n->target_type,
            'target_id' => $n->target_id,
            'metadata' => $n->metadata ?? [],
            'read_at' => $n->read_at?->toIso8601String(),
            'created_at' => $n->created_at?->toIso8601String(),
        ])->values()->all();

        return response()->json([
            'unread_count' => $unreadCount,
            'notifications' => $items,
        ]);
    }

    public function markRead(Request $request, string $notificationId): JsonResponse
    {
        $actor = $this->actor($request);

        $notification = TenantNotification::query()
            ->where('tenant_id', $actor->tenant_id)
            ->where('user_id', $actor->id)
            ->findOrFail($notificationId);

        if ($notification->read_at === null) {
            $notification->forceFill(['read_at' => now()])->save();
        }

        $unreadCount = TenantNotification::query()
            ->where('tenant_id', $actor->tenant_id)
            ->where('user_id', $actor->id)
            ->whereNull('read_at')
            ->count();

        return response()->json([
            'id' => $notification->id,
            'read_at' => $notification->read_at?->toIso8601String(),
            'unread_count' => $unreadCount,
        ]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $actor = $this->actor($request);

        $markedCount = TenantNotification::query()
            ->where('tenant_id', $actor->tenant_id)
            ->where('user_id', $actor->id)
            ->whereNull('read_at')
            ->update(['read_at' => now(), 'updated_at' => now()]);

        return response()->json([
            'marked_count' => $markedCount,
            'unread_count' => 0,
        ]);
    }
}
