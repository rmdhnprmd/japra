"use client";

import type {
  GoodsReceivedNoteDto,
  LandedCostAllocationMethod,
  LandedCostVoucherDto,
} from "@japra/api-contract";
import { CheckCircle2, Plus, Trash2, XCircle } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  cancelLandedCostVoucher,
  createLandedCostVoucher,
  fetchGrns,
  fetchLandedCostDetail,
  fetchLandedCosts,
  postLandedCostVoucher,
} from "@/lib/workspace/workspaceClient";

const METHODS: Array<{ value: LandedCostAllocationMethod; label: string }> = [
  { value: "BY_VALUE", label: "By Line Value (Proporsional Nilai)" },
  { value: "BY_QTY", label: "By Quantity (Proporsional Qty)" },
  { value: "BY_WEIGHT", label: "By Weight kg (Proporsional Berat)" },
  { value: "EQUAL", label: "Equal Split (Bagi Rata per Line)" },
];

function LandedCostsContent() {
  const { branchParam, feedback, submitting, runMutation } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [vouchers, setVouchers] = useState<LandedCostVoucherDto[]>([]);
  const [grns, setGrns] = useState<GoodsReceivedNoteDto[]>([]);
  const [selectedVoucher, setSelectedVoucher] = useState<LandedCostVoucherDto | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [showCreate, setShowCreate] = useState(false);
  const [method, setMethod] = useState<LandedCostAllocationMethod>("BY_VALUE");
  const [voucherDate, setVoucherDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currencyCode, setCurrencyCode] = useState("IDR");
  const [exchangeRate, setExchangeRate] = useState("1");
  const [selectedGrnIds, setSelectedGrnIds] = useState<string[]>([]);
  const [components, setComponents] = useState<
    Array<{ type: string; description: string; amount: string }>
  >([{ type: "FREIGHT", description: "Ongkos Kirim / Freight", amount: "" }]);
  const [notes, setNotes] = useState("");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [lcRes, grnRes] = await Promise.all([
        fetchLandedCosts({
          branch_id: branchParam,
          status: statusFilter,
        }),
        fetchGrns({
          branch_id: branchParam,
          status: "POSTED",
          per_page: 50,
        }),
      ]);
      if (!isCurrent()) return;
      if (lcRes.ok && lcRes.data) {
        setVouchers(lcRes.data.data ?? []);
      } else {
        handleApiError(lcRes.data, "Failed to load landed cost vouchers.");
      }
      if (grnRes.ok && grnRes.data) {
        setGrns(grnRes.data.data ?? []);
      }
    },
    [branchParam, statusFilter, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  function toggleGrn(grnId: string) {
    setSelectedGrnIds((prev) =>
      prev.includes(grnId) ? prev.filter((id) => id !== grnId) : [...prev, grnId],
    );
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();
    if (selectedGrnIds.length === 0) {
      feedback.setErrorMessage("Select at least one POSTED GRN to allocate landed costs.");
      return;
    }
    const validComponents = components
      .filter((c) => Number(c.amount) > 0)
      .map((c) => ({
        type: c.type || "OTHER",
        description: c.description.trim() || undefined,
        amount: Number(c.amount),
      }));
    if (validComponents.length === 0) {
      feedback.setErrorMessage("Add at least one cost component with amount > 0.");
      return;
    }

    await runMutation(
      () =>
        createLandedCostVoucher({
          branch_id: branchParam || undefined,
          voucher_date: voucherDate,
          allocation_method: method,
          currency_code: currencyCode,
          exchange_rate: currencyCode === "IDR" ? 1 : Number(exchangeRate) || 1,
          grn_ids: selectedGrnIds,
          cost_components: validComponents,
          notes: notes.trim() || undefined,
        }),
      {
        errorFallback: "Failed to create Landed Cost Voucher.",
        onSuccess: async (res) => {
          const created = res.data?.data;
          feedback.setNotice(
            `Landed Cost Voucher ${created?.voucher_number ?? ""} saved as DRAFT.`,
          );
          setShowCreate(false);
          setSelectedGrnIds([]);
          setComponents([{ type: "FREIGHT", description: "Ongkos Kirim / Freight", amount: "" }]);
          setNotes("");
          await reload();
        },
      },
    );
  }

  async function handlePost(voucherId: string) {
    feedback.clearFeedback();
    await runMutation(() => postLandedCostVoucher(voucherId), {
      errorFallback: "Failed to post Landed Cost allocation.",
      onSuccess: async (res) => {
        if (res.data?.data) {
          setSelectedVoucher(res.data.data);
          feedback.setNotice(
            `Landed Cost ${res.data.data.voucher_number} posted to inventory layers & GL.`,
          );
        }
        await reload();
      },
    });
  }

  async function handleCancel(voucherId: string) {
    feedback.clearFeedback();
    await runMutation(() => cancelLandedCostVoucher(voucherId), {
      errorFallback: "Failed to cancel Landed Cost Voucher.",
      onSuccess: async () => {
        feedback.setNotice("Landed Cost Voucher cancelled.");
        await reload();
      },
    });
  }

  async function handleInspect(voucherId: string) {
    const res = await fetchLandedCostDetail(voucherId);
    if (res.ok && res.data?.data) {
      setSelectedVoucher(res.data.data);
    } else {
      handleApiError(res.data, "Failed to load voucher details.");
    }
  }

  return (
    <ErpListWorkspaceShell
      title="Landed Cost Allocation"
      description="Capitalize freight, customs, insurance, and handling charges across 1 or more GRNs (AVCO / FIFO layers / Standard Variance + Sold COGS)."
      subNav={<PurchasingSubNav />}
      sheetActions={
        <div className="flex flex-wrap items-center gap-2">
          <ErpSelect
            aria-label="Filter voucher status"
            value={statusFilter}
            noMargin
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 w-36"
          >
            <option value="ALL">All Status</option>
            <option value="DRAFT">Draft</option>
            <option value="POSTED">Posted</option>
            <option value="CANCELLED">Cancelled</option>
          </ErpSelect>
          <ErpRefreshButton
            refreshing={loading}
            disabled={loading}
            onClick={() => void reload()}
            ariaLabel="Refresh landed cost vouchers"
            rounded="xl"
            className="size-9 px-0"
          />
          <ErpButton
            type="button"
            variant="primary"
            size="sm"
            rounded="xl"
            onClick={() => setShowCreate((prev) => !prev)}
          >
            <Plus className="size-3.5" aria-hidden />
            <span>{showCreate ? "Close Form" : "New Landed Cost"}</span>
          </ErpButton>
        </div>
      }
      feedback={feedback}
      loading={loading}
      loadingMessage="Loading Landed Cost Vouchers..."
    >
      <div className="space-y-5">
        {showCreate ? (
          <form
            onSubmit={handleCreateSubmit}
            className="space-y-4 rounded-2xl border border-line bg-surface-elevated/50 p-4 sm:p-5"
          >
            <div className="flex items-center justify-between border-b border-line/60 pb-3">
              <h2 className="text-sm font-semibold text-ink">
                Create Landed Cost Voucher Draft
              </h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-4">
              <ErpFormField htmlFor="lc-method" label="Allocation Method" required>
                <ErpSelect
                  id="lc-method"
                  noMargin
                  disabled={submitting}
                  value={method}
                  onChange={(e) => setMethod(e.target.value as LandedCostAllocationMethod)}
                >
                  {METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </ErpSelect>
              </ErpFormField>
              <ErpFormField htmlFor="lc-date" label="Voucher Date" required>
                <ErpInput
                  id="lc-date"
                  type="date"
                  noMargin
                  disabled={submitting}
                  value={voucherDate}
                  onChange={(e) => setVoucherDate(e.target.value)}
                />
              </ErpFormField>
              <ErpFormField htmlFor="lc-curr" label="Currency">
                <ErpSelect
                  id="lc-curr"
                  noMargin
                  disabled={submitting}
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                >
                  <option value="IDR">IDR</option>
                  <option value="USD">USD</option>
                  <option value="SGD">SGD</option>
                  <option value="EUR">EUR</option>
                </ErpSelect>
              </ErpFormField>
              <ErpFormField htmlFor="lc-rate" label="Exchange Rate">
                <ErpInput
                  id="lc-rate"
                  type="number"
                  min="0.0001"
                  step="any"
                  noMargin
                  mono
                  disabled={submitting || currencyCode === "IDR"}
                  value={currencyCode === "IDR" ? "1" : exchangeRate}
                  onChange={(e) => setExchangeRate(e.target.value)}
                />
              </ErpFormField>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-ink">Select Posted GRNs ({selectedGrnIds.length} selected)</p>
              <div className="grid max-h-44 gap-2 overflow-y-auto rounded-xl border border-line bg-bg/40 p-3 sm:grid-cols-2">
                {grns.length === 0 ? (
                  <p className="text-xs text-muted">No POSTED GRNs available in selected branch.</p>
                ) : (
                  grns.map((grn) => (
                    <label
                      key={grn.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-line/60 bg-surface px-3 py-2 text-xs hover:border-line-strong"
                    >
                      <input
                        type="checkbox"
                        checked={selectedGrnIds.includes(grn.id)}
                        onChange={() => toggleGrn(grn.id)}
                        className="size-4 rounded border-line"
                      />
                      <span className="font-mono font-semibold text-ink">{grn.grn_number}</span>
                      <span className="truncate text-muted">{grn.supplier_name ?? ""}</span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-ink">Cost Components</p>
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setComponents((prev) => [
                      ...prev,
                      { type: "CUSTOMS", description: "", amount: "" },
                    ])
                  }
                >
                  <Plus className="size-3.5" aria-hidden /> Add Cost Row
                </ErpButton>
              </div>
              {components.map((comp, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-12">
                  <ErpSelect
                    noMargin
                    value={comp.type}
                    onChange={(e) =>
                      setComponents((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, type: e.target.value } : row)),
                      )
                    }
                    className="sm:col-span-3"
                  >
                    <option value="FREIGHT">Freight / Ongkir</option>
                    <option value="CUSTOMS">Bea Masuk / Customs</option>
                    <option value="INSURANCE">Insurance</option>
                    <option value="HANDLING">Bongkar Muat / Handling</option>
                    <option value="OTHER">Other Cost</option>
                  </ErpSelect>
                  <ErpInput
                    noMargin
                    placeholder="Description..."
                    value={comp.description}
                    onChange={(e) =>
                      setComponents((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, description: e.target.value } : row,
                        ),
                      )
                    }
                    className="sm:col-span-5"
                  />
                  <ErpInput
                    noMargin
                    mono
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Amount"
                    value={comp.amount}
                    onChange={(e) =>
                      setComponents((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, amount: e.target.value } : row,
                        ),
                      )
                    }
                    className="sm:col-span-3"
                  />
                  <ErpButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={components.length <= 1}
                    onClick={() =>
                      setComponents((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="sm:col-span-1"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </ErpButton>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <ErpButton type="submit" variant="primary" size="sm" disabled={submitting}>
                {submitting ? "Saving..." : "Save Draft Voucher"}
              </ErpButton>
            </div>
          </form>
        ) : null}

        {vouchers.length === 0 ? (
          <ErpStatusBox message="No Landed Cost Vouchers found." />
        ) : (
          <ErpTableShell
            minWidthClassName="min-w-[820px]"
            head={
              <tr>
                <th className="px-4 py-3">Voucher No.</th>
                <th className="px-3 py-3">Method</th>
                <th className="px-3 py-3">Linked GRNs</th>
                <th className="px-3 py-3 text-right">Total Cost (IDR)</th>
                <th className="px-3 py-3">Journal</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            }
          >
            {vouchers.map((v) => (
              <tr key={v.id} className="hover:bg-bg/40">
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void handleInspect(v.id)}
                    className="font-mono text-xs font-semibold text-accent hover:underline"
                  >
                    {v.voucher_number}
                  </button>
                  <div className="text-[11px] text-muted">{v.voucher_date ?? "—"}</div>
                </td>
                <td className="px-3 py-3 font-mono text-xs text-ink">{v.allocation_method}</td>
                <td className="px-3 py-3 font-mono text-xs text-muted">
                  {v.grns.map((g) => g.grn_number).join(", ") || "—"}
                </td>
                <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                  {formatIdr(v.total_cost)}
                </td>
                <td className="px-3 py-3 font-mono text-xs text-muted">
                  {v.journal_number ?? "—"}
                </td>
                <td className="px-3 py-3">
                  <ErpStatusBadge
                    tone={
                      v.status === "POSTED"
                        ? "mint"
                        : v.status === "CANCELLED"
                          ? "neutral"
                          : "warning"
                    }
                  >
                    {v.status}
                  </ErpStatusBadge>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    {v.status === "DRAFT" ? (
                      <>
                        <ErpButton
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={submitting}
                          onClick={() => void handlePost(v.id)}
                        >
                          <CheckCircle2 className="size-3.5" aria-hidden /> Post
                        </ErpButton>
                        <ErpButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={submitting}
                          onClick={() => void handleCancel(v.id)}
                        >
                          <XCircle className="size-3.5" aria-hidden /> Cancel
                        </ErpButton>
                      </>
                    ) : (
                      <ErpButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleInspect(v.id)}
                      >
                        Inspect Allocations
                      </ErpButton>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </ErpTableShell>
        )}

        {selectedVoucher?.allocations && selectedVoucher.allocations.length > 0 ? (
          <section className="space-y-3 rounded-2xl border border-line bg-surface-elevated/45 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">
                Allocation Breakdown — {selectedVoucher.voucher_number}
              </h3>
              <span className="font-mono text-xs text-muted">
                Method: {selectedVoucher.allocation_method}
              </span>
            </div>
            <ErpTableShell
              minWidthClassName="min-w-[780px]"
              head={
                <tr>
                  <th className="px-3 py-2.5">GRN & SKU</th>
                  <th className="px-3 py-2.5 text-right">Base Qty</th>
                  <th className="px-3 py-2.5 text-right">Remaining / Sold</th>
                  <th className="px-3 py-2.5 text-right">Allocated</th>
                  <th className="px-3 py-2.5 text-right">Inventory Cap (1130)</th>
                  <th className="px-3 py-2.5 text-right">COGS Adj (5101)</th>
                  <th className="px-3 py-2.5 text-right">Unit Incr</th>
                </tr>
              }
            >
              {selectedVoucher.allocations.map((a) => (
                <tr key={a.id} className="hover:bg-bg/40">
                  <td className="px-3 py-2.5 text-xs">
                    <div className="font-medium text-ink">{a.product_name ?? a.sku}</div>
                    <div className="font-mono text-[11px] text-muted">{a.grn_number}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">
                    {a.base_qty}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted">
                    {a.remaining_qty} / {a.sold_qty}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums text-ink">
                    {formatIdr(a.allocated_cost)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">
                    {formatIdr(a.inventory_capitalized_amount)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted">
                    {formatIdr(a.cogs_adjustment_amount)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">
                    {formatIdr(a.unit_cost_increment)}
                  </td>
                </tr>
              ))}
            </ErpTableShell>
          </section>
        ) : null}
      </div>
    </ErpListWorkspaceShell>
  );
}

export function LandedCostsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Landed Costs...">
      <LandedCostsContent />
    </ErpSuspenseBoundary>
  );
}
