<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Schedule;

// 1. Approval SLA Warning & Breach Auto-Escalation (MOD-07 / L2-APR-01)
Schedule::command('japra:approvals:process-sla')
    ->everyFifteenMinutes()
    ->withoutOverlapping(14)
    ->onOneServer();

// 2. Tenant Subscription Lifecycle, Dunning & Retention Archive (L2-PLAT-03 / L2-INF-02)
Schedule::command('japra:subscriptions:process-lifecycle')
    ->dailyAt('01:00')
    ->timezone('Asia/Jakarta')
    ->withoutOverlapping(30)
    ->onOneServer();

// 3. Bank Indonesia JISDOR Daily USD/IDR Rate Sync (L2-FIN-03 / L2-INF-02)
Schedule::command('japra:finance:sync-jisdor')
    ->weekdays()
    ->dailyAt('10:15')
    ->timezone('Asia/Jakarta')
    ->withoutOverlapping(15)
    ->onOneServer();

// 4. Operational Expiry & Housekeeping (Support Sessions, Deputies, Inventory Batches, Vouchers)
Schedule::command('japra:maintenance:run-expiry')
    ->hourly()
    ->withoutOverlapping(30)
    ->onOneServer();

// 4b. CRM Loyalty Point Expiry & PSAK 72 Breakage Reversal (L2-CRM-01 / L2-INF-02)
Schedule::command('japra:crm:expire-loyalty-points')
    ->dailyAt('00:30')
    ->timezone('Asia/Jakarta')
    ->withoutOverlapping(30)
    ->onOneServer();

// 5. Token, Batch & Auth Maintenance
Schedule::command('sanctum:prune-expired --hours=168')
    ->dailyAt('02:30')
    ->timezone('Asia/Jakarta')
    ->withoutOverlapping(30)
    ->onOneServer();

Schedule::command('queue:prune-batches --hours=72')
    ->dailyAt('03:00')
    ->timezone('Asia/Jakarta')
    ->withoutOverlapping(30)
    ->onOneServer();

Schedule::command('auth:clear-resets')
    ->dailyAt('03:30')
    ->timezone('Asia/Jakarta')
    ->withoutOverlapping(15)
    ->onOneServer();
