<?php

declare(strict_types=1);

namespace App\Enums;

/**
 * 4 Canonical Pre-Lock Period Guard Error Codes (HTTP 422, 0-Override).
 */
enum PeriodLockErrorCode: string
{
    case PRE_LOCK_POS_OPEN_SHIFT = 'PRE_LOCK_POS_OPEN_SHIFT';
    case PRE_LOCK_UNSYNCED_OFFLINE_TX = 'PRE_LOCK_UNSYNCED_OFFLINE_TX';
    case PRE_LOCK_PENDING_ANOMALIES = 'PRE_LOCK_PENDING_ANOMALIES';
    case REOPEN_WINDOW_EXPIRED = 'REOPEN_WINDOW_EXPIRED';
}

