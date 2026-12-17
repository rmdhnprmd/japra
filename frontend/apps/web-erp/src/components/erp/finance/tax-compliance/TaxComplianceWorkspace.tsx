"use client";

import type {
  CoaAccountDto,
  FiscalAdjustmentType,
  FiscalReconciliationReportDto,
  Pph25EstimateDto,
  SptPpn1111ResultDto,
  TaxComplianceOverviewDto,
  TaxMappingCategory,
  TaxMappingDto,
  TaxPeriodDto,
  WithholdingCategory,
  WithholdingDirection,
  WithholdingTaxCertificateDto,
} from "@japra/api-contract";
import {
  Calculator,
  Download,
  FileCode2,
  Plus,
  ReceiptText,
  Sparkles,
  Trash2,
} from "lucide-react";
import { type FormEvent, useCallback, useState } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import {
  ErpButton,
  ErpCtaPillButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  calculateSptPpnPeriod,
  createEbupotCertificate,
  createFiscalReconciliationItem,
  createTaxMapping,
  deleteFiscalReconciliationItem,
  deleteTaxMapping,
  downloadCoretaxXml,
  downloadEbupotCsv,
  downloadEbupotXml,
  downloadEfakturCsv,
  fetchCoaAccounts,
  fetchEbupotCertificates,
  fetchFiscalReconciliation,
  fetchPph25Estimate,
  fetchTaxComplianceOverview,
  fetchTaxMappings,
  fetchTaxPeriods,
  seedDefaultTaxMappings,
  submitTaxPeriod,
} from "@/lib/workspace/workspaceClient";

type TaxTab = "ppn" | "ebupot" | "corporate" | "mappings";

function currentYm(): string {
  return new Date().toISOString().slice(0, 7);
}

function TaxComplianceWorkspaceContent() {
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { handleApiError, setErrorMessage, setNotice } = feedback;

  const [tab, setTab] = useState<TaxTab>("ppn");
  const [periodYm, setPeriodYm] = useState<string>(currentYm);
  const [fiscalYear, setFiscalYear] = useState<number>(() =>
    new Date().getFullYear(),
  );
  const [priorCompensation, setPriorCompensation] = useState("0");
  const [bpeNumber, setBpeNumber] = useState("");
  const [ntpnNumber, setNtpnNumber] = useState("");

  const [overview, setOverview] = useState<TaxComplianceOverviewDto | null>(
    null,
  );
  const [ppnCalc, setPpnCalc] = useState<SptPpn1111ResultDto | null>(null);
  const [periods, setPeriods] = useState<TaxPeriodDto[]>([]);
  const [ebupots, setEbupots] = useState<WithholdingTaxCertificateDto[]>([]);
  const [fiscalRecon, setFiscalRecon] =
    useState<FiscalReconciliationReportDto | null>(null);
  const [pph25, setPph25] = useState<Pph25EstimateDto | null>(null);
  const [mappings, setMappings] = useState<TaxMappingDto[]>([]);
  const [coas, setCoas] = useState<CoaAccountDto[]>([]);

  const [submitting, setSubmitting] = useState(false);

  // e-Bupot form state
  const [bupotDir, setBupotDir] = useState<WithholdingDirection>("PAYABLE");
  const [bupotCat, setBupotCat] = useState<WithholdingCategory>("PPH_23");
  const [bupotObjCode, setBupotObjCode] = useState("24-104-01");
  const [bupotCounterparty, setBupotCounterparty] = useState("");
  const [bupotNpwp, setBupotNpwp] = useState("");
  const [bupotDate, setBupotDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [bupotDpp, setBupotDpp] = useState("");
  const [bupotRate, setBupotRate] = useState("2");

  // Fiscal recon form state
  const [adjCoaId, setAdjCoaId] = useState("");
  const [adjType, setAdjType] = useState<FiscalAdjustmentType>(
    "POSITIVE_PERMANENT",
  );
  const [adjAmount, setAdjAmount] = useState("");
  const [adjBasis, setAdjBasis] = useState("");

  // Mapping form state
  const [mapCode, setMapCode] = useState("");
  const [mapName, setMapName] = useState("");
  const [mapCat, setMapCat] = useState<TaxMappingCategory>("PPH_23");
  const [mapObjCode, setMapObjCode] = useState("");
  const [mapRateNpwp, setMapRateNpwp] = useState("2");
  const [mapRateNonNpwp, setMapRateNonNpwp] = useState("4");

  const perms = context?.user.permissions ?? [];
  const canManage =
    Boolean(context?.user.is_tenant_admin) ||
    perms.includes("finance.reconcile_bank") ||
    perms.includes("finance.journal_create");

  const loadTaxCompliance = useCallback(
    async (isCurrent: () => boolean) => {
      const [ovRes, perRes, ebRes, frRes, p25Res, mapRes, coaRes] =
        await Promise.all([
          fetchTaxComplianceOverview({
            branch_id: branchParam,
            period_ym: periodYm,
            fiscal_year: fiscalYear,
          }),
          fetchTaxPeriods(branchParam),
          fetchEbupotCertificates({
            branch_id: branchParam,
            period_ym: periodYm,
          }),
          fetchFiscalReconciliation({
            branch_id: branchParam,
            fiscal_year: fiscalYear,
          }),
          fetchPph25Estimate({
            branch_id: branchParam,
            fiscal_year: fiscalYear,
          }),
          fetchTaxMappings(),
          fetchCoaAccounts({ branch_id: branchParam, active_only: true }),
        ]);

      if (!isCurrent()) return;
      if (ovRes.ok && ovRes.data) {
        setOverview(ovRes.data);
        setPpnCalc(ovRes.data.ppn_preview);
      } else {
        handleApiError(ovRes, "Failed to load tax compliance overview.");
      }
      if (perRes.ok && perRes.data) setPeriods(perRes.data.data);
      if (ebRes.ok && ebRes.data) setEbupots(ebRes.data.data);
      if (frRes.ok && frRes.data) setFiscalRecon(frRes.data.data);
      if (p25Res.ok && p25Res.data) setPph25(p25Res.data.data);
      if (mapRes.ok && mapRes.data) setMappings(mapRes.data.data);
      if (coaRes.ok && coaRes.data) {
        setCoas(coaRes.data.data);
        setAdjCoaId((prev) => prev || coaRes.data?.data[0]?.id || "");
      }
    },
    [branchParam, fiscalYear, handleApiError, periodYm],
  );

  const { loading, reload } = useErpAsyncLoad(loadTaxCompliance);

  async function handleCalculateSpt() {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await calculateSptPpnPeriod({
        branch_id: branchParam,
        period_ym: periodYm,
        prior_period_compensation: Number(priorCompensation) || 0,
      });
      if (!res.ok) {
        handleApiError(res, "Failed to calculate SPT PPN 1111.");
        return;
      }
      setPpnCalc(res.data.data);
      setNotice(`SPT Masa PPN 1111 (${periodYm}) calculated and saved.`);
      await reload();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitPeriod(periodId: string) {
    if (!bpeNumber.trim()) {
      setErrorMessage("Please enter a BPE number before submitting.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitTaxPeriod(periodId, {
        bpe_number: bpeNumber.trim(),
        ntpn_number: ntpnNumber.trim() || undefined,
      });
      if (!res.ok) {
        handleApiError(res, "Failed to submit SPT period.");
        return;
      }
      setBpeNumber("");
      setNtpnNumber("");
      setNotice("Tax period marked as SUBMITTED.");
      await reload();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleExportEfaktur(dir: "OUTPUT" | "INPUT") {
    const res = await downloadEfakturCsv({
      branch_id: branchParam,
      period_ym: periodYm,
      direction: dir,
    });
    if (!res.ok) setErrorMessage(res.error ?? "Failed to export e-Faktur CSV.");
  }

  async function handleExportCoretax(dir: "OUTPUT" | "INPUT") {
    const res = await downloadCoretaxXml({
      branch_id: branchParam,
      period_ym: periodYm,
      direction: dir,
    });
    if (!res.ok) setErrorMessage(res.error ?? "Failed to export Coretax XML.");
  }

  async function handleCreateEbupot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dpp = Number(bupotDpp);
    const rate = Number(bupotRate);
    if (!bupotCounterparty.trim() || !(dpp > 0) || rate < 0) return;

    setSubmitting(true);
    try {
      const res = await createEbupotCertificate({
        branch_id: branchParam,
        period_ym: periodYm,
        direction: bupotDir,
        tax_category: bupotCat,
        tax_object_code: bupotObjCode.trim(),
        certificate_date: bupotDate,
        counterparty_type: bupotDir === "PAYABLE" ? "SUPPLIER" : "CUSTOMER",
        counterparty_name: bupotCounterparty.trim(),
        counterparty_npwp: bupotNpwp.trim() || undefined,
        dpp_amount: dpp,
        tax_rate: rate,
      });
      if (!res.ok) {
        handleApiError(res, "Failed to create e-Bupot certificate.");
        return;
      }
      setBupotCounterparty("");
      setBupotNpwp("");
      setBupotDpp("");
      setNotice("e-Bupot Unifikasi slip created.");
      await reload();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddFiscalItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const amt = Number(adjAmount);
    if (!adjCoaId || !(amt > 0)) return;
    setSubmitting(true);
    try {
      const res = await createFiscalReconciliationItem({
        branch_id: branchParam,
        fiscal_year: fiscalYear,
        coa_id: adjCoaId,
        adjustment_type: adjType,
        amount: amt,
        tax_basis_reference: adjBasis.trim() || undefined,
      });
      if (!res.ok) {
        handleApiError(res, "Failed to add fiscal adjustment.");
        return;
      }
      setAdjAmount("");
      setAdjBasis("");
      setNotice("Fiscal reconciliation item added.");
      await reload();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteFiscalItem(id: string) {
    const res = await deleteFiscalReconciliationItem(id);
    if (!res.ok) {
      handleApiError(res, "Failed to delete fiscal item.");
      return;
    }
    setNotice("Fiscal adjustment removed.");
    await reload();
  }

  async function handleSeedMappings() {
    setSubmitting(true);
    try {
      const res = await seedDefaultTaxMappings();
      if (!res.ok) {
        handleApiError(res, "Failed to seed default tax mappings.");
        return;
      }
      setNotice("Indonesian DJP standard tax mappings seeded.");
      await reload();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateMapping(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!mapCode.trim() || !mapName.trim() || !mapObjCode.trim()) return;
    setSubmitting(true);
    try {
      const res = await createTaxMapping({
        code: mapCode.trim().toUpperCase(),
        name: mapName.trim(),
        tax_category: mapCat,
        tax_object_code: mapObjCode.trim(),
        rate_npwp: Number(mapRateNpwp) || 0,
        rate_non_npwp: Number(mapRateNonNpwp) || 0,
      });
      if (!res.ok) {
        handleApiError(res, "Failed to create tax mapping.");
        return;
      }
      setMapCode("");
      setMapName("");
      setMapObjCode("");
      setNotice("Tax mapping created.");
      await reload();
    } finally {
      setSubmitting(false);
    }
  }

  const activePeriodRecord = periods.find((p) => p.period_ym === periodYm) ?? ppnCalc?.tax_period ?? null;

  return (
    <ErpListWorkspaceShell<TaxTab>
      title="Indonesian Tax Compliance Center (DJP / Coretax)"
      description="SPT Masa PPN 1111 reconciliation, official e-Faktur CSV & Coretax XML exports, e-Bupot Unifikasi register, PPh 25 installments, and Corporate Fiscal Reconciliation."
      subNav={<FinanceSubNav />}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <ErpInput
            aria-label="Tax Period Month"
            type="month"
            value={periodYm}
            onChange={(e) => {
              const next = e.target.value;
              setPeriodYm(next);
              const yr = Number(next.slice(0, 4));
              if (yr >= 2000 && yr <= 2100) setFiscalYear(yr);
            }}
            className="w-40"
          />
          <ErpRefreshButton
            onClick={() => void reload()}
            refreshing={loading}
          />
        </div>
      }
      tabs={{
        ariaLabel: "Tax compliance tabs",
        activeKey: tab,
        onChange: setTab,
        items: [
          { key: "ppn", label: "SPT Masa PPN 1111 & e-Faktur" },
          {
            key: "ebupot",
            label: "e-Bupot Unifikasi",
            count: ebupots.length || undefined,
          },
          { key: "corporate", label: "Rekonsiliasi Fiskal & PPh 25" },
          {
            key: "mappings",
            label: "Master Tarif & Objek Pajak",
            count: mappings.length || undefined,
          },
        ],
      }}
      feedback={feedback}
      loading={loading}
      loadingMessage="Loading Indonesian tax compliance workspace..."
      className="space-y-6"
    >
      {/* Summary Strip */}
      {overview ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <div className="text-xs text-muted-foreground">
              PPN Keluaran ({periodYm})
            </div>
            <div className="mt-1 text-lg font-semibold tabular-nums">
              {formatIdr(overview.ppn_preview.summary.vat_output_tax)}
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <div className="text-xs text-muted-foreground">
              PPN Masukan Kreditabel
            </div>
            <div className="mt-1 text-lg font-semibold tabular-nums">
              {formatIdr(overview.ppn_preview.summary.vat_input_creditable_tax)}
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <div className="text-xs text-muted-foreground">
              Posisi SPT PPN ({overview.ppn_preview.position})
            </div>
            <div className="mt-1 text-lg font-semibold tabular-nums">
              {formatIdr(overview.ppn_preview.summary.net_vat_payable)}
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-4">
            <div className="text-xs text-muted-foreground">
              Estimasi Angsuran PPh 25 / Bln
            </div>
            <div className="mt-1 text-lg font-semibold tabular-nums">
              {formatIdr(overview.pph25_estimate.monthly_pph25_installment)}
            </div>
          </div>
        </div>
      ) : null}

      {tab === "ppn" && ppnCalc ? (
        <div className="space-y-6">
          <div className="rounded-xl border border-border/70 bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold">
                  SPT Masa PPN 1111 — Masa Pajak {periodYm}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Otomatis merekonsiliasi Faktur Penjualan & POS vs Tagihan
                  Pemasok Kreditabel/Non-Kreditabel serta Tax Amendments.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleExportEfaktur("OUTPUT")}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>e-Faktur CSV (Keluaran)</span>
                </ErpButton>
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleExportEfaktur("INPUT")}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>e-Faktur CSV (Masukan)</span>
                </ErpButton>
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleExportCoretax("OUTPUT")}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  <span>Coretax XML (Keluaran)</span>
                </ErpButton>
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleExportCoretax("INPUT")}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  <span>Coretax XML (Masukan)</span>
                </ErpButton>
              </div>
            </div>

            {canManage ? (
              <div className="grid grid-cols-1 gap-4 border-t border-border/60 pt-4 sm:grid-cols-4 items-end">
                <ErpFormField
                  label="Kompensasi Lebih Bayar Masa Lalu (IDR)"
                  htmlFor="prior-comp"
                >
                  <ErpInput
                    id="prior-comp"
                    type="number"
                    min="0"
                    value={priorCompensation}
                    onChange={(e) => setPriorCompensation(e.target.value)}
                  />
                </ErpFormField>
                <div>
                  <ErpCtaPillButton
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleCalculateSpt()}
                  >
                    <Calculator className="h-4 w-4" />
                    <span>Hitung & Simpan Draft SPT</span>
                  </ErpCtaPillButton>
                </div>
                {activePeriodRecord && activePeriodRecord.status !== "SUBMITTED" ? (
                  <>
                    <ErpFormField label="No. BPE DJP" htmlFor="bpe-no">
                      <ErpInput
                        id="bpe-no"
                        value={bpeNumber}
                        onChange={(e) => setBpeNumber(e.target.value)}
                        placeholder="BPE-..."
                      />
                    </ErpFormField>
                    <div className="flex gap-2">
                      <ErpInput
                        aria-label="NTPN"
                        value={ntpnNumber}
                        onChange={(e) => setNtpnNumber(e.target.value)}
                        placeholder="NTPN (opsional)"
                      />
                      <ErpButton
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void handleSubmitPeriod(activePeriodRecord.id)
                        }
                      >
                        Lapor
                      </ErpButton>
                    </div>
                  </>
                ) : activePeriodRecord ? (
                  <div className="sm:col-span-2 flex items-center gap-2 text-xs text-muted-foreground">
                    <ErpStatusBadge tone="mint">SUBMITTED</ErpStatusBadge>
                    <span>BPE: {activePeriodRecord.bpe_number}</span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
              <div className="border-b border-border/60 px-4 py-3 text-sm font-semibold">
                PPN Keluaran ({ppnCalc.output_items.length} dokumen)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-left uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Dokumen / NSFP</th>
                      <th className="px-3 py-2">Pelanggan</th>
                      <th className="px-3 py-2 text-right">DPP</th>
                      <th className="px-3 py-2 text-right">PPN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {ppnCalc.output_items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-6 text-center text-muted-foreground"
                        >
                          Tidak ada PPN Keluaran di masa pajak ini.
                        </td>
                      </tr>
                    ) : (
                      ppnCalc.output_items.map((item) => (
                        <tr key={`${item.source}-${item.document_id}`}>
                          <td className="px-3 py-2 font-mono">
                            <div>{item.document_number}</div>
                            {item.tax_invoice_no ? (
                              <div className="text-[11px] text-muted-foreground">
                                {item.tax_invoice_no}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2">{item.counterparty_name}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatIdr(item.dpp_amount)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-medium">
                            {formatIdr(item.ppn_amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
              <div className="border-b border-border/60 px-4 py-3 text-sm font-semibold">
                PPN Masukan ({ppnCalc.input_items.length} dokumen)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-left uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Dokumen / Faktur</th>
                      <th className="px-3 py-2">Pemasok</th>
                      <th className="px-3 py-2">Kredit</th>
                      <th className="px-3 py-2 text-right">PPN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {ppnCalc.input_items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-6 text-center text-muted-foreground"
                        >
                          Tidak ada PPN Masukan di masa pajak ini.
                        </td>
                      </tr>
                    ) : (
                      ppnCalc.input_items.map((item) => (
                        <tr key={item.document_id}>
                          <td className="px-3 py-2 font-mono">
                            <div>{item.document_number}</div>
                            {item.tax_invoice_no ? (
                              <div className="text-[11px] text-muted-foreground">
                                {item.tax_invoice_no}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2">{item.counterparty_name}</td>
                          <td className="px-3 py-2">
                            <ErpStatusBadge
                              tone={
                                item.is_vat_creditable !== false
                                  ? "mint"
                                  : "warning"
                              }
                            >
                              {item.is_vat_creditable !== false
                                ? "Kreditabel"
                                : "Non-Kredit"}
                            </ErpStatusBadge>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-medium">
                            {formatIdr(item.ppn_amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {tab === "ebupot" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {canManage ? (
            <form
              onSubmit={(e) => void handleCreateEbupot(e)}
              className="lg:col-span-4 rounded-xl border border-border/70 bg-card p-5 space-y-3 h-fit"
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ReceiptText className="h-4 w-4 text-primary" />
                <span>Catat Bukti Potong e-Bupot</span>
              </div>
              <ErpFormField label="Arah Potongan" htmlFor="eb-dir">
                <ErpSelect
                  id="eb-dir"
                  value={bupotDir}
                  onChange={(e) =>
                    setBupotDir(e.target.value as WithholdingDirection)
                  }
                >
                  <option value="PAYABLE">PAYABLE (Potong PPh Vendor)</option>
                  <option value="PREPAID">PREPAID (Dipotong Customer)</option>
                </ErpSelect>
              </ErpFormField>
              <ErpFormField label="Jenis PPh" htmlFor="eb-cat">
                <ErpSelect
                  id="eb-cat"
                  value={bupotCat}
                  onChange={(e) =>
                    setBupotCat(e.target.value as WithholdingCategory)
                  }
                >
                  <option value="PPH_23">PPh Pasal 23</option>
                  <option value="PPH_4_2">PPh Pasal 4(2) Final</option>
                  <option value="PPH_22">PPh Pasal 22</option>
                </ErpSelect>
              </ErpFormField>
              <ErpFormField label="Kode Objek Pajak" htmlFor="eb-obj" required>
                <ErpInput
                  id="eb-obj"
                  value={bupotObjCode}
                  onChange={(e) => setBupotObjCode(e.target.value)}
                  required
                />
              </ErpFormField>
              <ErpFormField
                label="Nama Lawan Transaksi"
                htmlFor="eb-party"
                required
              >
                <ErpInput
                  id="eb-party"
                  value={bupotCounterparty}
                  onChange={(e) => setBupotCounterparty(e.target.value)}
                  required
                />
              </ErpFormField>
              <ErpFormField label="NPWP" htmlFor="eb-npwp">
                <ErpInput
                  id="eb-npwp"
                  value={bupotNpwp}
                  onChange={(e) => setBupotNpwp(e.target.value)}
                  placeholder="15/16 digit NPWP"
                />
              </ErpFormField>
              <ErpFormField label="Tanggal Bukti Potong" htmlFor="eb-date">
                <ErpInput
                  id="eb-date"
                  type="date"
                  value={bupotDate}
                  onChange={(e) => setBupotDate(e.target.value)}
                  required
                />
              </ErpFormField>
              <div className="grid grid-cols-2 gap-2">
                <ErpFormField label="DPP (IDR)" htmlFor="eb-dpp" required>
                  <ErpInput
                    id="eb-dpp"
                    type="number"
                    min="1"
                    value={bupotDpp}
                    onChange={(e) => setBupotDpp(e.target.value)}
                    required
                  />
                </ErpFormField>
                <ErpFormField label="Tarif (%)" htmlFor="eb-rate" required>
                  <ErpInput
                    id="eb-rate"
                    type="number"
                    step="0.01"
                    min="0"
                    value={bupotRate}
                    onChange={(e) => setBupotRate(e.target.value)}
                    required
                  />
                </ErpFormField>
              </div>
              <ErpCtaPillButton
                type="submit"
                disabled={submitting}
                className="w-full justify-center"
              >
                <Plus className="h-4 w-4" />
                <span>Simpan Bukti Potong</span>
              </ErpCtaPillButton>
            </form>
          ) : null}

          <div
            className={
              canManage
                ? "lg:col-span-8 space-y-3"
                : "lg:col-span-12 space-y-3"
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                Register e-Bupot Unifikasi ({periodYm})
              </h3>
              <div className="flex gap-2">
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void downloadEbupotCsv({ branch_id: branchParam, period_ym: periodYm })}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Ekspor CSV</span>
                </ErpButton>
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void downloadEbupotXml({ branch_id: branchParam, period_ym: periodYm })}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  <span>Ekspor XML</span>
                </ErpButton>
              </div>
            </div>
            <div className="rounded-xl border border-border/70 bg-card overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-border/60 bg-muted/30 text-left uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Nomor</th>
                    <th className="px-3 py-2">Jenis</th>
                    <th className="px-3 py-2">Lawan Transaksi</th>
                    <th className="px-3 py-2 text-right">DPP</th>
                    <th className="px-3 py-2 text-right">PPh</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {ebupots.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-3 py-6 text-center text-muted-foreground"
                      >
                        Belum ada bukti potong PPh untuk masa pajak {periodYm}.
                      </td>
                    </tr>
                  ) : (
                    ebupots.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 font-mono">
                          <div>{b.certificate_number}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {b.tax_object_code}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <ErpStatusBadge
                            tone={b.direction === "PREPAID" ? "mint" : "sky"}
                          >
                            {b.tax_category} · {b.direction}
                          </ErpStatusBadge>
                        </td>
                        <td className="px-3 py-2">{b.counterparty_name}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatIdr(b.dpp_amount)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-medium">
                          {formatIdr(b.tax_amount)}
                        </td>
                        <td className="px-3 py-2">
                          <ErpStatusBadge tone="neutral">{b.status}</ErpStatusBadge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {tab === "corporate" && fiscalRecon && pph25 ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border/70 bg-card p-4">
              <div className="text-xs text-muted-foreground">
                Laba Komersial ({fiscalYear})
              </div>
              <div className="mt-1 text-base font-semibold tabular-nums">
                {formatIdr(fiscalRecon.summary.commercial_net_profit)}
              </div>
            </div>
            <div className="rounded-xl border border-border/70 bg-card p-4">
              <div className="text-xs text-muted-foreground">
                Koreksi Fiskal (+ / -)
              </div>
              <div className="mt-1 text-sm font-semibold tabular-nums">
                +{formatIdr(fiscalRecon.summary.total_positive_adjustments)} / -
                {formatIdr(fiscalRecon.summary.total_negative_adjustments)}
              </div>
            </div>
            <div className="rounded-xl border border-border/70 bg-card p-4">
              <div className="text-xs text-muted-foreground">
                Penghasilan Kena Pajak (PKP)
              </div>
              <div className="mt-1 text-base font-semibold tabular-nums">
                {formatIdr(fiscalRecon.summary.fiscal_taxable_income)}
              </div>
            </div>
            <div className="rounded-xl border border-border/70 bg-card p-4">
              <div className="text-xs text-muted-foreground">
                PPh Badan (22%) / PPh 25 Bln
              </div>
              <div className="mt-1 text-sm font-semibold tabular-nums">
                {formatIdr(fiscalRecon.summary.estimated_pph_badan)} ·{" "}
                {formatIdr(pph25.monthly_pph25_installment)}/bln
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {canManage ? (
              <form
                onSubmit={(e) => void handleAddFiscalItem(e)}
                className="lg:col-span-4 rounded-xl border border-border/70 bg-card p-5 space-y-3 h-fit"
              >
                <h3 className="text-sm font-semibold">
                  Tambah Koreksi Fiskal ({fiscalYear})
                </h3>
                <ErpFormField label="Akun COA" htmlFor="fr-coa" required>
                  <ErpSelect
                    id="fr-coa"
                    value={adjCoaId}
                    onChange={(e) => setAdjCoaId(e.target.value)}
                  >
                    {coas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </ErpSelect>
                </ErpFormField>
                <ErpFormField label="Jenis Koreksi" htmlFor="fr-type" required>
                  <ErpSelect
                    id="fr-type"
                    value={adjType}
                    onChange={(e) =>
                      setAdjType(e.target.value as FiscalAdjustmentType)
                    }
                  >
                    <option value="POSITIVE_PERMANENT">
                      Koreksi Positif (Beda Tetap)
                    </option>
                    <option value="POSITIVE_TEMPORARY">
                      Koreksi Positif (Beda Waktu)
                    </option>
                    <option value="NEGATIVE_PERMANENT">
                      Koreksi Negatif (Beda Tetap)
                    </option>
                    <option value="NEGATIVE_TEMPORARY">
                      Koreksi Negatif (Beda Waktu)
                    </option>
                  </ErpSelect>
                </ErpFormField>
                <ErpFormField label="Nominal (IDR)" htmlFor="fr-amt" required>
                  <ErpInput
                    id="fr-amt"
                    type="number"
                    min="1"
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                    required
                  />
                </ErpFormField>
                <ErpFormField label="Dasar Hukum / Catatan" htmlFor="fr-basis">
                  <ErpInput
                    id="fr-basis"
                    value={adjBasis}
                    onChange={(e) => setAdjBasis(e.target.value)}
                    placeholder="mis. Pasal 9(1) UU PPh"
                  />
                </ErpFormField>
                <ErpCtaPillButton
                  type="submit"
                  disabled={submitting}
                  className="w-full justify-center"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Koreksi</span>
                </ErpCtaPillButton>
              </form>
            ) : null}

            <div
              className={
                canManage
                  ? "lg:col-span-8 rounded-xl border border-border/70 bg-card overflow-x-auto"
                  : "lg:col-span-12 rounded-xl border border-border/70 bg-card overflow-x-auto"
              }
            >
              <table className="w-full text-xs">
                <thead className="border-b border-border/60 bg-muted/30 text-left uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">COA</th>
                    <th className="px-3 py-2">Jenis Koreksi</th>
                    <th className="px-3 py-2">Dasar Hukum</th>
                    <th className="px-3 py-2 text-right">Nominal</th>
                    {canManage ? <th className="px-3 py-2 text-right">Aksi</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {fiscalRecon.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManage ? 5 : 4}
                        className="px-3 py-6 text-center text-muted-foreground"
                      >
                        Belum ada koreksi fiskal untuk tahun pajak {fiscalYear}.
                      </td>
                    </tr>
                  ) : (
                    fiscalRecon.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2">
                          <span className="font-mono font-semibold">
                            {item.coa_code}
                          </span>{" "}
                          {item.coa_name}
                        </td>
                        <td className="px-3 py-2">
                          <ErpStatusBadge
                            tone={
                              item.direction === "POSITIVE" ? "warning" : "mint"
                            }
                          >
                            {item.adjustment_type}
                          </ErpStatusBadge>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {item.tax_basis_reference ?? "-"}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-medium">
                          {formatIdr(item.amount)}
                        </td>
                        {canManage ? (
                          <td className="px-3 py-2 text-right">
                            <ErpButton
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleDeleteFiscalItem(item.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </ErpButton>
                          </td>
                        ) : null}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {tab === "mappings" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              Master Tarif & Kode Objek Pajak DJP
            </h3>
            {canManage ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() => void handleSeedMappings()}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Seed Tarif Standar Indonesia (PPN/PPh 23/4(2)/22)</span>
              </ErpButton>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {canManage ? (
              <form
                onSubmit={(e) => void handleCreateMapping(e)}
                className="lg:col-span-4 rounded-xl border border-border/70 bg-card p-5 space-y-3 h-fit"
              >
                <ErpFormField label="Kode Mapping" htmlFor="tm-code" required>
                  <ErpInput
                    id="tm-code"
                    value={mapCode}
                    onChange={(e) => setMapCode(e.target.value)}
                    placeholder="PPH23-TECH"
                    required
                  />
                </ErpFormField>
                <ErpFormField label="Nama Objek Pajak" htmlFor="tm-name" required>
                  <ErpInput
                    id="tm-name"
                    value={mapName}
                    onChange={(e) => setMapName(e.target.value)}
                    required
                  />
                </ErpFormField>
                <ErpFormField label="Kategori" htmlFor="tm-cat">
                  <ErpSelect
                    id="tm-cat"
                    value={mapCat}
                    onChange={(e) =>
                      setMapCat(e.target.value as TaxMappingCategory)
                    }
                  >
                    <option value="PPN">PPN</option>
                    <option value="PPH_23">PPh 23</option>
                    <option value="PPH_4_2">PPh 4(2)</option>
                    <option value="PPH_22">PPh 22</option>
                    <option value="PPH_21">PPh 21</option>
                  </ErpSelect>
                </ErpFormField>
                <ErpFormField label="Kode Objek DJP" htmlFor="tm-obj" required>
                  <ErpInput
                    id="tm-obj"
                    value={mapObjCode}
                    onChange={(e) => setMapObjCode(e.target.value)}
                    placeholder="24-104-01"
                    required
                  />
                </ErpFormField>
                <div className="grid grid-cols-2 gap-2">
                  <ErpFormField label="Tarif NPWP (%)" htmlFor="tm-npwp">
                    <ErpInput
                      id="tm-npwp"
                      type="number"
                      step="0.01"
                      value={mapRateNpwp}
                      onChange={(e) => setMapRateNpwp(e.target.value)}
                    />
                  </ErpFormField>
                  <ErpFormField label="Non-NPWP (%)" htmlFor="tm-non">
                    <ErpInput
                      id="tm-non"
                      type="number"
                      step="0.01"
                      value={mapRateNonNpwp}
                      onChange={(e) => setMapRateNonNpwp(e.target.value)}
                    />
                  </ErpFormField>
                </div>
                <ErpCtaPillButton
                  type="submit"
                  disabled={submitting}
                  className="w-full justify-center"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Mapping</span>
                </ErpCtaPillButton>
              </form>
            ) : null}

            <div
              className={
                canManage
                  ? "lg:col-span-8 rounded-xl border border-border/70 bg-card overflow-x-auto"
                  : "lg:col-span-12 rounded-xl border border-border/70 bg-card overflow-x-auto"
              }
            >
              <table className="w-full text-xs">
                <thead className="border-b border-border/60 bg-muted/30 text-left uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Kode</th>
                    <th className="px-3 py-2">Objek Pajak</th>
                    <th className="px-3 py-2">Kategori</th>
                    <th className="px-3 py-2 text-right">NPWP / Non</th>
                    {canManage ? <th className="px-3 py-2 text-right">Aksi</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {mappings.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManage ? 5 : 4}
                        className="px-3 py-6 text-center text-muted-foreground"
                      >
                        Belum ada mapping tarif pajak. Klik &quot;Seed Tarif Standar Indonesia&quot;.
                      </td>
                    </tr>
                  ) : (
                    mappings.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 font-mono font-semibold">
                          <div>{m.code}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {m.tax_object_code}
                          </div>
                        </td>
                        <td className="px-3 py-2">{m.name}</td>
                        <td className="px-3 py-2">
                          <ErpStatusBadge tone="sky">{m.tax_category}</ErpStatusBadge>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {m.rate_npwp}% / {m.rate_non_npwp}%
                        </td>
                        {canManage ? (
                          <td className="px-3 py-2 text-right">
                            <ErpButton
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                void deleteTaxMapping(m.id).then(() => reload())
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </ErpButton>
                          </td>
                        ) : null}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </ErpListWorkspaceShell>
  );
}

export function TaxComplianceWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Indonesian Tax Compliance Center...">
      <TaxComplianceWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
