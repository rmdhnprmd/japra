<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Services\Auth\TenantSessionService;
use App\Services\Workspace\AuditorEmailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * Public HMAC-signed confirmation endpoint for Auditor Email verification links (L2-WKS-01).
 */
final class PublicAuditorEmailVerificationController extends Controller
{
    public function __construct(
        private readonly AuditorEmailService $auditorEmailService,
        private readonly TenantSessionService $tenantSession,
    ) {}

    public function verify(Request $request): JsonResponse|HttpResponse
    {
        if (! $request->hasValidSignature()) {
            return $this->renderVerificationFailure(
                request: $request,
                code: 'INVALID_OR_EXPIRED_VERIFICATION_LINK',
                message: 'This Auditor Email verification link is invalid or has expired.',
                status: Response::HTTP_FORBIDDEN,
            );
        }

        $validated = $request->validate([
            'tenantId' => ['required', 'uuid'],
            'code' => ['required', 'string', 'regex:/^\d{6}$/'],
        ]);

        $tenantId = (string) $validated['tenantId'];
        $code = (string) $validated['code'];

        /** @var array{ok: bool, http_status?: int, body?: array<string, mixed>} $result */
        $result = $this->tenantSession->runAsTenant($tenantId, function () use ($tenantId, $code, $request): array {
            $tenant = Tenant::on('pgsql_write')->find($tenantId);
            if ($tenant === null) {
                return [
                    'ok' => false,
                    'http_status' => Response::HTTP_NOT_FOUND,
                    'body' => [
                        'error' => 'WORKSPACE_NOT_FOUND',
                        'message' => 'Workspace could not be resolved for verification.',
                    ],
                ];
            }

            return $this->auditorEmailService->verifyBySignedLink($tenant, $code, $request->ip());
        });

        if (! $result['ok']) {
            $body = $result['body'] ?? [];

            return $this->renderVerificationFailure(
                request: $request,
                code: (string) ($body['error'] ?? 'VERIFICATION_FAILED'),
                message: (string) ($body['message'] ?? 'Verification failed.'),
                status: (int) ($result['http_status'] ?? Response::HTTP_UNPROCESSABLE_ENTITY),
            );
        }

        $body = $result['body'] ?? [];

        if ($request->expectsJson()) {
            return response()->json([
                'status' => 'auditor_email_verified',
                'data' => $body,
            ]);
        }

        $email = e((string) ($body['auditor_email'] ?? ''));

        return response(
            $this->renderHtmlPage(
                title: 'Email Auditor Terverifikasi',
                heading: 'Email Auditor Independen Berhasil Diverifikasi',
                message: "Alamat email <strong>{$email}</strong> kini aktif sebagai Email Auditor Independen di JapraERP.",
                isError: false,
            ),
            Response::HTTP_OK,
            ['Content-Type' => 'text/html; charset=UTF-8'],
        );
    }

    private function renderVerificationFailure(
        Request $request,
        string $code,
        string $message,
        int $status,
    ): JsonResponse|HttpResponse {
        if ($request->expectsJson()) {
            return response()->json([
                'error' => $code,
                'message' => $message,
            ], $status);
        }

        return response(
            $this->renderHtmlPage(
                title: 'Verifikasi Gagal',
                heading: 'Tautan Verifikasi Tidak Valid atau Kedaluwarsa',
                message: e($message),
                isError: true,
            ),
            $status,
            ['Content-Type' => 'text/html; charset=UTF-8'],
        );
    }

    private function renderHtmlPage(string $title, string $heading, string $message, bool $isError): string
    {
        $accent = $isError ? '#b91c1c' : '#15803d';
        $safeTitle = e($title);
        $safeHeading = e($heading);

        return <<<HTML
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{$safeTitle} - JapraERP</title>
</head>
<body style="font-family: Arial, Helvetica, sans-serif; background-color: #fafafa; color: #18181b; margin: 0; padding: 32px;">
    <div style="max-width: 520px; margin: 40px auto; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 12px; padding: 28px;">
        <p style="margin: 0 0 8px; font-size: 12px; font-weight: 600; color: {$accent}; text-transform: uppercase;">JapraERP Governance</p>
        <h1 style="margin: 0 0 12px; font-size: 20px;">{$safeHeading}</h1>
        <p style="margin: 0; font-size: 14px; color: #3f3f46; line-height: 1.6;">{$message}</p>
    </div>
</body>
</html>
HTML;
    }
}
