"use client";

import { ArrowLeft, Building2, FileCheck2, Landmark, ShieldCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { createSupplier } from "@/lib/workspace/workspaceClient";

function CreateSupplierContent() {
  const router = useRouter();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();

  const branchParam = useMemo(() => {
    if (selectedScope !== "ALL") return selectedScope;
    const units = context?.organization.business_units ?? [];
    const firstActiveBranch = units
      .flatMap((unit) => unit.branches)
      .find((branch) => branch.status === "ACTIVE" && branch.active_modules.includes("purchasing"));
    return context?.user.branch_id ?? firstActiveBranch?.id ?? undefined;
  }, [selectedScope, context]);

  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [npwp, setNpwp] = useState("");
  const [terms, setTerms] = useState("30");
  const [bankCode, setBankCode] = useState("");
  const [bankAccount, setBankAccount] = useState("");
  const [bankHolder, setBankHolder] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!code.trim() || !name.trim()) {
      feedback.setErrorMessage("Supplier code and name are required.");
      return;
    }

    setSubmitting(true);
    const res = await createSupplier({
      branch_id: branchParam,
      code: code.trim(),
      name: name.trim(),
      contact_email: email.trim() || undefined,
      phone_number: phone.trim() || undefined,
      tax_id_npwp: npwp.trim() || undefined,
      payment_terms_days: Number(terms) || 0,
      bank_code: bankCode.trim() || undefined,
      bank_account_number: bankAccount.trim() || undefined,
      bank_account_holder: bankHolder.trim() || undefined,
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.data) {
      feedback.handleApiError(res.data, "Failed to register new supplier.");
      return;
    }

    const created = res.data.data;
    router.push(`/purchasing/suppliers?created=${encodeURIComponent(created.code)}`);
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · Vendor Master"
        title="Add Supplier"
        description="Register a new vendor with contact details, NPWP, payment terms, and disbursement bank account."
        actions={
          <Link
            href="/purchasing/suppliers"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>Back to Suppliers</span>
          </Link>
        }
      />

      <PurchasingSubNav />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <div className="space-y-5 lg:col-span-8">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 border-b border-line pb-3">
              <Building2 className="size-4 text-accent" aria-hidden />
              <div>
                <h2 className="text-sm font-semibold text-ink">Vendor Profile &amp; Payment Terms</h2>
                <p className="text-[11px] text-muted">
                  Core vendor profile, PO contact details, NPWP, and default payment terms.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="supplier-code" className="block text-xs font-medium text-ink">
                  Supplier Code *
                </label>
                <input
                  id="supplier-code"
                  name="code"
                  required
                  maxLength={60}
                  placeholder="e.g., SUP-001"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs uppercase text-ink"
                />
              </div>

              <div>
                <label htmlFor="supplier-name" className="block text-xs font-medium text-ink">
                  Legal / Trading Name *
                </label>
                <input
                  id="supplier-name"
                  name="name"
                  required
                  maxLength={200}
                  placeholder="e.g., PT Sumber Makmur Jaya"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                />
              </div>

              <div>
                <label htmlFor="supplier-email" className="block text-xs font-medium text-ink">
                  Contact Email
                </label>
                <input
                  id="supplier-email"
                  name="contact_email"
                  type="email"
                  autoComplete="email"
                  maxLength={255}
                  placeholder="procurement@vendor.co.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                />
              </div>

              <div>
                <label htmlFor="supplier-phone" className="block text-xs font-medium text-ink">
                  Phone / WhatsApp
                </label>
                <input
                  id="supplier-phone"
                  name="phone_number"
                  type="tel"
                  autoComplete="tel"
                  maxLength={40}
                  placeholder="0812xxxxxxxx"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                />
              </div>

              <div>
                <label htmlFor="supplier-npwp" className="block text-xs font-medium text-ink">
                  NPWP (Optional)
                </label>
                <input
                  id="supplier-npwp"
                  name="tax_id_npwp"
                  maxLength={40}
                  placeholder="01.234.567.8-901.000"
                  value={npwp}
                  onChange={(e) => setNpwp(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
                />
              </div>

              <div>
                <label htmlFor="supplier-terms" className="block text-xs font-medium text-ink">
                  Payment Terms (Days)
                </label>
                <input
                  id="supplier-terms"
                  name="payment_terms_days"
                  type="number"
                  min="0"
                  max="365"
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
                />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 border-b border-line pb-3">
              <Landmark className="size-4 text-accent" aria-hidden />
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Disbursement Bank Account (Optional)
                </h2>
                <p className="text-[11px] text-muted">
                  Destination account for AP disbursements. Bank changes on existing suppliers require Approval Inbox review.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="supplier-bank-code" className="block text-xs font-medium text-ink">
                  Bank Code
                </label>
                <input
                  id="supplier-bank-code"
                  name="bank_code"
                  maxLength={30}
                  placeholder="e.g., BCA / MANDIRI"
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs uppercase text-ink"
                />
              </div>

              <div>
                <label htmlFor="supplier-bank-account" className="block text-xs font-medium text-ink">
                  Bank Account Number
                </label>
                <input
                  id="supplier-bank-account"
                  name="bank_account_number"
                  maxLength={60}
                  placeholder="Account number"
                  value={bankAccount}
                  onChange={(e) => setBankAccount(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
                />
              </div>

              <div>
                <label htmlFor="supplier-bank-holder" className="block text-xs font-medium text-ink">
                  Account Holder Name
                </label>
                <input
                  id="supplier-bank-holder"
                  name="bank_account_holder"
                  maxLength={150}
                  placeholder="Account holder name"
                  value={bankHolder}
                  onChange={(e) => setBankHolder(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                />
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:col-span-4 lg:sticky lg:top-6">
          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2 border-b border-line pb-3">
              <FileCheck2 className="size-4 text-accent" aria-hidden />
              <h2 className="text-sm font-semibold text-ink">Supplier Summary</h2>
            </div>

            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <dt className="text-muted">Code</dt>
                <dd className="text-right font-mono font-semibold text-ink">
                  {code.trim() ? code.trim().toUpperCase() : "—"}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-muted">Name</dt>
                <dd className="text-right font-medium text-ink">
                  {name.trim() || "Not entered"}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-muted">Payment Terms</dt>
                <dd className="text-right font-mono text-ink">
                  NET {Number(terms) || 0} days
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-muted">NPWP</dt>
                <dd className="text-right font-mono text-ink">{npwp.trim() || "—"}</dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-muted">Bank Account</dt>
                <dd className="text-right font-mono text-ink">
                  {bankAccount.trim()
                    ? `${bankCode.trim() ? `${bankCode.trim().toUpperCase()} ` : ""}${bankAccount.trim()}`
                    : "Not set"}
                </dd>
              </div>
            </dl>

            <div className="mt-5 space-y-2.5">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
              >
                <UserPlus className="size-3.5" aria-hidden />
                <span>{submitting ? "Saving Supplier..." : "Create Supplier"}</span>
              </button>

              <Link
                href="/purchasing/suppliers"
                className="inline-flex w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-medium text-muted transition hover:bg-surface-2 hover:text-ink"
              >
                Cancel
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-bg/60 p-4 text-[11px] text-muted">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
              <p>
                <strong className="text-ink">SoD Anti-Fraud Bank Governance:</strong> Initial bank details activate immediately upon registration. Any later edits to bank accounts automatically route through the Approval Inbox first.
              </p>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}

export default function CreateSupplierPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-suppliers" }}
      requirePermissions={["purchasing.create_po"]}
    >
      <CreateSupplierContent />
    </ErpRouteGuard>
  );
}
