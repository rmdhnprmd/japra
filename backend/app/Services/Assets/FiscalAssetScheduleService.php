<?php

declare(strict_types=1);

namespace App\Services\Assets;

use App\Models\AssetDepreciationLine;
use App\Models\AssetFiscalSchedule;
use App\Models\FixedAsset;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Computes & persists Indonesian Tax Depreciation Schedules per UU PPh Pasal 11
 * (Kelompok 1-4 Non-Bangunan & Bangunan Permanen / Non-Permanen),
 * compares Commercial (PSAK 16) vs Fiscal depreciation, and exports
 * formula-injection-safe SPT Badan reconciliation reports.
 */
final class FiscalAssetScheduleService
{
    private const UTF8_BOM = "\xEF\xBB\xBF";

    /**
     * UU PPh Pasal 11 statutory groups, useful life (years), and annual rates.
     *
     * @var array<string, array{label: string, years: int, sl_rate: float, db_rate: ?float, allows_db: bool}>
     */
    public const FISCAL_GROUPS = [
        'KEL_1' => [
            'label' => 'Kelompok 1 — Harta Berwujud Bukan Bangunan (4 Tahun)',
            'years' => 4,
            'sl_rate' => 0.25,
            'db_rate' => 0.50,
            'allows_db' => true,
        ],
        'KEL_2' => [
            'label' => 'Kelompok 2 — Harta Berwujud Bukan Bangunan (8 Tahun)',
            'years' => 8,
            'sl_rate' => 0.125,
            'db_rate' => 0.25,
            'allows_db' => true,
        ],
        'KEL_3' => [
            'label' => 'Kelompok 3 — Harta Berwujud Bukan Bangunan (16 Tahun)',
            'years' => 16,
            'sl_rate' => 0.0625,
            'db_rate' => 0.125,
            'allows_db' => true,
        ],
        'KEL_4' => [
            'label' => 'Kelompok 4 — Harta Berwujud Bukan Bangunan (20 Tahun)',
            'years' => 20,
            'sl_rate' => 0.05,
            'db_rate' => 0.10,
            'allows_db' => true,
        ],
        'BANGUNAN_PERMANEN' => [
            'label' => 'Bangunan Permanen (20 Tahun — Garis Lurus)',
            'years' => 20,
            'sl_rate' => 0.05,
            'db_rate' => null,
            'allows_db' => false,
        ],
        'BANGUNAN_NON_PERMANEN' => [
            'label' => 'Bangunan Tidak Permanen (10 Tahun — Garis Lurus)',
            'years' => 10,
            'sl_rate' => 0.10,
            'db_rate' => null,
            'allows_db' => false,
        ],
    ];

    /**
     * Validates and resolves fiscal group, method, useful life years, and statutory annual rate.
     *
     * @return array{ok: true, fiscal_group: ?string, fiscal_method: ?string, years: ?int, rate: ?float}|array{ok: false, status: int, error: string, message: string}
     */
    public function validateAndResolveConfig(?string $fiscalGroup, ?string $fiscalMethod): array
    {
        $group = $fiscalGroup !== null && trim($fiscalGroup) !== '' ? strtoupper(trim($fiscalGroup)) : null;
        if ($group === null) {
            return [
                'ok' => true,
                'fiscal_group' => null,
                'fiscal_method' => null,
                'years' => null,
                'rate' => null,
            ];
        }

        if (! isset(self::FISCAL_GROUPS[$group])) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_FISCAL_GROUP',
                'message' => "Unsupported UU PPh Pasal 11 fiscal group [{$group}].",
            ];
        }

        $spec = self::FISCAL_GROUPS[$group];
        $method = $fiscalMethod !== null && trim($fiscalMethod) !== ''
            ? strtoupper(trim($fiscalMethod))
            : 'FISCAL_STRAIGHT_LINE';

        if (! in_array($method, ['FISCAL_STRAIGHT_LINE', 'FISCAL_DECLINING_BALANCE'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_FISCAL_METHOD',
                'message' => "Unsupported fiscal depreciation method [{$method}].",
            ];
        }

        if ($method === 'FISCAL_DECLINING_BALANCE' && ! $spec['allows_db']) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'FISCAL_DECLINING_NOT_ALLOWED_FOR_BUILDING',
                'message' => 'Berdasarkan UU PPh Pasal 11, kelompok Bangunan Permanen dan Bangunan Tidak Permanen hanya dapat menggunakan metode Garis Lurus (FISCAL_STRAIGHT_LINE).',
            ];
        }

        $rate = $method === 'FISCAL_DECLINING_BALANCE'
            ? (float) $spec['db_rate']
            : (float) $spec['sl_rate'];

        return [
            'ok' => true,
            'fiscal_group' => $group,
            'fiscal_method' => $method,
            'years' => $spec['years'],
            'rate' => $rate,
        ];
    }

    /**
     * Rebuilds and persists asset_fiscal_schedules rows for a FixedAsset inside a transaction.
     *
     * @return Collection<int, AssetFiscalSchedule>
     */
    public function rebuildScheduleForAsset(FixedAsset $asset): Collection
    {
        AssetFiscalSchedule::query()
            ->where('tenant_id', $asset->tenant_id)
            ->where('asset_id', $asset->id)
            ->delete();

        if ($asset->fiscal_group === null || $asset->fiscal_depreciation_method === null) {
            $asset->forceFill([
                'fiscal_accumulated_depreciation' => '0.0000',
                'fiscal_net_book_value' => null,
            ])->save();

            return collect();
        }

        $spec = self::FISCAL_GROUPS[$asset->fiscal_group] ?? null;
        if ($spec === null) {
            return collect();
        }

        $years = (int) ($asset->fiscal_useful_life_years ?: $spec['years']);
        $method = (string) $asset->fiscal_depreciation_method;
        $rate = (float) ($asset->fiscal_rate ?: ($method === 'FISCAL_DECLINING_BALANCE' ? $spec['db_rate'] : $spec['sl_rate']));
        $cost = round((float) $asset->acquisition_cost, 4);

        $startDate = $asset->in_service_date ?? $asset->acquisition_date ?? now();
        $startYear = (int) $startDate->year;
        $startMonth = (int) $startDate->month;
        $monthsInFirstYear = 13 - $startMonth;
        $totalCalendarYears = $startMonth === 1 ? $years : $years + 1;

        $postedCommercialByYear = $this->loadPostedCommercialByYear($asset);
        $projectedCommercialByYear = $this->projectCommercialByYear($asset, $startDate);

        $fiscalAcc = 0.0;
        $currentYear = (int) now()->year;
        $currentYearAcc = 0.0;
        $currentYearNbv = $cost;
        $created = collect();

        for ($idx = 1; $idx <= $totalCalendarYears; $idx++) {
            $fiscalYear = $startYear + $idx - 1;
            $openingNbv = round(max(0.0, $cost - $fiscalAcc), 4);

            if ($idx === $totalCalendarYears) {
                // UU PPh Pasal 11: sisa nilai buku pada tahun terakhir masa manfaat disusutkan sekaligus
                $fiscalDep = $openingNbv;
            } elseif ($idx === 1 && $startMonth > 1) {
                $proRata = $monthsInFirstYear / 12.0;
                $raw = $method === 'FISCAL_DECLINING_BALANCE'
                    ? $openingNbv * $rate * $proRata
                    : $cost * $rate * $proRata;
                $fiscalDep = round(min($raw, $openingNbv), 4);
            } else {
                $raw = $method === 'FISCAL_DECLINING_BALANCE'
                    ? $openingNbv * $rate
                    : $cost * $rate;
                $fiscalDep = round(min($raw, $openingNbv), 4);
            }

            $fiscalAcc = round($fiscalAcc + $fiscalDep, 4);
            $closingNbv = round(max(0.0, $cost - $fiscalAcc), 4);

            $commercialDep = round(
                isset($postedCommercialByYear[$fiscalYear]) && $postedCommercialByYear[$fiscalYear] > 0.0
                    ? $postedCommercialByYear[$fiscalYear]
                    : ($projectedCommercialByYear[$fiscalYear] ?? 0.0),
                4,
            );
            $correction = round($commercialDep - $fiscalDep, 4);
            $correctionType = $correction > 0.0001
                ? 'POSITIVE'
                : ($correction < -0.0001 ? 'NEGATIVE' : 'NONE');

            $row = AssetFiscalSchedule::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $asset->tenant_id,
                'branch_id' => $asset->branch_id,
                'asset_id' => $asset->id,
                'fiscal_year' => $fiscalYear,
                'year_index' => $idx,
                'fiscal_group' => $asset->fiscal_group,
                'fiscal_method' => $method,
                'fiscal_rate' => number_format($rate, 4, '.', ''),
                'opening_fiscal_nbv' => number_format($openingNbv, 4, '.', ''),
                'fiscal_depreciation_amount' => number_format($fiscalDep, 4, '.', ''),
                'closing_fiscal_accumulated' => number_format($fiscalAcc, 4, '.', ''),
                'closing_fiscal_nbv' => number_format($closingNbv, 4, '.', ''),
                'commercial_depreciation_amount' => number_format($commercialDep, 4, '.', ''),
                'fiscal_correction_amount' => number_format($correction, 4, '.', ''),
                'correction_type' => $correctionType,
                'is_sample_data' => (bool) $asset->is_sample_data,
            ]);

            $created->push($row);

            if ($fiscalYear <= $currentYear) {
                $currentYearAcc = $fiscalAcc;
                $currentYearNbv = $closingNbv;
            }
        }

        $asset->forceFill([
            'fiscal_accumulated_depreciation' => number_format($currentYearAcc, 4, '.', ''),
            'fiscal_net_book_value' => number_format($currentYearNbv, 4, '.', ''),
        ])->save();

        return $created;
    }

    /**
     * Builds the Dual-Book (PSAK 16 Commercial vs UU PPh Pasal 11 Fiscal) schedule payload for one asset.
     *
     * @return array<string, mixed>
     */
    public function dualBookForAsset(FixedAsset $asset): array
    {
        $startDate = $asset->in_service_date ?? $asset->acquisition_date ?? now();
        $postedByYear = $this->loadPostedCommercialByYear($asset);
        $projectedByYear = $this->projectCommercialByYear($asset, $startDate);

        $schedules = $asset->relationLoaded('fiscalSchedules')
            ? $asset->fiscalSchedules
            : AssetFiscalSchedule::query()
                ->where('tenant_id', $asset->tenant_id)
                ->where('asset_id', $asset->id)
                ->orderBy('fiscal_year')
                ->get();

        $fiscalByYear = $schedules->keyBy('fiscal_year');
        $allYears = collect(array_keys($projectedByYear))
            ->merge(array_keys($postedByYear))
            ->merge($fiscalByYear->keys()->all())
            ->unique()
            ->sort()
            ->values();

        $rows = [];
        $totalCommercialProjected = 0.0;
        $totalCommercialPosted = 0.0;
        $totalFiscal = 0.0;
        $totalPositive = 0.0;
        $totalNegative = 0.0;

        foreach ($allYears as $yr) {
            $year = (int) $yr;
            /** @var ?AssetFiscalSchedule $fs */
            $fs = $fiscalByYear->get($year);
            $posted = round((float) ($postedByYear[$year] ?? 0.0), 4);
            $projected = round((float) ($projectedByYear[$year] ?? 0.0), 4);
            $commercialEffective = $posted > 0.0 ? $posted : $projected;
            $fiscalAmount = $fs !== null ? round((float) $fs->fiscal_depreciation_amount, 4) : 0.0;
            $diff = round($commercialEffective - $fiscalAmount, 4);
            $corrType = $diff > 0.0001 ? 'POSITIVE' : ($diff < -0.0001 ? 'NEGATIVE' : 'NONE');

            $totalCommercialProjected = round($totalCommercialProjected + $projected, 4);
            $totalCommercialPosted = round($totalCommercialPosted + $posted, 4);
            $totalFiscal = round($totalFiscal + $fiscalAmount, 4);
            if ($diff > 0.0001) {
                $totalPositive = round($totalPositive + $diff, 4);
            } elseif ($diff < -0.0001) {
                $totalNegative = round($totalNegative + abs($diff), 4);
            }

            $rows[] = [
                'fiscal_year' => $year,
                'year_index' => $fs?->year_index,
                'commercial_projected_depreciation' => $projected,
                'commercial_posted_depreciation' => $posted,
                'commercial_depreciation_amount' => $commercialEffective,
                'opening_fiscal_nbv' => $fs !== null ? round((float) $fs->opening_fiscal_nbv, 4) : null,
                'fiscal_depreciation_amount' => $fiscalAmount,
                'closing_fiscal_accumulated' => $fs !== null ? round((float) $fs->closing_fiscal_accumulated, 4) : null,
                'closing_fiscal_nbv' => $fs !== null ? round((float) $fs->closing_fiscal_nbv, 4) : null,
                'fiscal_correction_amount' => $diff,
                'correction_type' => $corrType,
            ];
        }

        return [
            'asset_id' => $asset->id,
            'asset_code' => $asset->asset_code,
            'asset_name' => $asset->name,
            'commercial_method' => $asset->depreciation_method,
            'useful_life_months' => (int) $asset->useful_life_months,
            'fiscal_group' => $asset->fiscal_group,
            'fiscal_group_label' => $asset->fiscal_group !== null ? (self::FISCAL_GROUPS[$asset->fiscal_group]['label'] ?? $asset->fiscal_group) : null,
            'fiscal_depreciation_method' => $asset->fiscal_depreciation_method,
            'fiscal_useful_life_years' => $asset->fiscal_useful_life_years !== null ? (int) $asset->fiscal_useful_life_years : null,
            'fiscal_rate' => $asset->fiscal_rate !== null ? round((float) $asset->fiscal_rate, 4) : null,
            'summary' => [
                'total_commercial_projected' => $totalCommercialProjected,
                'total_commercial_posted' => $totalCommercialPosted,
                'total_fiscal_depreciation' => $totalFiscal,
                'total_positive_correction' => $totalPositive,
                'total_negative_correction' => $totalNegative,
                'net_fiscal_correction' => round($totalPositive - $totalNegative, 4),
            ],
            'rows' => $rows,
        ];
    }

    /**
     * Aggregates Commercial vs Fiscal depreciation differences across assets for a given fiscal year (SPT Badan).
     *
     * @return array<string, mixed>
     */
    public function reconciliationReport(string $tenantId, ?string $branchId, int $fiscalYear): array
    {
        $assets = FixedAsset::query()
            ->with([
                'branch:id,code,name',
                'fiscalSchedules' => static fn ($q) => $q->where('fiscal_year', $fiscalYear),
            ])
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereNotNull('fiscal_group')
            ->where('status', '!=', 'DISPOSED')
            ->orderBy('asset_code')
            ->get();

        $assetIds = $assets->pluck('id')->all();
        $postedByAssetId = $assetIds === []
            ? collect()
            : AssetDepreciationLine::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('asset_id', $assetIds)
                ->where('period_year_month', 'like', sprintf('%04d-%%', $fiscalYear))
                ->groupBy('asset_id')
                ->selectRaw('asset_id, COALESCE(SUM(depreciation_amount), 0) AS total_posted')
                ->pluck('total_posted', 'asset_id');

        $items = [];
        $totalCommercial = 0.0;
        $totalPosted = 0.0;
        $totalFiscal = 0.0;
        $totalPositive = 0.0;
        $totalNegative = 0.0;

        foreach ($assets as $asset) {
            /** @var ?AssetFiscalSchedule $fs */
            $fs = $asset->fiscalSchedules->first();
            $posted = round((float) ($postedByAssetId[$asset->id] ?? 0.0), 4);

            if (! $fs instanceof AssetFiscalSchedule && $posted <= 0.0) {
                continue;
            }

            $startDate = $asset->in_service_date ?? $asset->acquisition_date ?? now();
            $projectedMap = $this->projectCommercialByYear($asset, $startDate);
            $projected = round((float) ($projectedMap[$fiscalYear] ?? 0.0), 4);

            $commercialEffective = $posted > 0.0 ? $posted : $projected;
            $fiscalAmount = $fs instanceof AssetFiscalSchedule ? round((float) $fs->fiscal_depreciation_amount, 4) : 0.0;
            $diff = round($commercialEffective - $fiscalAmount, 4);
            $corrType = $diff > 0.0001 ? 'POSITIVE' : ($diff < -0.0001 ? 'NEGATIVE' : 'NONE');

            $totalCommercial = round($totalCommercial + $commercialEffective, 4);
            $totalPosted = round($totalPosted + $posted, 4);
            $totalFiscal = round($totalFiscal + $fiscalAmount, 4);
            if ($diff > 0.0001) {
                $totalPositive = round($totalPositive + $diff, 4);
            } elseif ($diff < -0.0001) {
                $totalNegative = round($totalNegative + abs($diff), 4);
            }

            $items[] = [
                'asset_id' => $asset->id,
                'asset_code' => $asset->asset_code,
                'asset_tag' => $asset->asset_tag,
                'asset_name' => $asset->name,
                'branch_id' => $asset->branch_id,
                'branch_name' => $asset->branch?->name,
                'category' => $asset->category,
                'acquisition_date' => $asset->acquisition_date?->toDateString(),
                'acquisition_cost' => round((float) $asset->acquisition_cost, 4),
                'commercial_method' => $asset->depreciation_method,
                'fiscal_group' => $asset->fiscal_group,
                'fiscal_depreciation_method' => $asset->fiscal_depreciation_method,
                'fiscal_rate' => $asset->fiscal_rate !== null ? round((float) $asset->fiscal_rate, 4) : null,
                'opening_fiscal_nbv' => $fs instanceof AssetFiscalSchedule ? round((float) $fs->opening_fiscal_nbv, 4) : 0.0,
                'fiscal_depreciation_amount' => $fiscalAmount,
                'closing_fiscal_nbv' => $fs instanceof AssetFiscalSchedule ? round((float) $fs->closing_fiscal_nbv, 4) : 0.0,
                'posted_commercial_depreciation' => $posted,
                'projected_commercial_depreciation' => $projected,
                'commercial_depreciation_amount' => $commercialEffective,
                'fiscal_correction_amount' => $diff,
                'correction_type' => $corrType,
            ];
        }

        return [
            'fiscal_year' => $fiscalYear,
            'branch_id' => $branchId,
            'summary' => [
                'asset_count' => count($items),
                'total_commercial_depreciation' => $totalCommercial,
                'total_posted_commercial_depreciation' => $totalPosted,
                'total_fiscal_depreciation' => $totalFiscal,
                'total_positive_correction' => $totalPositive,
                'total_negative_correction' => $totalNegative,
                'net_fiscal_correction' => round($totalPositive - $totalNegative, 4),
            ],
            'items' => $items,
        ];
    }

    /**
     * Generates a formula-injection-safe CSV report for SPT Badan reconciliation.
     */
    public function exportReconciliationCsv(string $tenantId, ?string $branchId, int $fiscalYear): string
    {
        $report = $this->reconciliationReport($tenantId, $branchId, $fiscalYear);

        $rows = [
            [
                'TAHUN_PAJAK',
                'KODE_ASET',
                'TAG_ASET',
                'NAMA_ASET',
                'CABANG',
                'KATEGORI',
                'TGL_PEROLEHAN',
                'HARGA_PEROLEHAN',
                'METODE_KOMERSIAL',
                'KELOMPOK_FISKAL',
                'METODE_FISKAL',
                'TARIF_FISKAL',
                'PENYUSUTAN_KOMERSIAL',
                'PENYUSUTAN_FISKAL',
                'KOREKSI_FISKAL',
                'JENIS_KOREKSI',
                'NILAI_BUKU_FISKAL_AKHIR',
            ],
        ];

        foreach ($report['items'] as $item) {
            $rows[] = [
                (string) $fiscalYear,
                $this->sanitizeCsvCell((string) $item['asset_code']),
                $this->sanitizeCsvCell((string) $item['asset_tag']),
                $this->sanitizeCsvCell((string) $item['asset_name']),
                $this->sanitizeCsvCell((string) ($item['branch_name'] ?? '')),
                $this->sanitizeCsvCell((string) $item['category']),
                (string) ($item['acquisition_date'] ?? ''),
                number_format((float) $item['acquisition_cost'], 2, '.', ''),
                $this->sanitizeCsvCell((string) $item['commercial_method']),
                $this->sanitizeCsvCell((string) ($item['fiscal_group'] ?? '')),
                $this->sanitizeCsvCell((string) ($item['fiscal_depreciation_method'] ?? '')),
                $item['fiscal_rate'] !== null ? number_format((float) $item['fiscal_rate'] * 100, 2, '.', '').'%' : '',
                number_format((float) $item['commercial_depreciation_amount'], 2, '.', ''),
                number_format((float) $item['fiscal_depreciation_amount'], 2, '.', ''),
                number_format((float) $item['fiscal_correction_amount'], 2, '.', ''),
                $this->sanitizeCsvCell((string) $item['correction_type']),
                number_format((float) $item['closing_fiscal_nbv'], 2, '.', ''),
            ];
        }

        $summary = $report['summary'];
        $rows[] = [
            (string) $fiscalYear,
            'TOTAL',
            '',
            'REKAPITULASI KOREKSI FISKAL PENYUSUTAN',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            number_format((float) $summary['total_commercial_depreciation'], 2, '.', ''),
            number_format((float) $summary['total_fiscal_depreciation'], 2, '.', ''),
            number_format((float) $summary['net_fiscal_correction'], 2, '.', ''),
            ((float) $summary['net_fiscal_correction'] >= 0 ? 'POSITIVE' : 'NEGATIVE'),
            '',
        ];

        $fh = fopen('php://temp', 'r+');
        if ($fh === false) {
            throw new \RuntimeException('Failed to open temporary CSV buffer.');
        }

        foreach ($rows as $row) {
            fputcsv($fh, $row, ',', '"', '');
        }

        rewind($fh);
        $csv = (string) stream_get_contents($fh);
        fclose($fh);

        return self::UTF8_BOM.$csv;
    }

    /**
     * @return array<int, float>
     */
    private function loadPostedCommercialByYear(FixedAsset $asset): array
    {
        $rows = DB::table('asset_depreciation_lines')
            ->where('tenant_id', $asset->tenant_id)
            ->where('asset_id', $asset->id)
            ->selectRaw('SUBSTR(period_year_month, 1, 4)::int AS dep_year, COALESCE(SUM(depreciation_amount), 0) AS total_amount')
            ->groupByRaw('SUBSTR(period_year_month, 1, 4)::int')
            ->get();

        $out = [];
        foreach ($rows as $row) {
            $out[(int) $row->dep_year] = round((float) $row->total_amount, 4);
        }

        return $out;
    }

    /**
     * @return array<int, float>
     */
    private function projectCommercialByYear(FixedAsset $asset, Carbon $startDate): array
    {
        $cost = round((float) $asset->acquisition_cost, 4);
        $salvage = round((float) $asset->salvage_value, 4);
        $depreciable = max(0.0, round($cost - $salvage, 4));
        if ($depreciable <= 0.0) {
            return [];
        }

        $method = (string) $asset->depreciation_method;
        if ($method === 'UNITS_OF_PRODUCTION') {
            return $this->loadPostedCommercialByYear($asset);
        }

        $months = max(1, (int) $asset->useful_life_months);
        $cursor = $startDate->copy()->startOfMonth();
        $nbv = $cost;
        $byYear = [];

        if ($method === 'DECLINING_BALANCE') {
            $monthlyRate = 2.0 / $months;
            for ($m = 1; $m <= $months; $m++) {
                $remaining = round(max(0.0, $nbv - $salvage), 4);
                if ($remaining <= 0.0001) {
                    break;
                }
                $charge = $m === $months
                    ? $remaining
                    : round(min($nbv * $monthlyRate, $remaining), 4);
                $nbv = round($nbv - $charge, 4);
                $yr = (int) $cursor->year;
                $byYear[$yr] = round(($byYear[$yr] ?? 0.0) + $charge, 4);
                $cursor->addMonthNoOverflow();
            }

            return $byYear;
        }

        // STRAIGHT_LINE
        $monthly = round($depreciable / $months, 4);
        $acc = 0.0;
        for ($m = 1; $m <= $months; $m++) {
            $remaining = round(max(0.0, $depreciable - $acc), 4);
            if ($remaining <= 0.0001) {
                break;
            }
            $charge = $m === $months ? $remaining : round(min($monthly, $remaining), 4);
            $acc = round($acc + $charge, 4);
            $yr = (int) $cursor->year;
            $byYear[$yr] = round(($byYear[$yr] ?? 0.0) + $charge, 4);
            $cursor->addMonthNoOverflow();
        }

        return $byYear;
    }

    private function sanitizeCsvCell(string $value): string
    {
        $trimmed = ltrim($value);
        if ($trimmed !== '' && in_array($trimmed[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }
}
