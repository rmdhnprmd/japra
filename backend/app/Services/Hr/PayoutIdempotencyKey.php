<?php

declare(strict_types=1);

namespace App\Services\Hr;

use Symfony\Component\Uid\Uuid;

final class PayoutIdempotencyKey
{
    private const NAMESPACE_UUID = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

    public static function forBatch(string $payrollBatchId, string $channel): string
    {
        return Uuid::v5(
            Uuid::fromString(self::NAMESPACE_UUID),
            sprintf('japra-payroll-batch:%s:%s', $payrollBatchId, strtoupper(trim($channel))),
        )->toRfc4122();
    }

    public static function forItem(string $payrollBatchId, string $payrollBatchItemId, int $retryCount = 0): string
    {
        return Uuid::v5(
            Uuid::fromString(self::NAMESPACE_UUID),
            sprintf('japra-payroll-disb:%s:%s:%d', $payrollBatchId, $payrollBatchItemId, $retryCount),
        )->toRfc4122();
    }
}
