<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\ChartOfAccount;
use Symfony\Component\Uid\Uuid;

/**
 * Canonical Indonesian System Chart of Accounts catalog (aligned with SampleDataSeederService & PRD 05).
 */
final class SystemCoaCatalog
{
    public const CASH = '1101';

    public const BANK = '1102';

    public const XENDIT_CLEARING = '1103';

    public const AR = '1120';

    public const SUPPLIER_OVERPAYMENT_RECEIVABLE = '1125';

    public const INVENTORY = '1130';

    public const WORK_IN_PROCESS = '1132';

    public const GOODS_IN_TRANSIT = '1135';

    public const LOGISTICS_CLAIM = '1140';

    public const EMPLOYEE_RECEIVABLE = '1145';

    public const POS_DEVICE_LOSS_SUSPENSE = '1146';

    public const VAT_INPUT = '1150';

    public const PREPAID_PPH_23 = '1152';

    public const PREPAID_PPH_4_2 = '1153';

    public const INTERBRANCH_DUE_FROM = '1190';

    public const FIXED_ASSET = '1501';

    public const ACCUMULATED_DEPRECIATION = '1502';

    public const AP = '2101';

    public const GRN_CLEARING = '2105';

    public const VAT_OUTPUT = '2110';

    public const CUSTOMER_OVERPAYMENT_LIABILITY = '2115';

    public const DISPUTED_OFFLINE_SUSPENSE = '2116';

    public const LOYALTY_POINTS_LIABILITY = '2118';

    public const PAYROLL_PAYABLE = '2120';

    public const PPH21_PAYABLE = '2121';

    public const BPJS_PAYABLE = '2122';

    public const PPH23_PAYABLE = '2123';

    public const PPH4_2_PAYABLE = '2124';

    public const PPH22_PAYABLE = '2125';

    public const INTERBRANCH_DUE_TO = '2190';

    public const PAID_IN_CAPITAL = '3101';

    public const RETAINED_EARNINGS = '3201';

    public const OPENING_BALANCE_EQUITY = '3999';

    public const SALES_REVENUE = '4101';

    public const SALES_RETURNS = '4102';

    public const POS_PROMOTIONAL_DISCOUNT = '4103';

    public const PROJECT_REVENUE = '4104';

    public const OTHER_INCOME = '4201';

    public const FX_GAIN = '4205';

    public const ASSET_DISPOSAL_GAIN = '4206';

    public const COGS = '5101';

    public const COGS_VARIANCE = '5102';

    public const INVENTORY_SHRINKAGE = '5103';

    public const MANUFACTURING_SCRAP_EXPENSE = '5104';

    public const MANUFACTURING_OVERHEAD_APPLIED = '5105';

    public const PURCHASE_PRICE_VARIANCE = '5106';

    public const BANK_ADMIN_EXPENSE = '6101';

    public const OPERATING_EXPENSE = '6102';

    public const BAD_DEBT_EXPENSE = '6105';

    public const CASH_SHORTAGE_EXPENSE = '6106';

    public const FX_LOSS = '6108';

    public const ASSET_DISPOSAL_LOSS = '6109';

    public const SALARY_EXPENSE = '6201';

    public const BPJS_EMPLOYER_EXPENSE = '6202';

    public const DEPRECIATION_EXPENSE = '6301';

    public const MAINTENANCE_EXPENSE = '6302';

    /**
     * Add-on accounts provisioned lazily via ensureAccount() during write transactions
     * rather than eagerly seeded into every tenant's default CoA table.
     *
     * @var list<string>
     */
    private const ON_DEMAND_ADDON_CODES = [
        self::SUPPLIER_OVERPAYMENT_RECEIVABLE,
        self::PREPAID_PPH_23,
        self::PREPAID_PPH_4_2,
        self::PPH23_PAYABLE,
        self::PPH4_2_PAYABLE,
        self::PPH22_PAYABLE,
        self::PURCHASE_PRICE_VARIANCE,
        self::RETAINED_EARNINGS,
        self::FIXED_ASSET,
        self::ACCUMULATED_DEPRECIATION,
        self::ASSET_DISPOSAL_GAIN,
        self::ASSET_DISPOSAL_LOSS,
        self::DEPRECIATION_EXPENSE,
        self::MAINTENANCE_EXPENSE,
    ];

    /**
     * @return array<string, array{name: string, type: string, interbranch: bool}>
     */
    public static function definitions(): array
    {
        return [
            self::CASH => ['name' => 'Kas Cabang', 'type' => 'ASSET', 'interbranch' => false],
            self::BANK => ['name' => 'Bank Operasional', 'type' => 'ASSET', 'interbranch' => false],
            self::XENDIT_CLEARING => ['name' => 'Kliring Xendit / Payment Gateway', 'type' => 'ASSET', 'interbranch' => false],
            self::AR => ['name' => 'Piutang Usaha', 'type' => 'ASSET', 'interbranch' => false],
            self::SUPPLIER_OVERPAYMENT_RECEIVABLE => ['name' => 'Piutang Kelebihan Bayar / Kredit Pemasok', 'type' => 'ASSET', 'interbranch' => false],
            self::INVENTORY => ['name' => 'Persediaan Barang Dagang', 'type' => 'ASSET', 'interbranch' => false],
            self::WORK_IN_PROCESS => ['name' => 'Persediaan Barang Dalam Proses (WIP)', 'type' => 'ASSET', 'interbranch' => false],
            self::GOODS_IN_TRANSIT => ['name' => 'Persediaan Dalam Perjalanan', 'type' => 'ASSET', 'interbranch' => false],
            self::LOGISTICS_CLAIM => ['name' => 'Piutang Klaim Logistik / Ekspedisi', 'type' => 'ASSET', 'interbranch' => false],
            self::EMPLOYEE_RECEIVABLE => ['name' => 'Piutang Karyawan (Klaim Kasir)', 'type' => 'ASSET', 'interbranch' => false],
            self::POS_DEVICE_LOSS_SUSPENSE => ['name' => 'Unreconciled POS Device Loss / Suspense', 'type' => 'ASSET', 'interbranch' => false],
            self::VAT_INPUT => ['name' => 'PPN Masukan', 'type' => 'ASSET', 'interbranch' => false],
            self::PREPAID_PPH_23 => ['name' => 'PPh 23 Dibayar Dimuka', 'type' => 'ASSET', 'interbranch' => false],
            self::PREPAID_PPH_4_2 => ['name' => 'PPh Final 4(2) Dibayar Dimuka', 'type' => 'ASSET', 'interbranch' => false],
            self::INTERBRANCH_DUE_FROM => ['name' => 'Piutang Antar Cabang (Due From)', 'type' => 'ASSET', 'interbranch' => true],
            self::FIXED_ASSET => ['name' => 'Aset Tetap', 'type' => 'ASSET', 'interbranch' => false],
            self::ACCUMULATED_DEPRECIATION => ['name' => 'Akumulasi Penyusutan Aset Tetap', 'type' => 'ASSET', 'interbranch' => false],
            self::AP => ['name' => 'Utang Usaha', 'type' => 'LIABILITY', 'interbranch' => false],
            self::GRN_CLEARING => ['name' => 'Utang Penerimaan Belum Ditagih (GRN Clearing)', 'type' => 'LIABILITY', 'interbranch' => false],
            self::VAT_OUTPUT => ['name' => 'Utang Pajak / PPN Keluaran', 'type' => 'LIABILITY', 'interbranch' => false],
            self::CUSTOMER_OVERPAYMENT_LIABILITY => ['name' => 'Kewajiban Kelebihan Bayar Pembeli', 'type' => 'LIABILITY', 'interbranch' => false],
            self::DISPUTED_OFFLINE_SUSPENSE => ['name' => 'Disputed Offline POS Transactions / Suspense', 'type' => 'LIABILITY', 'interbranch' => false],
            self::LOYALTY_POINTS_LIABILITY => ['name' => 'Kewajiban Poin Loyalitas Pelanggan (PSAK 72)', 'type' => 'LIABILITY', 'interbranch' => false],
            self::PAYROLL_PAYABLE => ['name' => 'Hutang Gaji Tertunda', 'type' => 'LIABILITY', 'interbranch' => false],
            self::PPH21_PAYABLE => ['name' => 'Hutang PPh 21 Karyawan', 'type' => 'LIABILITY', 'interbranch' => false],
            self::BPJS_PAYABLE => ['name' => 'Hutang Iuran BPJS', 'type' => 'LIABILITY', 'interbranch' => false],
            self::PPH23_PAYABLE => ['name' => 'Utang PPh Pasal 23', 'type' => 'LIABILITY', 'interbranch' => false],
            self::PPH4_2_PAYABLE => ['name' => 'Utang PPh Final Pasal 4(2)', 'type' => 'LIABILITY', 'interbranch' => false],
            self::PPH22_PAYABLE => ['name' => 'Utang PPh Pasal 22', 'type' => 'LIABILITY', 'interbranch' => false],
            self::INTERBRANCH_DUE_TO => ['name' => 'Utang Antar Cabang (Due To)', 'type' => 'LIABILITY', 'interbranch' => true],
            self::PAID_IN_CAPITAL => ['name' => 'Modal Disetor', 'type' => 'EQUITY', 'interbranch' => false],
            self::RETAINED_EARNINGS => ['name' => 'Laba Ditahan (Retained Earnings)', 'type' => 'EQUITY', 'interbranch' => false],
            self::OPENING_BALANCE_EQUITY => ['name' => 'Opening Balance Equity', 'type' => 'EQUITY', 'interbranch' => false],
            self::SALES_REVENUE => ['name' => 'Pendapatan Penjualan', 'type' => 'REVENUE', 'interbranch' => false],
            self::SALES_RETURNS => ['name' => 'Retur & Potongan Penjualan', 'type' => 'REVENUE', 'interbranch' => false],
            self::POS_PROMOTIONAL_DISCOUNT => ['name' => 'Diskon Promosi & Penyesuaian POS', 'type' => 'REVENUE', 'interbranch' => false],
            self::PROJECT_REVENUE => ['name' => 'Pendapatan Jasa & Proyek', 'type' => 'REVENUE', 'interbranch' => false],
            self::OTHER_INCOME => ['name' => 'Pendapatan Lain-Lain (Selisih Lebih Kas)', 'type' => 'REVENUE', 'interbranch' => false],
            self::FX_GAIN => ['name' => 'Pendapatan Selisih Kurs (FX Gain)', 'type' => 'REVENUE', 'interbranch' => false],
            self::ASSET_DISPOSAL_GAIN => ['name' => 'Keuntungan Pelepasan Aset Tetap', 'type' => 'REVENUE', 'interbranch' => false],
            self::COGS => ['name' => 'Harga Pokok Penjualan (COGS)', 'type' => 'COGS', 'interbranch' => false],
            self::COGS_VARIANCE => ['name' => 'Selisih HPP / COGS Variance', 'type' => 'COGS', 'interbranch' => false],
            self::INVENTORY_SHRINKAGE => ['name' => 'Selisih & Susut Persediaan', 'type' => 'COGS', 'interbranch' => false],
            self::MANUFACTURING_SCRAP_EXPENSE => ['name' => 'Beban Limbah & Scrap Produksi', 'type' => 'COGS', 'interbranch' => false],
            self::MANUFACTURING_OVERHEAD_APPLIED => ['name' => 'Alokasi Overhead & Tenaga Kerja Produksi', 'type' => 'COGS', 'interbranch' => false],
            self::PURCHASE_PRICE_VARIANCE => ['name' => 'Selisih Harga Beli / Varians Standar', 'type' => 'EXPENSE', 'interbranch' => false],
            self::BANK_ADMIN_EXPENSE => ['name' => 'Beban Administrasi Bank & MDR', 'type' => 'EXPENSE', 'interbranch' => false],
            self::OPERATING_EXPENSE => ['name' => 'Beban Operasional Umum', 'type' => 'EXPENSE', 'interbranch' => false],
            self::BAD_DEBT_EXPENSE => ['name' => 'Beban Piutang Tak Tertagih', 'type' => 'EXPENSE', 'interbranch' => false],
            self::CASH_SHORTAGE_EXPENSE => ['name' => 'Beban Selisih Kurang Kas', 'type' => 'EXPENSE', 'interbranch' => false],
            self::FX_LOSS => ['name' => 'Beban Selisih Kurs (FX Loss)', 'type' => 'EXPENSE', 'interbranch' => false],
            self::ASSET_DISPOSAL_LOSS => ['name' => 'Kerugian Pelepasan Aset Tetap', 'type' => 'EXPENSE', 'interbranch' => false],
            self::SALARY_EXPENSE => ['name' => 'Beban Gaji & Tunjangan', 'type' => 'EXPENSE', 'interbranch' => false],
            self::BPJS_EMPLOYER_EXPENSE => ['name' => 'Beban BPJS Perusahaan', 'type' => 'EXPENSE', 'interbranch' => false],
            self::DEPRECIATION_EXPENSE => ['name' => 'Beban Penyusutan Aset Tetap', 'type' => 'EXPENSE', 'interbranch' => false],
            self::MAINTENANCE_EXPENSE => ['name' => 'Beban Pemeliharaan & Perbaikan Aset', 'type' => 'EXPENSE', 'interbranch' => false],
        ];
    }

    public function ensureAccount(string $tenantId, string $code): ChartOfAccount
    {
        $existing = ChartOfAccount::query()
            ->where('tenant_id', $tenantId)
            ->where('code', $code)
            ->first();

        if ($existing instanceof ChartOfAccount) {
            return $existing;
        }

        $def = self::definitions()[$code] ?? throw new \InvalidArgumentException("Unknown COA code [{$code}].");

        return ChartOfAccount::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => null,
            'code' => $code,
            'name' => $def['name'],
            'account_type' => $def['type'],
            'is_interbranch_clearing' => $def['interbranch'],
            'is_system_account' => true,
        ]);
    }

    public function ensureAllSystemAccounts(string $tenantId): void
    {
        $existingCodes = ChartOfAccount::query()
            ->where('tenant_id', $tenantId)
            ->pluck('code')
            ->all();

        $existingSet = array_flip($existingCodes);

        foreach (self::definitions() as $code => $def) {
            $codeStr = (string) $code;
            if (in_array($codeStr, self::ON_DEMAND_ADDON_CODES, true) || isset($existingSet[$codeStr])) {
                continue;
            }

            ChartOfAccount::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => null,
                'code' => $codeStr,
                'name' => $def['name'],
                'account_type' => $def['type'],
                'is_interbranch_clearing' => $def['interbranch'],
                'is_system_account' => true,
            ]);
        }
    }
}
