<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP sales cancel status migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE sales_quotations
    DROP CONSTRAINT IF EXISTS sales_quotations_status_check;

ALTER TABLE sales_quotations
    ADD CONSTRAINT sales_quotations_status_check
    CHECK (status IN ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED'));

ALTER TABLE credit_notes
    DROP CONSTRAINT IF EXISTS credit_notes_status_check;

ALTER TABLE credit_notes
    ADD CONSTRAINT credit_notes_status_check
    CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'REJECTED', 'CANCELLED'));
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP sales cancel status migration requires PostgreSQL.');
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE sales_quotations
    DROP CONSTRAINT IF EXISTS sales_quotations_status_check;

ALTER TABLE sales_quotations
    ADD CONSTRAINT sales_quotations_status_check
    CHECK (status IN ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'));

ALTER TABLE credit_notes
    DROP CONSTRAINT IF EXISTS credit_notes_status_check;

ALTER TABLE credit_notes
    ADD CONSTRAINT credit_notes_status_check
    CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'REJECTED'));
SQL);
    }
};
