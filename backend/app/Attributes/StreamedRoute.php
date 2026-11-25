<?php

declare(strict_types=1);

namespace App\Attributes;

use Attribute;

/**
 * Marks a streaming export endpoint so TenantScope does not hold a single long-lived
 * PostgreSQL transaction open across the HTTP stream; instead the handler executes
 * keyset-paginated 1,000-row chunks in short read-only transactions on pgsql_read (PRD 16 §1.1).
 */
#[Attribute(Attribute::TARGET_METHOD | Attribute::TARGET_CLASS)]
final readonly class StreamedRoute {}

