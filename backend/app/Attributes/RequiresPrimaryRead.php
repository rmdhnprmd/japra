<?php

declare(strict_types=1);

namespace App\Attributes;

use Attribute;

/**
 * Forces GET/HEAD read requests to execute on pgsql_write (Primary) instead of
 * pgsql_read (Read-Replica) for zero replication-lag consistency (Tech 04 §3).
 */
#[Attribute(Attribute::TARGET_METHOD | Attribute::TARGET_CLASS)]
final readonly class RequiresPrimaryRead {}

