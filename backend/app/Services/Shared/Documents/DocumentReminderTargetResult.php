<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

final readonly class DocumentReminderTargetResult
{
    private function __construct(
        public bool $ok,
        public ?DocumentReminderTarget $target = null,
        public int $status = 200,
        public ?string $error = null,
        public ?string $message = null,
    ) {}

    public static function ok(DocumentReminderTarget $target): self
    {
        return new self(ok: true, target: $target, status: 200);
    }

    public static function failure(int $status, string $error, string $message): self
    {
        return new self(
            ok: false,
            target: null,
            status: $status,
            error: $error,
            message: $message,
        );
    }
}
