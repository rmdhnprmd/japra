<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Services\Shared\Documents\DocumentReminderService;
use App\Services\Shared\Documents\DocumentReminderTargetResolverInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Generic cross-module manual Document Trace reminder endpoint.
 * Delegates target lookup & authorization to registered module resolvers.
 */
#[RequiresPrimaryRead]
final class DocumentReminderController extends Controller
{
    /**
     * @param  iterable<DocumentReminderTargetResolverInterface>  $resolvers
     */
    public function __construct(
        private readonly DocumentReminderService $reminderService,
        private readonly iterable $resolvers,
    ) {}

    public function store(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        $validated = $request->validate([
            'document_type' => ['required', 'string', 'max:64'],
            'document_id' => ['required', 'uuid'],
            'stage_key' => ['required', 'string', 'max:32'],
        ]);

        $documentType = strtoupper(trim((string) $validated['document_type']));
        $documentId = (string) $validated['document_id'];
        $stageKey = strtolower(trim((string) $validated['stage_key']));

        $resolver = $this->findResolver($documentType);
        if (! $resolver instanceof DocumentReminderTargetResolverInterface) {
            return response()->json([
                'error' => 'UNSUPPORTED_DOCUMENT_TYPE',
                'message' => sprintf('Reminders are not supported for document type %s.', $documentType),
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $targetResult = $resolver->resolve($tenant, $actor, $documentType, $documentId, $stageKey);
        if (! $targetResult->ok || $targetResult->target === null) {
            return response()->json([
                'error' => $targetResult->error ?? 'REMINDER_TARGET_INVALID',
                'message' => $targetResult->message ?? 'Unable to send reminder for this document stage.',
            ], $targetResult->status);
        }

        $sendResult = $this->reminderService->sendReminder($tenant, $actor, $targetResult->target, $request->ip());
        if (! $sendResult['ok']) {
            $payload = [
                'error' => $sendResult['error'],
                'message' => $sendResult['message'],
            ];
            if (array_key_exists('next_available_at', $sendResult)) {
                $payload['next_available_at'] = $sendResult['next_available_at'];
            }

            return response()->json($payload, $sendResult['status']);
        }

        return response()->json([
            'data' => [
                'recipient_count' => $sendResult['recipient_count'],
                'reminder' => $sendResult['reminder'],
            ],
        ]);
    }

    private function findResolver(string $documentType): ?DocumentReminderTargetResolverInterface
    {
        foreach ($this->resolvers as $resolver) {
            if ($resolver->supports($documentType)) {
                return $resolver;
            }
        }

        return null;
    }
}
