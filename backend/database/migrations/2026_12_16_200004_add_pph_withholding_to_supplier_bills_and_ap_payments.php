<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE supplier_bills
    ADD COLUMN IF NOT EXISTS pph_tax_mapping_id UUID NULL REFERENCES tax_mappings(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS pph_tax_category VARCHAR(20) NULL
        CHECK (pph_tax_category IS NULL OR pph_tax_category IN ('PPH_23', 'PPH_4_2', 'PPH_22')),
    ADD COLUMN IF NOT EXISTS pph_tax_object_code VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS pph_tax_rate NUMERIC(8, 4) NULL
        CHECK (pph_tax_rate IS NULL OR (pph_tax_rate >= 0 AND pph_tax_rate <= 100)),
    ADD COLUMN IF NOT EXISTS pph_dpp_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (pph_dpp_amount >= 0),
    ADD COLUMN IF NOT EXISTS pph_withheld_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (pph_withheld_amount >= 0),
    ADD COLUMN IF NOT EXISTS net_payable_amount NUMERIC(19, 4) NULL,
    ADD COLUMN IF NOT EXISTS pph_certificate_number VARCHAR(80) NULL,
    ADD COLUMN IF NOT EXISTS pph_certificate_date DATE NULL,
    ADD COLUMN IF NOT EXISTS withholding_tax_certificate_id UUID NULL REFERENCES withholding_tax_certificates(id) ON DELETE SET NULL;

UPDATE supplier_bills
SET net_payable_amount = GREATEST(total_amount - pph_withheld_amount, 0)
WHERE net_payable_amount IS NULL;

ALTER TABLE ap_payments
    ADD COLUMN IF NOT EXISTS pph_tax_mapping_id UUID NULL REFERENCES tax_mappings(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS pph_tax_category VARCHAR(20) NULL
        CHECK (pph_tax_category IS NULL OR pph_tax_category IN ('PPH_23', 'PPH_4_2', 'PPH_22')),
    ADD COLUMN IF NOT EXISTS pph_tax_object_code VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS pph_tax_rate NUMERIC(8, 4) NULL
        CHECK (pph_tax_rate IS NULL OR (pph_tax_rate >= 0 AND pph_tax_rate <= 100)),
    ADD COLUMN IF NOT EXISTS pph_dpp_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (pph_dpp_amount >= 0),
    ADD COLUMN IF NOT EXISTS pph_withheld_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (pph_withheld_amount >= 0),
    ADD COLUMN IF NOT EXISTS pph_certificate_number VARCHAR(80) NULL,
    ADD COLUMN IF NOT EXISTS pph_certificate_date DATE NULL,
    ADD COLUMN IF NOT EXISTS withholding_tax_certificate_id UUID NULL REFERENCES withholding_tax_certificates(id) ON DELETE SET NULL;
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
ALTER TABLE ap_payments
    DROP COLUMN IF EXISTS withholding_tax_certificate_id,
    DROP COLUMN IF EXISTS pph_certificate_date,
    DROP COLUMN IF EXISTS pph_certificate_number,
    DROP COLUMN IF EXISTS pph_withheld_amount,
    DROP COLUMN IF EXISTS pph_dpp_amount,
    DROP COLUMN IF EXISTS pph_tax_rate,
    DROP COLUMN IF EXISTS pph_tax_object_code,
    DROP COLUMN IF EXISTS pph_tax_category,
    DROP COLUMN IF EXISTS pph_tax_mapping_id;

ALTER TABLE supplier_bills
    DROP COLUMN IF EXISTS withholding_tax_certificate_id,
    DROP COLUMN IF EXISTS pph_certificate_date,
    DROP COLUMN IF EXISTS pph_certificate_number,
    DROP COLUMN IF EXISTS net_payable_amount,
    DROP COLUMN IF EXISTS pph_withheld_amount,
    DROP COLUMN IF EXISTS pph_dpp_amount,
    DROP COLUMN IF EXISTS pph_tax_rate,
    DROP COLUMN IF EXISTS pph_tax_object_code,
    DROP COLUMN IF EXISTS pph_tax_category,
    DROP COLUMN IF EXISTS pph_tax_mapping_id;
SQL);
    }
};
