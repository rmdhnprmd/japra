<?php

declare(strict_types=1);

namespace App\Jobs\Hr;

use App\Mail\PayslipMail;
use App\Models\PayrollBatch;
use App\Models\PayrollBatchItem;
use App\Models\PayslipDistribution;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\TenantSessionService;
use App\Services\Hr\PayslipPdfService;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use App\Support\Observability\PiiScrubber;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Symfony\Component\Uid\Uuid;

/**
 * Asynchronously distributes encrypted/plain employee Payslip (Slip Gaji) PDFs via
 * EMAIL and/or WHATSAPP with per-employee tracking (`PENDING` / `SENT` / `FAILED`),
 * idempotency (skips already SENT unless force_resend), and strict PII-safe logging.
 */
final class DistributePayslipsJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public int $backoff = 10;

    /**
     * @param  list<string>  $channels
     * @param  list<string>|null  $itemIds
     */
    public function __construct(
        public readonly string $tenantId,
        public readonly string $batchId,
        public readonly ?string $actorId = null,
        public readonly array $channels = ['EMAIL'],
        public readonly ?array $itemIds = null,
        public readonly bool $forceResend = false,
        public readonly ?string $passwordModeOverride = null,
    ) {}

    public function handle(
        TenantSessionService $tenantSession,
        PayslipPdfService $pdfService,
        NotificationDispatcher $notifications,
        SecurityAuditLogger $auditLogger,
    ): void {
        $tenantSession->runAsTenant($this->tenantId, function () use ($pdfService, $notifications, $auditLogger): void {
            /** @var Tenant|null $tenant */
            $tenant = Tenant::query()->find($this->tenantId);
            if (! $tenant instanceof Tenant) {
                return;
            }

            /** @var PayrollBatch|null $batch */
            $batch = PayrollBatch::query()
                ->where('tenant_id', $this->tenantId)
                ->with(['branch.businessUnit', 'items.employee'])
                ->find($this->batchId);

            if (! $batch instanceof PayrollBatch) {
                return;
            }

            $actor = $this->actorId !== null
                ? User::query()->where('tenant_id', $this->tenantId)->find($this->actorId)
                : null;

            $requestedChannels = array_values(array_unique(array_filter(
                array_map(static fn (string $c): string => strtoupper(trim($c)), $this->channels),
                static fn (string $c): bool => in_array($c, ['EMAIL', 'WHATSAPP'], true),
            )));
            if ($requestedChannels === []) {
                $requestedChannels = ['EMAIL'];
            }

            $items = $batch->items;
            if ($this->itemIds !== null && $this->itemIds !== []) {
                $allowedIds = array_map('strval', $this->itemIds);
                $items = $items->filter(static fn (PayrollBatchItem $it): bool => in_array($it->id, $allowedIds, true));
            }

            $companyName = trim((string) ($tenant->display_name ?: $tenant->legal_name ?: 'JapraERP'));
            $sentCount = 0;
            $failedCount = 0;
            $skippedCount = 0;

            foreach ($items as $item) {
                $emp = $item->employee;
                if ($emp === null) {
                    continue;
                }

                $rendered = null;

                foreach ($requestedChannels as $channel) {
                    $existing = PayslipDistribution::query()
                        ->where('tenant_id', $this->tenantId)
                        ->where('payroll_batch_item_id', $item->id)
                        ->where('channel', $channel)
                        ->first();

                    if ($existing instanceof PayslipDistribution && $existing->status === 'SENT' && ! $this->forceResend) {
                        $skippedCount++;

                        continue;
                    }

                    $recipientMasked = $channel === 'EMAIL'
                        ? $this->maskEmail($emp->contact_email)
                        : $this->maskPhone($emp->phone_number);

                    $distribution = $existing ?? new PayslipDistribution([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $this->tenantId,
                        'branch_id' => $batch->branch_id,
                        'payroll_batch_id' => $batch->id,
                        'payroll_batch_item_id' => $item->id,
                        'employee_id' => $emp->id,
                        'channel' => $channel,
                        'idempotency_key' => sprintf('%s:%s:%s', $batch->id, $item->id, $channel),
                    ]);

                    $distribution->forceFill([
                        'status' => 'PENDING',
                        'recipient_masked' => $recipientMasked,
                        'dispatched_by' => $this->actorId,
                        'attempt_count' => (int) $distribution->attempt_count + 1,
                        'last_attempt_at' => now(),
                        'failure_reason' => null,
                    ])->save();

                    try {
                        if ($rendered === null) {
                            $rendered = $pdfService->generate(
                                tenant: $tenant,
                                batch: $batch,
                                item: $item,
                                actor: $actor,
                                passwordModeOverride: $this->passwordModeOverride,
                                purpose: 'PAYSLIP_BULK_DISTRIBUTION',
                            );
                        }

                        if ($channel === 'EMAIL') {
                            $email = trim((string) ($emp->contact_email ?? ''));
                            if ($email === '' || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                                throw new \RuntimeException('MISSING_OR_INVALID_EMPLOYEE_EMAIL');
                            }

                            Mail::to($email)->send(new PayslipMail(
                                companyName: $companyName,
                                employeeName: $emp->full_name,
                                periodYearMonth: $batch->period_year_month,
                                runType: (string) ($batch->run_type ?: 'MONTHLY'),
                                batchNumber: $batch->batch_number,
                                attachmentFilename: $rendered['filename'],
                                pdfBytes: $rendered['pdf_bytes'],
                                passwordProtected: $rendered['password_protected'],
                                passwordHint: $rendered['password_hint'],
                            ));

                            $providerMsgId = 'mail-'.substr(Uuid::v7()->toRfc4122(), 0, 12);
                        } else {
                            $providerMsgId = $this->sendWhatsappNotification(
                                tenant: $tenant,
                                batch: $batch,
                                item: $item,
                                employeePhone: $emp->phone_number,
                                employeeName: $emp->full_name,
                                employeeUserId: $emp->user_id,
                                companyName: $companyName,
                                passwordProtected: $rendered['password_protected'],
                                passwordHint: $rendered['password_hint'],
                                notifications: $notifications,
                            );
                        }

                        $distribution->forceFill([
                            'status' => 'SENT',
                            'password_mode' => $rendered['password_mode'],
                            'provider_message_id' => $providerMsgId,
                            'failure_reason' => null,
                            'sent_at' => now(),
                        ])->save();
                        $sentCount++;
                    } catch (\Throwable $e) {
                        $safeReason = PiiScrubber::scrubString($e->getMessage());
                        $distribution->forceFill([
                            'status' => 'FAILED',
                            'password_mode' => $rendered['password_mode'] ?? 'NONE',
                            'failure_reason' => mb_substr($safeReason, 0, 240),
                        ])->save();
                        $failedCount++;

                        Log::warning('hr.payslip.distribution_failed', [
                            'tenant_id' => $this->tenantId,
                            'payroll_batch_id' => $batch->id,
                            'payroll_batch_item_id' => $item->id,
                            'channel' => $channel,
                            'error_code' => $safeReason === 'MISSING_OR_INVALID_EMPLOYEE_EMAIL' ? $safeReason : 'DELIVERY_FAILED',
                        ]);
                    }
                }
            }

            $auditLogger->logTenantEvent(
                tenantId: $this->tenantId,
                branchId: $batch->branch_id,
                actorId: $this->actorId,
                eventType: 'PAYSLIP_DISTRIBUTION_PROCESSED',
                targetType: 'payroll_batch',
                targetId: $batch->id,
                auditMetadata: [
                    'channels' => $requestedChannels,
                    'sent_count' => $sentCount,
                    'failed_count' => $failedCount,
                    'skipped_count' => $skippedCount,
                ],
            );
        });
    }

    private function sendWhatsappNotification(
        Tenant $tenant,
        PayrollBatch $batch,
        PayrollBatchItem $item,
        ?string $employeePhone,
        string $employeeName,
        ?string $employeeUserId,
        string $companyName,
        bool $passwordProtected,
        string $passwordHint,
        NotificationDispatcher $notifications,
    ): string {
        $normalizedPhone = $this->normalizeWhatsappPhone($employeePhone);
        if ($normalizedPhone === null) {
            throw new \RuntimeException('MISSING_OR_INVALID_EMPLOYEE_PHONE');
        }

        $signedUrl = URL::temporarySignedRoute(
            'public.hr.payroll.payslip.pdf',
            now()->addDays(7),
            ['batchId' => $batch->id, 'itemId' => $item->id, 'tenant' => $tenant->id],
        );

        $typeLabel = strtoupper((string) ($batch->run_type ?: 'MONTHLY')) === 'THR' ? 'THR' : 'Gaji';
        $message = sprintf(
            '[%s] Halo %s, Slip %s periode %s (%s) sudah tersedia. Unduh PDF (berlaku 7 hari): %s%s',
            $companyName,
            $employeeName,
            $typeLabel,
            $batch->period_year_month,
            $batch->batch_number,
            $signedUrl,
            $passwordProtected ? " | Password PDF: {$passwordHint}." : '',
        );

        $endpoint = trim((string) config('services.whatsapp.endpoint', ''));
        $token = trim((string) config('services.whatsapp.token', ''));

        if ($endpoint !== '') {
            $req = Http::acceptJson()->timeout(10);
            if ($token !== '') {
                $req = $req->withToken($token);
            }

            $response = $req->post($endpoint, [
                'to' => $normalizedPhone,
                'sender' => config('services.whatsapp.sender'),
                'type' => 'text',
                'message' => $message,
                'metadata' => [
                    'payroll_batch_id' => $batch->id,
                    'payroll_batch_item_id' => $item->id,
                ],
            ]);

            if (! $response->successful()) {
                throw new \RuntimeException('WHATSAPP_GATEWAY_HTTP_'.$response->status());
            }

            $body = $response->json();

            return is_array($body) && isset($body['message_id'])
                ? (string) $body['message_id']
                : 'wa-'.substr(Uuid::v7()->toRfc4122(), 0, 12);
        }

        if (app()->environment('production')) {
            throw new \RuntimeException('WHATSAPP_GATEWAY_NOT_CONFIGURED');
        }

        if ($employeeUserId !== null && $employeeUserId !== '') {
            $notifications->notifyUsers($tenant->id, [$employeeUserId], [
                'branch_id' => $batch->branch_id,
                'category' => 'HR_PAYSLIP',
                'severity' => 'INFO',
                'title' => "Slip {$typeLabel} {$batch->period_year_month} Tersedia",
                'body' => $passwordProtected
                    ? "Slip gaji {$batch->batch_number} tersedia ({$passwordHint})."
                    : "Slip gaji {$batch->batch_number} tersedia untuk diunduh.",
                'action_url' => '/erp/hr/payroll',
                'target_type' => 'payroll_batch',
                'target_id' => $batch->id,
                'dedupe_key' => "payslip-wa:{$item->id}:{$batch->period_year_month}",
            ]);
        }

        return 'wa-internal-'.substr(Uuid::v7()->toRfc4122(), 0, 12);
    }

    private function normalizeWhatsappPhone(?string $raw): ?string
    {
        $digits = preg_replace('/[^0-9]/', '', (string) ($raw ?? '')) ?? '';
        if (strlen($digits) < 9 || strlen($digits) > 16) {
            return null;
        }
        if (str_starts_with($digits, '0')) {
            return '62'.substr($digits, 1);
        }

        return $digits;
    }

    private function maskEmail(?string $email): ?string
    {
        $clean = $email !== null ? trim($email) : '';
        if ($clean === '' || ! str_contains($clean, '@')) {
            return null;
        }
        [$local, $domain] = explode('@', $clean, 2);
        $prefix = mb_substr($local, 0, min(2, mb_strlen($local)));

        return "{$prefix}***@{$domain}";
    }

    private function maskPhone(?string $phone): ?string
    {
        $digits = preg_replace('/[^0-9]/', '', (string) ($phone ?? '')) ?? '';
        if (strlen($digits) < 6) {
            return null;
        }

        return substr($digits, 0, 4).str_repeat('*', max(2, strlen($digits) - 7)).substr($digits, -3);
    }
}
