"use client";

import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import {
  download1721A1Export,
  downloadCoretaxEbupot21Export,
  downloadEdabuExport,
  downloadSippExport,
} from "@/lib/workspace/workspaceClient";

interface PayrollStatutoryExportsCardProps {
  branchId?: string;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export function PayrollStatutoryExportsCard({
  branchId,
  onNotice,
  onError,
}: PayrollStatutoryExportsCardProps) {
  const [periodYm, setPeriodYm] = useState(() => new Date().toISOString().slice(0, 7));
  const [taxYear, setTaxYear] = useState(() => String(new Date().getFullYear()));
  const [busyKey, setBusyKey] = useState<string | null>(null);

  async function runDownload(
    key: string,
    label: string,
    fn: () => Promise<{ ok: boolean; error?: string }>,
  ) {
    setBusyKey(key);
    try {
      const res = await fn();
      if (!res.ok) {
        onError(res.error ?? `Failed to export ${label}.`);
      } else {
        onNotice(`${label} downloaded.`);
      }
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section
      aria-labelledby="payroll-statutory-exports-heading"
      className="space-y-4 rounded-[var(--erp-r-tile)] border border-line bg-surface p-5"
    >
      <ErpSectionHeader
        id="payroll-statutory-exports-heading"
        title="Statutory Filings & Tax Exports (BPJS & DJP)"
        description="Formula-safe SIPP (BPJS TK), e-Dabu (BPJS Kesehatan), Coretax e-Bupot 21, and annual 1721-A1 with audited TaxVault NIK/NPWP resolution."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-line bg-bg/40 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink">Monthly Filings (SIPP, e-Dabu &amp; Coretax)</p>
              <p className="mt-0.5 text-[11px] text-muted">
                Exports statutory monthly BPJS and PPh 21 TER withholding reports.
              </p>
            </div>
            <ErpFormField htmlFor="export-period-ym" label="Masa Pajak" className="w-40">
              <ErpInput
                id="export-period-ym"
                type="month"
                mono
                value={periodYm}
                onChange={(e) => setPeriodYm(e.target.value)}
              />
            </ErpFormField>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={!periodYm || busyKey !== null}
              onClick={() =>
                runDownload("sipp-csv", "SIPP BPJS TK CSV", () =>
                  downloadSippExport({ branch_id: branchId, period_year_month: periodYm, format: "csv" }),
                )
              }
            >
              <Download className="size-3.5" aria-hidden />
              <span>SIPP CSV</span>
            </ErpButton>
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={!periodYm || busyKey !== null}
              onClick={() =>
                runDownload("sipp-xlsx", "SIPP BPJS TK XLSX", () =>
                  downloadSippExport({ branch_id: branchId, period_year_month: periodYm, format: "xlsx" }),
                )
              }
            >
              <FileSpreadsheet className="size-3.5" aria-hidden />
              <span>SIPP XLSX</span>
            </ErpButton>
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={!periodYm || busyKey !== null}
              onClick={() =>
                runDownload("edabu-csv", "e-Dabu BPJS Kes CSV", () =>
                  downloadEdabuExport({ branch_id: branchId, period_year_month: periodYm, format: "csv" }),
                )
              }
            >
              <Download className="size-3.5" aria-hidden />
              <span>e-Dabu CSV</span>
            </ErpButton>
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={!periodYm || busyKey !== null}
              onClick={() =>
                runDownload("edabu-xlsx", "e-Dabu BPJS Kes XLSX", () =>
                  downloadEdabuExport({ branch_id: branchId, period_year_month: periodYm, format: "xlsx" }),
                )
              }
            >
              <FileSpreadsheet className="size-3.5" aria-hidden />
              <span>e-Dabu XLSX</span>
            </ErpButton>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-line/70 pt-3">
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={!periodYm || busyKey !== null}
              onClick={() =>
                runDownload("coretax-csv", "Coretax e-Bupot 21 CSV", () =>
                  downloadCoretaxEbupot21Export({
                    branch_id: branchId,
                    period_year_month: periodYm,
                    format: "csv",
                  }),
                )
              }
            >
              <Download className="size-3.5" aria-hidden />
              <span>Coretax e-Bupot 21 CSV</span>
            </ErpButton>
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={!periodYm || busyKey !== null}
              onClick={() =>
                runDownload("coretax-xlsx", "Coretax e-Bupot 21 XLSX", () =>
                  downloadCoretaxEbupot21Export({
                    branch_id: branchId,
                    period_year_month: periodYm,
                    format: "xlsx",
                  }),
                )
              }
            >
              <FileSpreadsheet className="size-3.5" aria-hidden />
              <span>Coretax XLSX</span>
            </ErpButton>
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={!periodYm || busyKey !== null}
              onClick={() =>
                runDownload("coretax-xml", "Coretax e-Bupot 21 XML", () =>
                  downloadCoretaxEbupot21Export({
                    branch_id: branchId,
                    period_year_month: periodYm,
                    format: "xml",
                  }),
                )
              }
            >
              <FileText className="size-3.5" aria-hidden />
              <span>Coretax XML</span>
            </ErpButton>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-line bg-bg/40 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink">Annual Bukti Potong 1721-A1 (Pasal 17)</p>
              <p className="mt-0.5 text-[11px] text-muted">
                Aggregates Jan–Dec gross, biaya jabatan 5% (max Rp 6 jt), JHT/JP deductions, and PTKP.
              </p>
            </div>
            <ErpFormField htmlFor="export-tax-year" label="Tahun Pajak" className="w-28">
              <ErpInput
                id="export-tax-year"
                type="number"
                min={2020}
                max={2100}
                mono
                value={taxYear}
                onChange={(e) => setTaxYear(e.target.value)}
              />
            </ErpFormField>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={!taxYear || busyKey !== null}
              onClick={() =>
                runDownload("a1-csv", "Formulir 1721-A1 CSV", () =>
                  download1721A1Export({
                    branch_id: branchId,
                    tax_year: Number(taxYear),
                    format: "csv",
                  }),
                )
              }
            >
              <Download className="size-3.5" aria-hidden />
              <span>1721-A1 CSV</span>
            </ErpButton>
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={!taxYear || busyKey !== null}
              onClick={() =>
                runDownload("a1-xlsx", "Formulir 1721-A1 XLSX", () =>
                  download1721A1Export({
                    branch_id: branchId,
                    tax_year: Number(taxYear),
                    format: "xlsx",
                  }),
                )
              }
            >
              <FileSpreadsheet className="size-3.5" aria-hidden />
              <span>1721-A1 XLSX</span>
            </ErpButton>
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={!taxYear || busyKey !== null}
              onClick={() =>
                runDownload("a1-xml", "Formulir 1721-A1 XML", () =>
                  download1721A1Export({
                    branch_id: branchId,
                    tax_year: Number(taxYear),
                    format: "xml",
                  }),
                )
              }
            >
              <FileText className="size-3.5" aria-hidden />
              <span>1721-A1 XML</span>
            </ErpButton>
          </div>
        </div>
      </div>
    </section>
  );
}
