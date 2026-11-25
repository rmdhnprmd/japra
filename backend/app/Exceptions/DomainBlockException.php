<?php

declare(strict_types=1);

namespace App\Exceptions;

use App\Data\StructuredBlockPayload;
use RuntimeException;

/**
 * Signals an intentional deterministic governance/period/SoD block inside a DB transaction
 * so the transaction rolls back cleanly and controllers return the canonical StructuredBlockPayload.
 */
final class DomainBlockException extends RuntimeException
{
    public function __construct(
        public readonly StructuredBlockPayload $payload,
        public readonly int $httpStatus = 403,
    ) {
        parent::__construct($payload->userMessage);
    }
}
