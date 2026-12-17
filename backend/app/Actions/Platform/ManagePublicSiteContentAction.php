<?php

declare(strict_types=1);

namespace App\Actions\Platform;

use App\Models\PlatformUser;
use Illuminate\Database\ConnectionInterface;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Structured Public Website CMS (Option B — PRD 15 §4.4).
 * Strictly isolated to pgsql_platform_cms (app_platform_cms, NOBYPASSRLS, zero tenant table access).
 */
final class ManagePublicSiteContentAction
{
    public const ALLOWED_SECTIONS = [
        'hero_metrics',
        'about_milestones',
        'social_proof',
        'footer_legal',
        'seo_metadata',
    ];

    /**
     * @return list<array<string, mixed>>
     */
    public function listSections(): array
    {
        $rows = DB::connection('pgsql_platform_cms')
            ->table('public_site_contents')
            ->orderBy('section_key')
            ->get()
            ->keyBy('section_key');

        $result = [];
        foreach (self::ALLOWED_SECTIONS as $sectionKey) {
            $row = $rows->get($sectionKey);
            if ($row !== null) {
                $payload = is_string($row->payload) ? json_decode($row->payload, true) : $row->payload;
                $draft = is_string($row->draft_payload) ? json_decode($row->draft_payload, true) : $row->draft_payload;

                $result[] = [
                    'id' => (string) $row->id,
                    'section_key' => (string) $row->section_key,
                    'locale' => (string) $row->locale,
                    'status' => (string) $row->status,
                    'version' => (int) $row->version,
                    'payload' => is_array($payload) ? $payload : [],
                    'draft_payload' => is_array($draft) ? $draft : [],
                    'published_at' => $row->published_at !== null ? (string) $row->published_at : null,
                    'updated_at' => (string) $row->updated_at,
                ];
            } else {
                $result[] = [
                    'id' => null,
                    'section_key' => $sectionKey,
                    'locale' => 'id',
                    'status' => 'DRAFT',
                    'version' => 0,
                    'payload' => [],
                    'draft_payload' => [],
                    'published_at' => null,
                    'updated_at' => null,
                ];
            }
        }

        return $result;
    }

    /**
     * @param  array<string, mixed>  $draftPayload
     * @return array<string, mixed>
     */
    public function saveDraft(
        PlatformUser $actor,
        string $sectionKey,
        string $locale,
        array $draftPayload,
        ?string $ipAddress,
    ): array {
        $conn = DB::connection('pgsql_platform_cms');
        $existing = $conn->table('public_site_contents')->where('section_key', $sectionKey)->first();
        $encoded = json_encode($draftPayload, JSON_THROW_ON_ERROR);
        $now = now();

        if ($existing !== null) {
            $id = (string) $existing->id;
            $conn->table('public_site_contents')->where('id', $id)->update([
                'locale' => $locale,
                'draft_payload' => $encoded,
                'updated_by' => $actor->id,
                'updated_at' => $now,
            ]);
            $version = (int) $existing->version;
        } else {
            $id = Uuid::v7()->toRfc4122();
            $version = 1;
            $conn->table('public_site_contents')->insert([
                'id' => $id,
                'section_key' => $sectionKey,
                'locale' => $locale,
                'payload' => '{}',
                'draft_payload' => $encoded,
                'status' => 'DRAFT',
                'version' => $version,
                'updated_by' => $actor->id,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $this->logCmsAudit($conn, $actor->id, 'PUBLIC_SITE_DRAFT_SAVED', $id, ['section_key' => $sectionKey], $ipAddress);

        return [
            'id' => $id,
            'section_key' => $sectionKey,
            'locale' => $locale,
            'status' => $existing !== null ? (string) $existing->status : 'DRAFT',
            'version' => $version,
            'draft_payload' => $draftPayload,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function publishSection(PlatformUser $actor, string $sectionKey, ?string $ipAddress): ?array
    {
        $conn = DB::connection('pgsql_platform_cms');
        $existing = $conn->table('public_site_contents')->where('section_key', $sectionKey)->first();
        if ($existing === null) {
            return null;
        }

        $now = now();
        $nextVersion = ((int) $existing->version) + 1;
        $draftJson = is_string($existing->draft_payload) && $existing->draft_payload !== '{}'
            ? $existing->draft_payload
            : $existing->payload;

        $conn->table('public_site_contents')->where('id', $existing->id)->update([
            'payload' => $draftJson,
            'status' => 'PUBLISHED',
            'version' => $nextVersion,
            'published_at' => $now,
            'updated_by' => $actor->id,
            'updated_at' => $now,
        ]);

        $this->logCmsAudit(
            $conn,
            $actor->id,
            'PUBLIC_SITE_SECTION_PUBLISHED',
            (string) $existing->id,
            ['section_key' => $sectionKey, 'version' => $nextVersion, 'revalidate_tag' => 'public-site'],
            $ipAddress,
        );

        return [
            'id' => (string) $existing->id,
            'section_key' => $sectionKey,
            'status' => 'PUBLISHED',
            'version' => $nextVersion,
            'published_at' => $now->toIso8601String(),
            'revalidate_tag' => 'public-site',
        ];
    }

    /**
     * @param  array<string, mixed>  $metadata
     */
    private function logCmsAudit(
        ConnectionInterface $conn,
        string $platformUserId,
        string $action,
        string $targetId,
        array $metadata,
        ?string $ipAddress,
    ): void {
        $conn->table('platform_audit_logs')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'platform_user_id' => $platformUserId,
            'action' => $action,
            'target_tenant_id' => null,
            'target_type' => 'public_site_content',
            'target_id' => $targetId,
            'audit_metadata' => json_encode($metadata, JSON_THROW_ON_ERROR),
            'ip_address' => $ipAddress,
            'created_at' => now(),
        ]);
    }
}
