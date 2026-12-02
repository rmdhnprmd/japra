<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

final readonly class DocumentReminderTarget
{
    public function __construct(
        public string $documentType,
        public string $documentId,
        public string $documentNumber,
        public string $stageKey,
        public string $actionLabel,
        public ?string $branchId,
        public string $actionUrl,
        public DocumentResponsibilityResult $responsibility,
    ) {}
}
