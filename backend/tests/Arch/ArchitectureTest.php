<?php

declare(strict_types=1);

arch('enums are backed string enums with strict types')
    ->expect('App\Enums')
    ->toBeEnums()
    ->toBeStringBackedEnums()
    ->toUseStrictTypes();

arch('data transfer objects use strict types and are readonly')
    ->expect('App\Data')
    ->toBeReadonly()
    ->toUseStrictTypes();

test('migrations never declare ON DELETE RESTRICT to keep Tiered Hard Purge deadlock-free', function (): void {
    $files = glob(dirname(__DIR__, 2).'/database/migrations/*.php') ?: [];
    $offenders = [];

    foreach ($files as $file) {
        $sql = file_get_contents($file);
        if ($sql !== false && preg_match('/ON\s+DELETE\s+RESTRICT/i', $sql) === 1) {
            $offenders[] = basename($file);
        }
    }

    expect($offenders)->toBe([]);
});

