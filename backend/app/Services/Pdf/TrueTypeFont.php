<?php

declare(strict_types=1);

namespace App\Services\Pdf;

/**
 * Pure-PHP TrueType (TTF) binary table parser for PDF-1.4 /FontFile2 embedding
 * with exact per-glyph advance widths (ASCII 32..126, WinAnsiEncoding).
 */
final class TrueTypeFont
{
    /** @var array<string, ?self> */
    private static array $cache = [];

    /**
     * @param  array<int, int>  $widths  ASCII 32..126 widths in 1/1000 em units
     * @param  array{0: int, 1: int, 2: int, 3: int}  $bbox  [xMin, yMin, xMax, yMax] in 1/1000 em units
     */
    public function __construct(
        public readonly string $baseFont,
        public readonly array $widths,
        public readonly array $bbox,
        public readonly int $ascent,
        public readonly int $descent,
        public readonly int $capHeight,
        public readonly int $flags,
        public readonly int $stemV,
        public readonly int $rawLength,
        public readonly string $compressedData,
    ) {}

    public static function load(string $filePath, string $baseFont, bool $isBold = false, bool $isMonospace = false): ?self
    {
        $cacheKey = $filePath.'|'.$baseFont;
        if (array_key_exists($cacheKey, self::$cache)) {
            return self::$cache[$cacheKey];
        }

        if (! is_file($filePath) || ! is_readable($filePath)) {
            self::$cache[$cacheKey] = null;

            return null;
        }

        $data = file_get_contents($filePath);
        if (! is_string($data) || strlen($data) < 12) {
            self::$cache[$cacheKey] = null;

            return null;
        }

        $parsed = self::parse($data, $baseFont, $isBold, $isMonospace);
        self::$cache[$cacheKey] = $parsed;

        return $parsed;
    }

    private static function parse(string $data, string $baseFont, bool $isBold, bool $isMonospace): ?self
    {
        $len = strlen($data);
        $numTables = self::readUInt16($data, 4);
        if ($numTables === 0 || 12 + ($numTables * 16) > $len) {
            return null;
        }

        /** @var array<string, array{offset: int, length: int}> $tables */
        $tables = [];
        for ($i = 0; $i < $numTables; $i++) {
            $entryOffset = 12 + ($i * 16);
            $tag = substr($data, $entryOffset, 4);
            $offset = self::readUInt32($data, $entryOffset + 8);
            $length = self::readUInt32($data, $entryOffset + 12);
            if ($offset + $length <= $len) {
                $tables[$tag] = ['offset' => $offset, 'length' => $length];
            }
        }

        foreach (['head', 'hhea', 'cmap', 'hmtx'] as $required) {
            if (! isset($tables[$required])) {
                return null;
            }
        }

        // 1. head table: unitsPerEm & bounding box
        $head = $tables['head'];
        if ($head['length'] < 44) {
            return null;
        }
        $unitsPerEm = self::readUInt16($data, $head['offset'] + 18);
        if ($unitsPerEm <= 0) {
            return null;
        }
        $scale = static fn (int $v): int => (int) round(($v * 1000.0) / $unitsPerEm);

        $bbox = [
            $scale(self::readInt16($data, $head['offset'] + 36)),
            $scale(self::readInt16($data, $head['offset'] + 38)),
            $scale(self::readInt16($data, $head['offset'] + 40)),
            $scale(self::readInt16($data, $head['offset'] + 42)),
        ];

        // 2. hhea table: ascender, descender, numberOfHMetrics
        $hhea = $tables['hhea'];
        if ($hhea['length'] < 36) {
            return null;
        }
        $ascenderRaw = self::readInt16($data, $hhea['offset'] + 4);
        $descenderRaw = self::readInt16($data, $hhea['offset'] + 6);
        $numberOfHMetrics = self::readUInt16($data, $hhea['offset'] + 34);
        if ($numberOfHMetrics === 0) {
            return null;
        }

        $ascent = $scale($ascenderRaw);
        $descent = $scale($descenderRaw);

        // 3. OS/2 table (optional): sCapHeight
        $capHeight = (int) round($ascent * 0.72);
        if (isset($tables['OS/2']) && $tables['OS/2']['length'] >= 90) {
            $os2Offset = $tables['OS/2']['offset'];
            $os2Version = self::readUInt16($data, $os2Offset);
            if ($os2Version >= 2) {
                $rawCap = self::readInt16($data, $os2Offset + 88);
                if ($rawCap > 0) {
                    $capHeight = $scale($rawCap);
                }
            }
        }

        // 4. post table (optional): isFixedPitch
        $fixedPitch = $isMonospace;
        if (isset($tables['post']) && $tables['post']['length'] >= 16) {
            $fixedPitch = $fixedPitch || self::readUInt32($data, $tables['post']['offset'] + 12) !== 0;
        }

        // 5. cmap table: map ASCII 32..126 -> glyphId
        $glyphMap = self::parseCmapAscii($data, $tables['cmap']['offset'], $tables['cmap']['length']);
        if ($glyphMap === []) {
            return null;
        }

        // 6. hmtx table: advanceWidth per glyphId
        $hmtxOffset = $tables['hmtx']['offset'];
        $hmtxLength = $tables['hmtx']['length'];
        $lastAdvanceOffset = $hmtxOffset + (($numberOfHMetrics - 1) * 4);
        if ($lastAdvanceOffset + 2 > $hmtxOffset + $hmtxLength) {
            return null;
        }
        $fallbackAdvance = self::readUInt16($data, $lastAdvanceOffset);
        $defaultWidth = $scale($fallbackAdvance);

        $widths = [];
        for ($code = 32; $code <= 126; $code++) {
            $gid = $glyphMap[$code] ?? 0;
            if ($gid < $numberOfHMetrics) {
                $adv = self::readUInt16($data, $hmtxOffset + ($gid * 4));
                $widths[$code] = $scale($adv);
            } else {
                $widths[$code] = $defaultWidth;
            }
        }

        $compressed = gzcompress($data, 6);
        if (! is_string($compressed)) {
            return null;
        }

        // PDF FontDescriptor Flags: bit 6 (32) = Nonsymbolic, bit 1 (1) = FixedPitch
        $flags = $fixedPitch ? 33 : 32;
        $stemV = $isBold ? 140 : 80;

        return new self(
            baseFont: $baseFont,
            widths: $widths,
            bbox: $bbox,
            ascent: $ascent,
            descent: $descent,
            capHeight: $capHeight,
            flags: $flags,
            stemV: $stemV,
            rawLength: $len,
            compressedData: $compressed,
        );
    }

    /**
     * @return array<int, int>
     */
    private static function parseCmapAscii(string $data, int $cmapOffset, int $cmapLength): array
    {
        if ($cmapLength < 4) {
            return [];
        }

        $numSubtables = self::readUInt16($data, $cmapOffset + 2);
        $bestOffset = null;
        $bestPriority = 99;

        for ($i = 0; $i < $numSubtables; $i++) {
            $recOffset = $cmapOffset + 4 + ($i * 8);
            if ($recOffset + 8 > $cmapOffset + $cmapLength) {
                break;
            }
            $platformId = self::readUInt16($data, $recOffset);
            $encodingId = self::readUInt16($data, $recOffset + 2);
            $subOffset = $cmapOffset + self::readUInt32($data, $recOffset + 4);
            if ($subOffset + 2 > strlen($data)) {
                continue;
            }

            $format = self::readUInt16($data, $subOffset);
            if ($format !== 4 && $format !== 12) {
                continue;
            }

            $priority = match (true) {
                $platformId === 3 && $encodingId === 1 && $format === 4 => 1,
                $platformId === 0 && $encodingId === 3 && $format === 4 => 2,
                $platformId === 3 && $encodingId === 10 && $format === 12 => 3,
                $platformId === 0 && $format === 4 => 4,
                default => 5,
            };

            if ($priority < $bestPriority) {
                $bestPriority = $priority;
                $bestOffset = $subOffset;
            }
        }

        if ($bestOffset === null) {
            return [];
        }

        $format = self::readUInt16($data, $bestOffset);
        if ($format === 4) {
            return self::parseCmapFormat4($data, $bestOffset);
        }

        return self::parseCmapFormat12($data, $bestOffset);
    }

    /**
     * @return array<int, int>
     */
    private static function parseCmapFormat4(string $data, int $subOffset): array
    {
        $segCountX2 = self::readUInt16($data, $subOffset + 6);
        $segCount = intdiv($segCountX2, 2);
        if ($segCount === 0) {
            return [];
        }

        $endCodeBase = $subOffset + 14;
        $startCodeBase = $endCodeBase + $segCountX2 + 2;
        $idDeltaBase = $startCodeBase + $segCountX2;
        $idRangeOffsetBase = $idDeltaBase + $segCountX2;

        $map = [];
        for ($i = 0; $i < $segCount; $i++) {
            $endCode = self::readUInt16($data, $endCodeBase + ($i * 2));
            $startCode = self::readUInt16($data, $startCodeBase + ($i * 2));
            if ($startCode > 126 || $endCode < 32) {
                continue;
            }

            $idDelta = self::readInt16($data, $idDeltaBase + ($i * 2));
            $idRangeOffset = self::readUInt16($data, $idRangeOffsetBase + ($i * 2));
            $lo = max(32, $startCode);
            $hi = min(126, $endCode);

            for ($c = $lo; $c <= $hi; $c++) {
                if ($idRangeOffset === 0) {
                    $map[$c] = ($c + $idDelta) & 0xFFFF;
                } else {
                    $glyphIndexAddr = $idRangeOffsetBase + ($i * 2) + $idRangeOffset + (($c - $startCode) * 2);
                    if ($glyphIndexAddr + 2 <= strlen($data)) {
                        $gid = self::readUInt16($data, $glyphIndexAddr);
                        $map[$c] = $gid === 0 ? 0 : (($gid + $idDelta) & 0xFFFF);
                    }
                }
            }
        }

        return $map;
    }

    /**
     * @return array<int, int>
     */
    private static function parseCmapFormat12(string $data, int $subOffset): array
    {
        $numGroups = self::readUInt32($data, $subOffset + 12);
        $map = [];

        for ($i = 0; $i < $numGroups; $i++) {
            $gOffset = $subOffset + 16 + ($i * 12);
            if ($gOffset + 12 > strlen($data)) {
                break;
            }
            $startCode = self::readUInt32($data, $gOffset);
            $endCode = self::readUInt32($data, $gOffset + 4);
            $startGlyph = self::readUInt32($data, $gOffset + 8);
            if ($startCode > 126 || $endCode < 32) {
                continue;
            }

            $lo = max(32, $startCode);
            $hi = min(126, $endCode);
            for ($c = $lo; $c <= $hi; $c++) {
                $map[$c] = $startGlyph + ($c - $startCode);
            }
        }

        return $map;
    }

    private static function readUInt16(string $data, int $offset): int
    {
        /** @var array{1: int} $v */
        $v = unpack('n', substr($data, $offset, 2));

        return $v[1];
    }

    private static function readInt16(string $data, int $offset): int
    {
        $v = self::readUInt16($data, $offset);

        return $v >= 32768 ? $v - 65536 : $v;
    }

    private static function readUInt32(string $data, int $offset): int
    {
        /** @var array{1: int} $v */
        $v = unpack('N', substr($data, $offset, 4));

        return $v[1];
    }
}
