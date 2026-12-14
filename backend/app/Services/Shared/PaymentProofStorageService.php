<?php

declare(strict_types=1);

namespace App\Services\Shared;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\Uid\Uuid;

/**
 * Stores, cleans up, and streams tenant-scoped private payment proof attachments.
 */
final class PaymentProofStorageService
{
    /** @var list<string> */
    public const VALIDATION_RULES = ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'];

    public function store(string $tenantId, string $folder, string $entityId, UploadedFile $file): ?string
    {
        $originalName = $file->getClientOriginalName() ?: 'payment-proof.pdf';
        $safeName = preg_replace('/[^A-Za-z0-9._-]/', '-', $originalName) ?: 'payment-proof.pdf';
        $dir = sprintf('tenants/%s/%s/%s', $tenantId, trim($folder, '/'), $entityId);
        $storedPath = Storage::disk('local')->putFileAs($dir, $file, Uuid::v7()->toRfc4122().'-'.$safeName);

        return is_string($storedPath) && $storedPath !== '' ? $storedPath : null;
    }

    public function delete(?string $attachmentKey): void
    {
        if (! is_string($attachmentKey) || trim($attachmentKey) === '') {
            return;
        }

        $disk = Storage::disk('local');
        if ($disk->exists($attachmentKey)) {
            $disk->delete($attachmentKey);
        }
    }

    public function downloadResponse(string $tenantId, ?string $attachmentKey, string $fallbackBaseName): StreamedResponse|JsonResponse
    {
        $key = is_string($attachmentKey) ? trim($attachmentKey) : '';
        $expectedPrefix = "tenants/{$tenantId}/";
        $disk = Storage::disk('local');

        if ($key === '' || str_contains($key, '..') || ! str_starts_with($key, $expectedPrefix) || ! $disk->exists($key)) {
            return response()->json([
                'error' => 'PAYMENT_PROOF_NOT_FOUND',
                'message' => 'Payment proof attachment not found.',
            ], Response::HTTP_NOT_FOUND);
        }

        $extension = strtolower((string) pathinfo($key, PATHINFO_EXTENSION));
        $baseName = preg_replace('/[^A-Za-z0-9._-]/', '-', $fallbackBaseName) ?: 'payment-proof';
        $baseName = trim($baseName, '.-') ?: 'payment-proof';
        $downloadFilename = $extension !== '' ? "{$baseName}.{$extension}" : $baseName;

        return $disk->download($key, $downloadFilename);
    }
}
