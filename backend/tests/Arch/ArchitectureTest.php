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

