"use client";

import type {
  JkkRiskClass,
  JkkRiskOptionDto,
  PayrollStatutoryConfigDto,
  PayslipPasswordMode,
} from "@japra/api-contract";
import { Save } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { HrSubNav } from "@/components/erp/hr/HrSubNav";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpLinkButton,
  ErpSelect,
  ErpSwitchField,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import {
  fetchPayrollStatutoryConfig,
  updatePayrollStatutoryConfig,
} from "@/lib/workspace/workspaceClient";

export function PayrollSettingsWorkspace() {
  const { feedback, submitting, runMutation } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [config, setConfig] = useState<PayrollStatutoryConfigDto | null>(null);
  const [jkkOptions, setJkkOptions] = useState<JkkRiskOptionDto[]>([]);
  const [canEdit, setCanEdit] = useState(false);

  const [bpjsKesEnabled, setBpjsKesEnabled] = useState(true);
  const [bpjsTkEnabled, setBpjsTkEnabled] = useState(true);
  const [bpjsKesCap, setBpjsKesCap] = useState("12000000");
  const [bpjsJpCap, setBpjsJpCap] = useState("10547400");
  const [jkkRiskClass, setJkkRiskClass] = useState<JkkRiskClass>("CLASS_1");
  const [defaultPph21Method, setDefaultPph21Method] = useState<"GROSS" | "NETT" | "GROSS_UP">(
    "GROSS",
  );
  const [payslipPasswordMode, setPayslipPasswordMode] = useState<PayslipPasswordMode>("NONE");
  const [companyNpwp, setCompanyNpwp] = useState("");
  const [taxSignerName, setTaxSignerName] = useState("");
  const [taxSignerNpwp, setTaxSignerNpwp] = useState("");

  const applyConfig = useCallback((cfg: PayrollStatutoryConfigDto) => {
    setConfig(cfg);
    setBpjsKesEnabled(cfg.bpjs_kes_enabled);
    setBpjsTkEnabled(cfg.bpjs_tk_enabled);
    setBpjsKesCap(String(cfg.bpjs_kes_cap));
    setBpjsJpCap(String(cfg.bpjs_jp_cap));
    setJkkRiskClass(cfg.jkk_risk_class);
    setDefaultPph21Method(cfg.default_pph21_method);
    setPayslipPasswordMode(cfg.payslip_password_mode ?? "NONE");
    setCompanyNpwp(cfg.company_npwp ?? "");
    setTaxSignerName(cfg.tax_signer_name ?? "");
    setTaxSignerNpwp(cfg.tax_signer_npwp ?? "");
  }, []);

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchPayrollStatutoryConfig();
      if (!isCurrent()) return;
      if (!res.ok || !res.data) {
        handleApiError(res.data, "Failed to load statutory payroll settings.");
        return;
      }
      applyConfig(res.data.data);
      setJkkOptions(res.data.jkk_risk_options);
      setCanEdit(res.data.can_edit);
    },
    [applyConfig, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canEdit) return;
    await runMutation(
      () =>
        updatePayrollStatutoryConfig({
          bpjs_kes_enabled: bpjsKesEnabled,
          bpjs_tk_enabled: bpjsTkEnabled,
          bpjs_kes_cap: Number(bpjsKesCap || "12000000"),
          bpjs_jp_cap: Number(bpjsJpCap || "10547400"),
          jkk_risk_class: jkkRiskClass,
          default_pph21_method: defaultPph21Method,
          payslip_password_mode: payslipPasswordMode,
          company_npwp: companyNpwp.trim() || null,
          tax_signer_name: taxSignerName.trim() || null,
          tax_signer_npwp: taxSignerNpwp.trim() || null,
        }),
      {
        errorFallback: "Failed to update BPJS & PPh 21 statutory settings.",
        successNotice: "BPJS caps, JKK risk class, and PPh 21 defaults saved.",
        onSuccess: async (res) => {
          if (res.data?.data) {
            applyConfig(res.data.data);
          }
          await reload();
        },
      },
    );
  }

  return (
    <ErpListWorkspaceShell
      title="HR Payroll & Statutory Settings"
      description="Configure per-tenant BPJS wage caps, BPJS TK JKK risk class (0.24%–1.74%), default PPh 21 TER method, and DJP 1721-A1 signer metadata."
      headerActions={
        <ErpLinkButton href="/hr/payroll" variant="secondary" size="sm">
          Back to Payroll Runs
        </ErpLinkButton>
      }
      subNav={<HrSubNav />}
      feedback={feedback}
      loading={loading}
      loadingMessage="Loading BPJS and PPh 21 statutory configuration..."
    >
      {config ? (
        <form onSubmit={handleSave} className="space-y-6">
          {!canEdit ? (
            <ErpCallout tone="caution" className="p-3.5">
              Read-only view: only Tenant Admins or HR Payroll officers can update statutory BPJS caps and tax parameters.
            </ErpCallout>
          ) : null}

          <section
            aria-labelledby="cfg-bpjs-heading"
            className="space-y-4 rounded-[var(--erp-r-tile)] border border-line bg-surface p-5"
          >
            <ErpSectionHeader
              id="cfg-bpjs-heading"
              title="BPJS Kesehatan & Ketenagakerjaan Statutory Caps"
              description="All future payroll runs automatically cap Kesehatan & JP wage bases and apply the selected JKK risk class."
            />
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <ErpSwitchField
                  id="cfg-bpjs-kes"
                  label="Enable BPJS Kesehatan (4% Employer / 1% Employee)"
                  description="Applies capped wage basis up to bpjs_kes_cap."
                  checked={bpjsKesEnabled}
                  onCheckedChange={setBpjsKesEnabled}
                  disabled={!canEdit || submitting}
                />
                <ErpSwitchField
                  id="cfg-bpjs-tk"
                  label="Enable BPJS Ketenagakerjaan (JKK, JKM, JHT, JP)"
                  description="Applies uncapped JHT/JKK/JKM and JP-capped pension contributions."
                  checked={bpjsTkEnabled}
                  onCheckedChange={setBpjsTkEnabled}
                  disabled={!canEdit || submitting}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <ErpFormField
                  htmlFor="cfg-kes-cap"
                  label="BPJS Kesehatan Wage Cap (IDR)"
                  hint="Statutory maximum Rp 12.000.000 per month."
                >
                  <ErpInput
                    id="cfg-kes-cap"
                    type="number"
                    min={0}
                    step="1000"
                    mono
                    value={bpjsKesCap}
                    onChange={(e) => setBpjsKesCap(e.target.value)}
                    disabled={!canEdit || submitting}
                  />
                </ErpFormField>

                <ErpFormField
                  htmlFor="cfg-jp-cap"
                  label="BPJS JP (Jaminan Pensiun) Wage Cap (IDR)"
                  hint="Update annually per BPJS TK circular without code changes."
                >
                  <ErpInput
                    id="cfg-jp-cap"
                    type="number"
                    min={0}
                    step="100"
                    mono
                    value={bpjsJpCap}
                    onChange={(e) => setBpjsJpCap(e.target.value)}
                    disabled={!canEdit || submitting}
                  />
                </ErpFormField>

                <ErpFormField
                  htmlFor="cfg-jkk-class"
                  label="JKK Risk Class (PP 44/2015)"
                  hint="Determines employer JKK contribution rate (0.24%–1.74%)."
                >
                  <ErpSelect
                    id="cfg-jkk-class"
                    value={jkkRiskClass}
                    onChange={(e) => setJkkRiskClass(e.target.value as JkkRiskClass)}
                    disabled={!canEdit || submitting}
                  >
                    {jkkOptions.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </ErpSelect>
                </ErpFormField>
              </div>
            </div>
          </section>

          <section
            aria-labelledby="cfg-pph21-heading"
            className="space-y-4 rounded-[var(--erp-r-tile)] border border-line bg-surface p-5"
          >
            <ErpSectionHeader
              id="cfg-pph21-heading"
              title="PPh 21 TER (PMK 168/2023) & DJP 1721-A1 Metadata"
              description="Default monthly withholding treatment and company tax identity used on 1721-A1 & Coretax e-Bupot 21 exports."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <ErpFormField htmlFor="cfg-pph21-method" label="Default PPh 21 Tax Method">
                <ErpSelect
                  id="cfg-pph21-method"
                  value={defaultPph21Method}
                  onChange={(e) =>
                    setDefaultPph21Method(e.target.value as "GROSS" | "NETT" | "GROSS_UP")
                  }
                  disabled={!canEdit || submitting}
                >
                  <option value="GROSS">GROSS — Potong dari gaji karyawan</option>
                  <option value="NETT">NETT — Ditanggung perusahaan (tanpa tunjangan pajak)</option>
                  <option value="GROSS_UP">GROSS UP — Tunjangan pajak konvergen</option>
                </ErpSelect>
              </ErpFormField>

              <ErpFormField htmlFor="cfg-payslip-password" label="Payslip PDF Encryption Mode">
                <ErpSelect
                  id="cfg-payslip-password"
                  value={payslipPasswordMode}
                  onChange={(e) => setPayslipPasswordMode(e.target.value as PayslipPasswordMode)}
                  disabled={!canEdit || submitting}
                >
                  <option value="NONE">NONE — Unencrypted PDF</option>
                  <option value="BIRTH_DATE">BIRTH_DATE — Protected by DDMMYYYY</option>
                  <option value="NIK">NIK — Protected by Employee NIK (Vault)</option>
                </ErpSelect>
              </ErpFormField>

              <ErpFormField htmlFor="cfg-company-npwp" label="Company NPWP / NITKU (16-digit)">
                <ErpInput
                  id="cfg-company-npwp"
                  type="text"
                  mono
                  value={companyNpwp}
                  onChange={(e) => setCompanyNpwp(e.target.value)}
                  placeholder="0000000000000000"
                  disabled={!canEdit || submitting}
                />
              </ErpFormField>

              <ErpFormField htmlFor="cfg-signer-name" label="1721-A1 Authorized Signer Name">
                <ErpInput
                  id="cfg-signer-name"
                  type="text"
                  value={taxSignerName}
                  onChange={(e) => setTaxSignerName(e.target.value)}
                  placeholder="e.g., Direktur Keuangan"
                  disabled={!canEdit || submitting}
                />
              </ErpFormField>

              <ErpFormField htmlFor="cfg-signer-npwp" label="1721-A1 Signer NPWP">
                <ErpInput
                  id="cfg-signer-npwp"
                  type="text"
                  mono
                  value={taxSignerNpwp}
                  onChange={(e) => setTaxSignerNpwp(e.target.value)}
                  placeholder="Optional signer NPWP"
                  disabled={!canEdit || submitting}
                />
              </ErpFormField>
            </div>
          </section>

          {canEdit ? (
            <div className="flex justify-end">
              <ErpButton type="submit" variant="cta" disabled={submitting}>
                <Save className="size-3.5" aria-hidden />
                <span>{submitting ? "Saving..." : "Save Statutory Settings"}</span>
              </ErpButton>
            </div>
          ) : null}
        </form>
      ) : null}
    </ErpListWorkspaceShell>
  );
}
