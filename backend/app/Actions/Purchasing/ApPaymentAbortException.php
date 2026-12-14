<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;

/**
 * Internal flow-control exception ensuring clean DB::transaction rollback on domain validation blocks.
 *
 * @internal
 */
final class ApPaymentAbortException extends \RuntimeException
{
    /**
     * @param  array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}  $failure
     */
    public function __construct(public readonly array $failure)
    {
        parent::__construct($failure['message'] ?? 'AP payment aborted.');
    }
}
