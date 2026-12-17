<?php

declare(strict_types=1);

namespace App\Services\Hr;

/**
 * Canonical PP 58/2023 & PMK 168/2023 PPh 21 TER Bulanan (Categories A, B, C),
 * PTKP annual amounts (PMK 101/2016), and UU HPP Pasal 17 progressive tax brackets.
 */
final class Pph21TerCatalog
{
    public const REGULATION_REF = 'PP-58/2023-PMK-168/2023';

    /** @var array<string, int> */
    public const PTKP_ANNUAL_AMOUNTS = [
        'TK/0' => 54_000_000,
        'TK/1' => 58_500_000,
        'TK/2' => 63_000_000,
        'TK/3' => 67_500_000,
        'K/0' => 58_500_000,
        'K/1' => 63_000_000,
        'K/2' => 67_500_000,
        'K/3' => 72_000_000,
        'K/I/0' => 112_500_000,
        'K/I/1' => 117_000_000,
        'K/I/2' => 121_500_000,
        'K/I/3' => 126_000_000,
    ];

    /**
     * UU HPP Pasal 17 progressive brackets: [upper_limit (null = unbounded), rate_decimal].
     *
     * @var list<array{limit: float|null, rate: float}>
     */
    public const PASAL_17_BRACKETS = [
        ['limit' => 60_000_000.0, 'rate' => 0.05],
        ['limit' => 250_000_000.0, 'rate' => 0.15],
        ['limit' => 500_000_000.0, 'rate' => 0.25],
        ['limit' => 5_000_000_000.0, 'rate' => 0.30],
        ['limit' => null, 'rate' => 0.35],
    ];

    /**
     * Ordered monthly TER upper thresholds [max_gross (null = unbounded), rate_percent].
     *
     * @var array<string, list<array{0: float|null, 1: float}>>
     */
    private const TER_TABLES = [
        'A' => [
            [5_400_000.0, 0.00],
            [5_650_000.0, 0.25],
            [5_950_000.0, 0.50],
            [6_300_000.0, 0.75],
            [6_750_000.0, 1.00],
            [7_500_000.0, 1.25],
            [8_550_000.0, 1.50],
            [9_650_000.0, 1.75],
            [10_050_000.0, 2.00],
            [10_350_000.0, 2.25],
            [10_700_000.0, 2.50],
            [11_050_000.0, 3.00],
            [11_600_000.0, 3.50],
            [12_500_000.0, 4.00],
            [13_750_000.0, 5.00],
            [15_100_000.0, 6.00],
            [16_950_000.0, 7.00],
            [19_750_000.0, 8.00],
            [24_150_000.0, 9.00],
            [26_450_000.0, 10.00],
            [28_000_000.0, 11.00],
            [30_050_000.0, 12.00],
            [32_400_000.0, 13.00],
            [35_400_000.0, 14.00],
            [39_100_000.0, 15.00],
            [43_850_000.0, 16.00],
            [47_800_000.0, 17.00],
            [51_400_000.0, 18.00],
            [56_300_000.0, 19.00],
            [62_200_000.0, 20.00],
            [68_600_000.0, 21.00],
            [77_500_000.0, 22.00],
            [89_000_000.0, 23.00],
            [103_000_000.0, 24.00],
            [125_000_000.0, 25.00],
            [157_000_000.0, 26.00],
            [206_000_000.0, 27.00],
            [337_000_000.0, 28.00],
            [454_000_000.0, 29.00],
            [550_000_000.0, 30.00],
            [695_000_000.0, 31.00],
            [910_000_000.0, 32.00],
            [1_400_000_000.0, 33.00],
            [null, 34.00],
        ],
        'B' => [
            [6_200_000.0, 0.00],
            [6_500_000.0, 0.25],
            [6_850_000.0, 0.50],
            [7_300_000.0, 0.75],
            [9_200_000.0, 1.00],
            [10_750_000.0, 1.50],
            [11_250_000.0, 2.00],
            [11_600_000.0, 2.50],
            [12_600_000.0, 3.00],
            [13_600_000.0, 4.00],
            [14_950_000.0, 5.00],
            [16_400_000.0, 6.00],
            [18_450_000.0, 7.00],
            [21_850_000.0, 8.00],
            [26_000_000.0, 9.00],
            [27_700_000.0, 10.00],
            [29_350_000.0, 11.00],
            [31_450_000.0, 12.00],
            [33_950_000.0, 13.00],
            [37_100_000.0, 14.00],
            [41_100_000.0, 15.00],
            [45_800_000.0, 16.00],
            [49_500_000.0, 17.00],
            [53_800_000.0, 18.00],
            [58_500_000.0, 19.00],
            [64_000_000.0, 20.00],
            [71_000_000.0, 21.00],
            [80_000_000.0, 22.00],
            [93_000_000.0, 23.00],
            [109_000_000.0, 24.00],
            [129_000_000.0, 25.00],
            [163_000_000.0, 26.00],
            [211_000_000.0, 27.00],
            [374_000_000.0, 28.00],
            [459_000_000.0, 29.00],
            [555_000_000.0, 30.00],
            [704_000_000.0, 31.00],
            [957_000_000.0, 32.00],
            [1_405_000_000.0, 33.00],
            [null, 34.00],
        ],
        'C' => [
            [6_600_000.0, 0.00],
            [6_950_000.0, 0.25],
            [7_350_000.0, 0.50],
            [7_800_000.0, 0.75],
            [8_850_000.0, 1.00],
            [9_800_000.0, 1.25],
            [10_950_000.0, 1.50],
            [11_200_000.0, 1.75],
            [12_050_000.0, 2.00],
            [12_950_000.0, 3.00],
            [14_150_000.0, 4.00],
            [15_550_000.0, 5.00],
            [17_050_000.0, 6.00],
            [19_500_000.0, 7.00],
            [22_700_000.0, 8.00],
            [26_600_000.0, 9.00],
            [28_100_000.0, 10.00],
            [30_100_000.0, 11.00],
            [32_600_000.0, 12.00],
            [35_400_000.0, 13.00],
            [38_900_000.0, 14.00],
            [43_000_000.0, 15.00],
            [47_400_000.0, 16.00],
            [51_200_000.0, 17.00],
            [55_800_000.0, 18.00],
            [60_400_000.0, 19.00],
            [66_700_000.0, 20.00],
            [74_500_000.0, 21.00],
            [83_200_000.0, 22.00],
            [95_600_000.0, 23.00],
            [110_400_000.0, 24.00],
            [134_000_000.0, 25.00],
            [169_000_000.0, 26.00],
            [221_000_000.0, 27.00],
            [390_000_000.0, 28.00],
            [463_000_000.0, 29.00],
            [561_000_000.0, 30.00],
            [709_000_000.0, 31.00],
            [965_000_000.0, 32.00],
            [1_419_000_000.0, 33.00],
            [null, 34.00],
        ],
    ];

    public static function resolveCategory(string $ptkpStatus): string
    {
        return match (strtoupper(trim($ptkpStatus))) {
            'TK/0', 'TK/1', 'K/0' => 'A',
            'TK/2', 'TK/3', 'K/1', 'K/2' => 'B',
            'K/3', 'K/I/0', 'K/I/1', 'K/I/2', 'K/I/3' => 'C',
            default => 'A',
        };
    }

    public static function resolveAnnualPtkp(string $ptkpStatus): int
    {
        return self::PTKP_ANNUAL_AMOUNTS[strtoupper(trim($ptkpStatus))] ?? 54_000_000;
    }

    /**
     * @return list<array{ter_category: string, bracket_order: int, min_gross: float, max_gross: float|null, rate_percent: float, regulation_ref: string}>
     */
    public static function flattenedBrackets(): array
    {
        $rows = [];
        foreach (self::TER_TABLES as $category => $tiers) {
            $prevMax = 0.0;
            foreach ($tiers as $idx => [$maxGross, $ratePercent]) {
                $rows[] = [
                    'ter_category' => $category,
                    'bracket_order' => $idx + 1,
                    'min_gross' => $prevMax,
                    'max_gross' => $maxGross,
                    'rate_percent' => $ratePercent,
                    'regulation_ref' => self::REGULATION_REF,
                ];
                if ($maxGross !== null) {
                    $prevMax = $maxGross;
                }
            }
        }

        return $rows;
    }

    /**
     * @return list<array{bracket_order: int, min_gross: float, max_gross: float|null, rate_percent: float}>
     */
    public static function bracketsForCategory(string $category): array
    {
        $cat = strtoupper(trim($category));
        $tiers = self::TER_TABLES[$cat] ?? self::TER_TABLES['A'];
        $rows = [];
        $prevMax = 0.0;
        foreach ($tiers as $idx => [$maxGross, $ratePercent]) {
            $rows[] = [
                'bracket_order' => $idx + 1,
                'min_gross' => $prevMax,
                'max_gross' => $maxGross,
                'rate_percent' => $ratePercent,
            ];
            if ($maxGross !== null) {
                $prevMax = $maxGross;
            }
        }

        return $rows;
    }
}
