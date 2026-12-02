"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  PdpComplianceOverviewResponse,
  PdpProcessingClassification,
  PdpSubjectType,
} from "@japra/api-contract";
import {
  fetchPdpComplianceOverview,
  requestPdpSubjectErasure,
  requestPdpSubjectExport,
  upsertTenantRopaRecord,
} from "../../lib/workspace/client/pdpComplianceClient";

export function PdpComplianceView() {
  const [data, setData] = useState<PdpComplianceOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const [subjectType, setSubjectType] = useState<PdpSubjectType>("CUSTOMER");
  const [subjectId, setSubjectId] = useState("");
  const [ropaCode, setRopaCode] = useState("");
  const [ropaName, setRopaName] = useState("");
  const [ropaPurpose, setRopaPurpose] = useState("");
  const [ropaClassification, setRopaClassification] =
    useState<PdpProcessingClassification>("PSEUDONYMIZATION");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchPdpComplianceOverview());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function handleExport() {
    if (!subjectId.trim()) return;
    setMessage(null);
    const res = await requestPdpSubjectExport({ subject_type: subjectType, subject_id: subjectId.trim() });
    setMessage(`Export completed (Request ID: ${res.request_id}).`);
    await load();
  }

  async function handleErasure() {
    if (!subjectId.trim()) return;
    setMessage(null);
    const res = await requestPdpSubjectErasure({ subject_type: subjectType, subject_id: subjectId.trim() });
    setMessage(`Pseudonymized as ${res.redacted_label} (UU KUP Vault: ${res.legal_override_applied ? "Applied" : "None"}).`);
    await load();
  }

  async function handleAddRopa(e: React.FormEvent) {
    e.preventDefault();
    if (!ropaCode.trim() || !ropaName.trim()) return;
    setMessage(null);
    await upsertTenantRopaRecord({
      activity_code: ropaCode.trim(),
      activity_name: ropaName.trim(),
      purpose: ropaPurpose.trim() || "Operational processing under UU PDP",
      legal_basis: "UU_KUP_10_YEAR_TAX_RETENTION",
      processing_classification: ropaClassification,
      data_categories: ["identity", "tax_id", "transaction_history"],
      retention_policy: "10 years (UU KUP)",
    });
    setRopaCode("");
    setRopaName("");
    setRopaPurpose("");
    setMessage("RoPA record saved.");
    await load();
  }

  if (loading && !data) {
    return <p className="text-sm text-slate-500">Loading UU PDP Compliance & Governance…</p>;
  }

  const fatigue = data?.escalation_fatigue_alert;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">UU PDP Compliance & Data Governance</h1>
        <p className="text-sm text-slate-600">
          Data Subject Rights (Export & Pseudonymization), UU KUP 10-Year Encrypted Tax Vault, RoPA, and Gate 2 Escalation Guard.
        </p>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {fatigue?.triggered && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="font-semibold">Gate 2 Escalation Volume Guard Triggered</div>
          <p className="mt-1">{fatigue.recommendation}</p>
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-800">Data Subject Rights (Export / Pseudonymization)</h2>
        <div className="flex flex-wrap gap-2">
          <select
            value={subjectType}
            onChange={(e) => setSubjectType(e.target.value as PdpSubjectType)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="CUSTOMER">Customer</option>
            <option value="SUPPLIER">Supplier</option>
            <option value="EMPLOYEE">Employee</option>
            <option value="USER">User</option>
          </select>
          <input
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            placeholder="Subject UUID"
            className="min-w-72 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
          <button onClick={() => void handleExport()} className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white">
            Export PII
          </button>
          <button onClick={() => void handleErasure()} className="rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-medium text-white">
            Pseudonymize & Vault
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-800">Record of Processing Activities (RoPA)</h2>
        <form onSubmit={(e) => void handleAddRopa(e)} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input value={ropaCode} onChange={(e) => setRopaCode(e.target.value)} placeholder="Code (e.g. ROPA-TAX)" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
          <input value={ropaName} onChange={(e) => setRopaName(e.target.value)} placeholder="Activity Name" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
          <select value={ropaClassification} onChange={(e) => setRopaClassification(e.target.value as PdpProcessingClassification)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm">
            <option value="PSEUDONYMIZATION">PSEUDONYMIZATION</option>
            <option value="ENCRYPTION">ENCRYPTION</option>
            <option value="ANONYMIZATION">ANONYMIZATION</option>
          </select>
          <button type="submit" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">
            Save RoPA
          </button>
        </form>
        <div className="divide-y divide-slate-100 text-sm">
          {(data?.ropa_records ?? []).map((r) => (
            <div key={r.id} className="flex items-center justify-between py-2">
              <div>
                <span className="font-mono text-xs text-slate-500 mr-2">{r.activity_code}</span>
                <span className="font-medium text-slate-800">{r.activity_name}</span>
              </div>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{r.processing_classification}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
        <h2 className="text-sm font-semibold text-slate-800">
          UU KUP Tax Compliance Vault ({data?.tax_vault_summary.total_records ?? 0} encrypted records)
        </h2>
        <p className="text-xs text-slate-500">
          Payloads are AES-256-GCM encrypted with 10-year retention and never exposed to standard ERP views.
        </p>
      </section>
    </div>
  );
}
