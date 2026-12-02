<?php

declare(strict_types=1);

namespace App\Http\Controllers\Platform;

use App\Actions\Platform\ManagePublicSiteContentAction;
use App\Http\Controllers\Controller;
use App\Models\PlatformUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Isolated Public Website CMS Controller (Option B — PRD 15 §4.4).
 * Strictly backed by pgsql_platform_cms (app_platform_cms, NOBYPASSRLS).
 */
final class PlatformPublicSiteController extends Controller
{
    public function __construct(
        private readonly ManagePublicSiteContentAction $cmsAction,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json([
            'sections' => $this->cmsAction->listSections(),
            'allowed_sections' => ManagePublicSiteContentAction::ALLOWED_SECTIONS,
        ]);
    }

    public function saveDraft(Request $request, string $sectionKey): JsonResponse
    {
        if (! in_array($sectionKey, ManagePublicSiteContentAction::ALLOWED_SECTIONS, true)) {
            return response()->json([
                'error' => 'INVALID_SECTION_KEY',
                'message' => 'Section key is not part of the canonical Option B public site schema.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'locale' => ['sometimes', 'string', 'in:id,en'],
            'draft_payload' => ['required', 'array'],
        ]);

        return response()->json([
            'section' => $this->cmsAction->saveDraft(
                actor: $actor,
                sectionKey: $sectionKey,
                locale: (string) ($validated['locale'] ?? 'id'),
                draftPayload: $validated['draft_payload'],
                ipAddress: $request->ip(),
            ),
        ]);
    }

    public function publish(Request $request, string $sectionKey): JsonResponse
    {
        if (! in_array($sectionKey, ManagePublicSiteContentAction::ALLOWED_SECTIONS, true)) {
            return response()->json([
                'error' => 'INVALID_SECTION_KEY',
                'message' => 'Section key is not part of the canonical Option B public site schema.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');
        $published = $this->cmsAction->publishSection($actor, $sectionKey, $request->ip());

        if ($published === null) {
            return response()->json([
                'error' => 'SECTION_NOT_FOUND',
                'message' => 'Save a draft for this section before publishing.',
            ], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['section' => $published]);
    }
}
