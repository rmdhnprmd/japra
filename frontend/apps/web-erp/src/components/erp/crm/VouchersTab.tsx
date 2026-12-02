"use client";

import { useState } from "react";
import type {
  CrmLoyaltyTierRecord,
  CrmVoucherDiscountType,
  CrmVoucherRecord,
} from "@japra/api-contract";
import { createVoucher, validateVoucherCode } from "@/lib/workspace/client/crmClient";

interface Props {
  vouchers: CrmVoucherRecord[];
  tiers: CrmLoyaltyTierRecord[];
  onRefresh: (notice: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function VouchersTab({ vouchers, tiers, onRefresh, onError }: Props) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [discountType, setDiscountType] = useState<CrmVoucherDiscountType>("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState("10");
  const [minOrder, setMinOrder] = useState("0");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [minTierId, setMinTierId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [testCode, setTestCode] = useState("");
  const [testAmount, setTestAmount] = useState("250000");
  const [testResult, setTestResult] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createVoucher({
        code,
        name,
        discount_type: discountType,
        discount_value: Number(discountValue),
        min_order_amount: Number(minOrder) || 0,
        max_discount_amount: maxDiscount ? Number(maxDiscount) : null,
        min_tier_id: minTierId || null,
      });
      setCode("");
      setName("");
      await onRefresh(`Voucher ${code.toUpperCase()} created.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to create voucher.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestResult(null);
    try {
      const res = await validateVoucherCode({ code: testCode, order_amount: Number(testAmount) || 0 });
      setTestResult(
        `Valid! Discount Rp ${res.validation.discount_amount.toLocaleString("id-ID")} → Net Rp ${res.validation.net_amount.toLocaleString("id-ID")}`,
      );
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : "Voucher invalid.");
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Create Voucher / Promo Rule</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input required placeholder="Code (e.g. VIP15)" value={code} onChange={(e) => setCode(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Promo Name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <select value={discountType} onChange={(e) => setDiscountType(e.target.value as CrmVoucherDiscountType)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="PERCENTAGE">Percentage (%)</option>
            <option value="FIXED_AMOUNT">Fixed Amount (IDR)</option>
          </select>
          <input required type="number" min={1} placeholder="Discount Value" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input type="number" min={0} placeholder="Min Order (IDR)" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input type="number" min={0} placeholder="Max Discount Cap" value={maxDiscount} onChange={(e) => setMaxDiscount(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <select value={minTierId} onChange={(e) => setMinTierId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Any Tier</option>
            {tiers.map((t) => (
              <option key={t.id} value={t.id}>Min: {t.name}</option>
            ))}
          </select>
          <button type="submit" disabled={submitting} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
            {submitting ? "Saving..." : "Create Voucher"}
          </button>
        </div>
      </form>

      <form onSubmit={handleTest} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <span className="text-xs font-semibold uppercase text-slate-600">Simulate Checkout</span>
        <input required placeholder="Voucher code" value={testCode} onChange={(e) => setTestCode(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
        <input required type="number" min={0} placeholder="Order IDR" value={testAmount} onChange={(e) => setTestAmount(e.target.value)} className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
        <button type="submit" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100">
          Validate
        </button>
        {testResult && <span className="text-xs font-medium text-indigo-700">{testResult}</span>}
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Discount</th>
              <th className="px-4 py-3 text-right">Min Order</th>
              <th className="px-4 py-3">Min Tier</th>
              <th className="px-4 py-3 text-right">Used</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {vouchers.map((v) => (
              <tr key={v.id}>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">{v.code}</td>
                <td className="px-4 py-3 font-medium text-slate-900">{v.name}</td>
                <td className="px-4 py-3">
                  {v.discount_type === "PERCENTAGE"
                    ? `${v.discount_value}%${v.max_discount_amount ? ` (max Rp ${v.max_discount_amount.toLocaleString("id-ID")})` : ""}`
                    : `Rp ${v.discount_value.toLocaleString("id-ID")}`}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">Rp {v.min_order_amount.toLocaleString("id-ID")}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{v.min_tier_name ?? "All"}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {v.used_count}
                  {v.usage_limit_total ? ` / ${v.usage_limit_total}` : ""}
                </td>
              </tr>
            ))}
            {vouchers.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  No vouchers configured yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
