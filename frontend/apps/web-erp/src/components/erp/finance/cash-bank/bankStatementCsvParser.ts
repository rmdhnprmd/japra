import type {
  StatementLineDirection,
  StatementLineDraft,
} from "./bankReconciliationFormUtils";

export interface ParsedBankStatementCsvResult {
  lines: StatementLineDraft[];
  skippedRows: number;
  error?: string;
}

function splitCsvRow(line: string, delimiter: "," | ";"): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }

  cells.push(current.trim());
  return cells;
}

function detectCsvDelimiter(sampleLine: string): "," | ";" {
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;

  for (let i = 0; i < sampleLine.length; i += 1) {
    const ch = sampleLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commas += 1;
      if (ch === ";") semicolons += 1;
    }
  }

  return semicolons > commas ? ";" : ",";
}

function normalizeCsvDate(raw: string | undefined, fallbackDate: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return fallbackDate;

  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const [, day, month, year] = dmyMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  return fallbackDate;
}

function parseCsvAmount(raw: string | undefined): number | null {
  if (!raw) return null;
  let cleaned = raw.replace(/(?:rp|idr|\s)/gi, "").replace(/^\((.*)\)$/, "-$1");
  if (!cleaned) return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      cleaned = cleaned.replaceAll(".", "").replace(",", ".");
    } else {
      cleaned = cleaned.replaceAll(",", "");
    }
  } else if (lastComma !== -1) {
    const decimals = cleaned.length - lastComma - 1;
    const commaCount = cleaned.split(",").length - 1;
    cleaned =
      commaCount === 1 && decimals > 0 && decimals <= 2
        ? cleaned.replace(",", ".")
        : cleaned.replaceAll(",", "");
  } else if (lastDot !== -1) {
    const decimals = cleaned.length - lastDot - 1;
    const dotCount = cleaned.split(".").length - 1;
    if (dotCount > 1 || decimals === 3) {
      cleaned = cleaned.replaceAll(".", "");
    }
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function normalizeCsvDirection(
  raw: string | undefined,
): StatementLineDirection | null {
  const token = (raw ?? "").trim().toUpperCase();
  if (["DEBIT", "D", "DB", "DR", "OUT", "OUTFLOW", "KELUAR", "WITHDRAWAL"].includes(token)) {
    return "DEBIT";
  }
  if (["CREDIT", "C", "CR", "IN", "INFLOW", "MASUK", "DEPOSIT"].includes(token)) {
    return "CREDIT";
  }
  return null;
}

const CSV_HEADER_ALIASES = {
  date: new Set(["date", "line_date", "tanggal", "tgl", "tx_date", "transaction_date", "posting_date"]),
  description: new Set(["description", "desc", "keterangan", "memo", "narrative", "uraian", "notes"]),
  reference: new Set(["reference", "reference_no", "ref", "ref_no", "no_referensi"]),
  direction: new Set(["direction", "type", "dc", "d_c", "dr_cr", "mutasi", "arus"]),
  amount: new Set(["amount", "nominal", "jumlah", "nilai", "value"]),
  debit: new Set(["debit", "debet", "db", "outflow", "keluar"]),
  credit: new Set(["credit", "kredit", "cr", "inflow", "masuk"]),
} as const;

/**
 * Parses a bank statement CSV string into StatementLineDraft items.
 * Supports header-mapped columns (with amount or debit/credit) or positional
 * `date,description,direction,amount[,reference_no]` rows.
 */
export function parseBankStatementCsv(
  csvText: string,
  fallbackDate: string,
): ParsedBankStatementCsvResult {
  const sanitized = csvText.replace(/^\uFEFF/, "");
  const rawRows = sanitized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (rawRows.length === 0) {
    return {
      lines: [],
      skippedRows: 0,
      error: "The selected CSV file is empty.",
    };
  }

  const delimiter = detectCsvDelimiter(rawRows[0]);
  const parsedRows = rawRows.map((row) => splitCsvRow(row, delimiter));

  const firstNormalized = parsedRows[0].map((cell) =>
    cell.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""),
  );

  const colMap = {
    date: firstNormalized.findIndex((h) => CSV_HEADER_ALIASES.date.has(h)),
    description: firstNormalized.findIndex((h) => CSV_HEADER_ALIASES.description.has(h)),
    reference: firstNormalized.findIndex((h) => CSV_HEADER_ALIASES.reference.has(h)),
    direction: firstNormalized.findIndex((h) => CSV_HEADER_ALIASES.direction.has(h)),
    amount: firstNormalized.findIndex((h) => CSV_HEADER_ALIASES.amount.has(h)),
    debit: firstNormalized.findIndex((h) => CSV_HEADER_ALIASES.debit.has(h)),
    credit: firstNormalized.findIndex((h) => CSV_HEADER_ALIASES.credit.has(h)),
  };

  const recognizedHeaderCount = Object.values(colMap).filter((idx) => idx >= 0).length;
  const hasHeader = recognizedHeaderCount >= 2;
  const dataRows = hasHeader ? parsedRows.slice(1) : parsedRows;

  const lines: StatementLineDraft[] = [];
  let skippedRows = 0;
  const stamp = Date.now();

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];

    const dateRaw = hasHeader ? (colMap.date >= 0 ? row[colMap.date] : undefined) : row[0];
    const descRaw = hasHeader
      ? colMap.description >= 0
        ? row[colMap.description]
        : undefined
      : row[1];
    const refRaw = hasHeader
      ? colMap.reference >= 0
        ? row[colMap.reference]
        : undefined
      : row[4];

    const description = (descRaw ?? "").trim();
    if (!description) {
      skippedRows += 1;
      continue;
    }

    let direction: StatementLineDirection | null = null;
    let amount: number | null = null;

    if (hasHeader && (colMap.debit >= 0 || colMap.credit >= 0)) {
      const debitAmt = colMap.debit >= 0 ? parseCsvAmount(row[colMap.debit]) : null;
      const creditAmt = colMap.credit >= 0 ? parseCsvAmount(row[colMap.credit]) : null;
      if (debitAmt !== null && creditAmt === null) {
        direction = "DEBIT";
        amount = debitAmt;
      } else if (creditAmt !== null && debitAmt === null) {
        direction = "CREDIT";
        amount = creditAmt;
      }
    } else {
      const dirRaw = hasHeader
        ? colMap.direction >= 0
          ? row[colMap.direction]
          : undefined
        : row[2];
      const amtRaw = hasHeader
        ? colMap.amount >= 0
          ? row[colMap.amount]
          : undefined
        : row[3];
      direction = normalizeCsvDirection(dirRaw);
      amount = parseCsvAmount(amtRaw);
    }

    if (!direction || amount === null) {
      skippedRows += 1;
      continue;
    }

    lines.push({
      key: `csv-${stamp}-${lines.length + 1}`,
      line_date: normalizeCsvDate(dateRaw, fallbackDate),
      reference_no: (refRaw ?? "").trim().slice(0, 120),
      description: description.slice(0, 255),
      amount: String(amount),
      direction,
    });
  }

  if (lines.length === 0) {
    return {
      lines: [],
      skippedRows,
      error:
        "No valid statement lines found. Expected columns: date, description, direction (DEBIT/CREDIT), amount, reference_no (or debit/credit columns).",
    };
  }

  return { lines, skippedRows };
}
