<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Symfony\Component\Uid\Uuid;

/**
 * Global read-only canonical permission catalog (PRD 07 §6.10 & PRD 14 §2.2).
 */
class Permission extends Model
{
    use HasUuids;

    public $timestamps = false;

    protected $table = 'permissions';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'code',
        'module',
        'task_marker',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }
}

