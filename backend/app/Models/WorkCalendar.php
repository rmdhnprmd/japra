<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Symfony\Component\Uid\Uuid;

class WorkCalendar extends Model
{
    use BelongsToTenant, HasUuids;

    public $timestamps = false;

    protected $table = 'work_calendars';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'working_days',
        'workday_start',
        'workday_end',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }
}

