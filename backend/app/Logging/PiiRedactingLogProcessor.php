<?php

declare(strict_types=1);

namespace App\Logging;

use App\Support\Observability\PiiScrubber;
use Monolog\LogRecord;
use Monolog\Processor\ProcessorInterface;

/**
 * Redacts UU PDP sensitive fields and credentials from Monolog records before serialization.
 */
final class PiiRedactingLogProcessor implements ProcessorInterface
{
    public function __invoke(LogRecord $record): LogRecord
    {
        $cleanMessage = PiiScrubber::scrubString($record->message);
        $cleanContext = PiiScrubber::scrubArray($record->context);
        $cleanExtra = PiiScrubber::scrubArray($record->extra);

        return $record->with(
            message: $cleanMessage,
            context: $cleanContext,
            extra: $cleanExtra,
        );
    }
}
