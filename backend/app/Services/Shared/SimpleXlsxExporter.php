<?php

declare(strict_types=1);

namespace App\Services\Shared;

use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;
use ZipArchive;

/**
 * Pure-PHP OOXML (.xlsx) generator with formula-injection sanitization and zero external dependencies.
 */
final class SimpleXlsxExporter
{
    /**
     * @param  list<string>  $headers
     * @param  list<list<string|int|float|null>>  $rows
     */
    public function encode(string $sheetName, array $headers, array $rows): string
    {
        $safeSheet = preg_replace('/[\\\\\\/?*\\[\\]:]/', '', $sheetName) ?: 'Sheet1';
        $safeSheet = mb_substr($safeSheet, 0, 31);

        $allRows = array_merge([$headers], $rows);
        $sheetXml = $this->buildSheetXml($allRows);

        $tmpFile = tempnam(sys_get_temp_dir(), 'japra_xlsx_');
        if ($tmpFile === false) {
            throw new \RuntimeException('Unable to allocate temporary file for XLSX generation.');
        }

        $zip = new ZipArchive;
        if ($zip->open($tmpFile, ZipArchive::OVERWRITE) !== true) {
            @unlink($tmpFile);
            throw new \RuntimeException('Unable to open ZipArchive for XLSX generation.');
        }

        $zip->addFromString('[Content_Types].xml', $this->contentTypesXml());
        $zip->addFromString('_rels/.rels', $this->rootRelsXml());
        $zip->addFromString('xl/_rels/workbook.xml.rels', $this->workbookRelsXml());
        $zip->addFromString('xl/workbook.xml', $this->workbookXml($safeSheet));
        $zip->addFromString('xl/styles.xml', $this->stylesXml());
        $zip->addFromString('xl/worksheets/sheet1.xml', $sheetXml);
        $zip->close();

        $binary = file_get_contents($tmpFile);
        @unlink($tmpFile);

        return $binary !== false ? $binary : '';
    }

    public function xlsxResponse(string $binary, string $filename): HttpResponse
    {
        $safeName = str_ends_with(strtolower($filename), '.xlsx') ? $filename : "{$filename}.xlsx";

        return response($binary, Response::HTTP_OK, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="'.$safeName.'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * @param  list<list<string|int|float|null>>  $rows
     */
    private function buildSheetXml(array $rows): string
    {
        $lines = [
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
            '<sheetData>',
        ];

        foreach ($rows as $rowIdx => $row) {
            $rNum = $rowIdx + 1;
            $lines[] = "<row r=\"{$rNum}\">";
            foreach ($row as $colIdx => $val) {
                $colRef = $this->columnLetter($colIdx).$rNum;
                if (is_int($val) || is_float($val)) {
                    $numStr = is_int($val) ? (string) $val : number_format($val, 2, '.', '');
                    $styleAttr = $rowIdx === 0 ? ' s="1"' : '';
                    $lines[] = "<c r=\"{$colRef}\" t=\"n\"{$styleAttr}><v>{$numStr}</v></c>";
                } else {
                    $safe = $this->sanitizeString((string) ($val ?? ''));
                    $escaped = htmlspecialchars($safe, ENT_XML1 | ENT_QUOTES, 'UTF-8');
                    $styleAttr = $rowIdx === 0 ? ' s="1"' : '';
                    $lines[] = "<c r=\"{$colRef}\" t=\"inlineStr\"{$styleAttr}><is><t>{$escaped}</t></is></c>";
                }
            }
            $lines[] = '</row>';
        }

        $lines[] = '</sheetData>';
        $lines[] = '</worksheet>';

        return implode('', $lines);
    }

    private function sanitizeString(string $value): string
    {
        if ($value !== '' && preg_match('/^[=+\-@\t\r]/', $value) === 1) {
            return "'".$value;
        }

        return $value;
    }

    private function columnLetter(int $index): string
    {
        $letter = '';
        $n = $index + 1;
        while ($n > 0) {
            $mod = ($n - 1) % 26;
            $letter = chr(65 + $mod).$letter;
            $n = intdiv($n - 1, 26);
        }

        return $letter;
    }

    private function contentTypesXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            .'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            .'<Default Extension="xml" ContentType="application/xml"/>'
            .'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            .'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            .'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            .'</Types>';
    }

    private function rootRelsXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            .'</Relationships>';
    }

    private function workbookRelsXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            .'<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            .'</Relationships>';
    }

    private function workbookXml(string $sheetName): string
    {
        $escaped = htmlspecialchars($sheetName, ENT_XML1 | ENT_QUOTES, 'UTF-8');

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            .'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            ."<sheets><sheet name=\"{$escaped}\" sheetId=\"1\" r:id=\"rId1\"/></sheets>"
            .'</workbook>';
    }

    private function stylesXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            .'<fonts count="2"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font></fonts>'
            .'<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
            .'<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
            .'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            .'<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>'
            .'</styleSheet>';
    }
}
