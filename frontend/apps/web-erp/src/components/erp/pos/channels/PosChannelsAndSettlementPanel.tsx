"use client";

import type {
  PosPaymentCardType,
  PosPaymentChannelDto,
  PosPaymentMethod,
  PosSelectableCoaDto,
  PosSettlementBatchDto,
  PosUnsettledChannelSummaryDto,
} from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface PosChannelsAndSettlementPanelProps {
  channels: PosPaymentChannelDto[];
  coas: PosSelectableCoaDto[];
  settlementBatches: PosSettlementBatchDto[];
  unsettledSummary: PosUnsettledChannelSummaryDto[];
  canManageChannels: boolean;
  canPostSettlement: boolean;
  currentUserId: string | null;
  submitting: boolean;
  onCreateChannel: (payload: {
    code: string;
    name: string;
    payment_method: Exclude<PosPaymentMethod, "SPLIT">;
    card_type?: PosPaymentCardType | null;
    clearing_coa_id: string;
    settlement_coa_id?: string | null;
    mdr_expense_coa_id?: string | null;
    mdr_rate_pct?: number;
    requires_edc_details?: boolean;
    bank_name?: string | null;
    terminal_tid?: string | null;
  }) => Promise<boolean>;
  onToggleChannelActive: (channelId: string, nextActive: boolean) => Promise<boolean>;
  onCreateSettlementBatch: (payload: {
    pos_payment_channel_id: string;
    period_from: string;
    period_to: string;
    settlement_date?: string;
    settlement_coa_id?: string | null;
    settled_bank_amount: number;
    actual_mdr_amount?: number;
    bank_reference?: string | null;
    notes?: string | null;
  }) => Promise<boolean>;
  onPostSettlementBatch: (batchId: string) => Promise<boolean>;
}

export function PosChannelsAndSettlementPanel({
  channels,
  coas,
  settlementBatches,
  unsettledSummary,
  canManageChannels,
  canPostSettlement,
  currentUserId,
  submitting,
  onCreateChannel,
  onToggleChannelActive,
  onCreateSettlementBatch,
  onPostSettlementBatch,
}: PosChannelsAndSettlementPanelProps) {
  const assetCoas = coas.filter((c) => c.account_type === "ASSET");
  const expenseCoas = coas.filter((c) => c.account_type === "EXPENSE");

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [method, setMethod] = useState<Exclude<PosPaymentMethod, "SPLIT">>("DEBIT_CARD");
  const [cardType, setCardType] = useState<PosPaymentCardType>("DEBIT");
  const [clearingCoaId, setClearingCoaId] = useState("");
  const [settlementCoaId, setSettlementCoaId] = useState("");
  const [mdrCoaId, setMdrCoaId] = useState("");
  const [mdrRate, setMdrRate] = useState("0.15");
  const [bankName, setBankName] = useState("");
  const [terminalTid, setTerminalTid] = useState("");
  const [requiresEdc, setRequiresEdc] = useState(true);

  const today = new Date().toISOString().slice(0, 10);
  const [stlChannelId, setStlChannelId] = useState("");
  const [periodFrom, setPeriodFrom] = useState(today);
  const [periodTo, setPeriodTo] = useState(today);
  const [settlementDate, setSettlementDate] = useState(today);
  const [stlCoaId, setStlCoaId] = useState("");
  const [settledAmount, setSettledAmount] = useState("");
  const [actualMdr, setActualMdr] = useState("");
  const [bankRef, setBankRef] = useState("");
  const [stlNotes, setStlNotes] = useState("");

  async function handleChannelSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onCreateChannel({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      payment_method: method,
      card_type: cardType,
      clearing_coa_id: clearingCoaId || assetCoas[0]?.id || "",
      settlement_coa_id: settlementCoaId || null,
      mdr_expense_coa_id: mdrCoaId || null,
      mdr_rate_pct: Number(mdrRate) || 0,
      requires_edc_details: requiresEdc,
      bank_name: bankName.trim() || null,
      terminal_tid: terminalTid.trim() || null,
    });
    if (ok) {
      setCode("");
      setName("");
      setBankName("");
      setTerminalTid("");
    }
  }

  async function handleSettlementSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onCreateSettlementBatch({
      pos_payment_channel_id: stlChannelId,
      period_from: periodFrom,
      period_to: periodTo,
      settlement_date: settlementDate,
      settlement_coa_id: stlCoaId || null,
      settled_bank_amount: Number(settledAmount) || 0,
      actual_mdr_amount: actualMdr !== "" ? Number(actualMdr) : undefined,
      bank_reference: bankRef.trim() || null,
      notes: stlNotes.trim() || null,
    });
    if (ok) {
      setSettledAmount("");
      setActualMdr("");
      setBankRef("");
      setStlNotes("");
    }
  }

  function prefillSettlementFromSummary(row: PosUnsettledChannelSummaryDto) {
    if (!row.pos_payment_channel_id) return;
    setStlChannelId(row.pos_payment_channel_id);
    setPeriodFrom(row.earliest_date);
    setPeriodTo(row.latest_date);
    const estNet = Math.max(0, Math.round((row.gross_amount - row.expected_mdr_amount) * 100) / 100);
    setSettledAmount(String(estNet));
    setActualMdr(String(row.expected_mdr_amount));
    const matched = channels.find((c) => c.id === row.pos_payment_channel_id);
    if (matched?.settlement_coa_id) setStlCoaId(matched.settlement_coa_id);
  }

  const nonCashChannels = channels.filter((c) => c.payment_method !== "CASH");

  return (
    <div className="space-y-8">
      {/* 1. Payment Channels Configuration */}
      <section aria-labelledby="pos-channels-heading" className="space-y-4">
        <ErpSectionHeader
          id="pos-channels-heading"
          title="POS Payment Channels & EDC/Clearing Mapping"
          meta={`${channels.length} channels configured`}
        />

        {canManageChannels ? (
          <form
            onSubmit={(e) => void handleChannelSubmit(e)}
            className="grid gap-3 rounded-xl border border-line bg-surface-2/50 p-4 md:grid-cols-4"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="pos-ch-code">Channel Code</label>
              <ErpInput
                id="pos-ch-code"
                required
                placeholder="EDC_BCA_DEBIT"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="pos-ch-name">Channel Name</label>
              <ErpInput
                id="pos-ch-name"
                required
                placeholder="EDC BCA Debit"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="pos-ch-method">Payment Method</label>
              <ErpSelect
                id="pos-ch-method"
                value={method}
                onChange={(e) => {
                  const next = e.target.value as Exclude<PosPaymentMethod, "SPLIT">;
                  setMethod(next);
                  setRequiresEdc(next === "DEBIT_CARD" || next === "CREDIT_CARD");
                  setCardType(
                    next === "DEBIT_CARD"
                      ? "DEBIT"
                      : next === "CREDIT_CARD"
                        ? "CREDIT"
                        : next === "QRIS"
                          ? "QRIS"
                          : next === "TRANSFER"
                            ? "TRANSFER"
                            : next === "EWALLET"
                              ? "EWALLET"
                              : "CASH",
                  );
                }}
              >
                <option value="CASH">Cash (Kasir)</option>
                <option value="QRIS">QRIS</option>
                <option value="DEBIT_CARD">EDC Debit Card</option>
                <option value="CREDIT_CARD">EDC Credit Card</option>
                <option value="TRANSFER">Bank Transfer</option>
                <option value="EWALLET">E-Wallet</option>
              </ErpSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="pos-ch-clearing">Clearing / Asset COA</label>
              <ErpSelect
                id="pos-ch-clearing"
                required
                value={clearingCoaId || assetCoas[0]?.id || ""}
                onChange={(e) => setClearingCoaId(e.target.value)}
              >
                {assetCoas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </ErpSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="pos-ch-settlement">Settlement Bank COA</label>
              <ErpSelect
                id="pos-ch-settlement"
                value={settlementCoaId}
                onChange={(e) => setSettlementCoaId(e.target.value)}
              >
                <option value="">Default Bank (1102)</option>
                {assetCoas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </ErpSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="pos-ch-mdr-coa">MDR Expense COA</label>
              <ErpSelect
                id="pos-ch-mdr-coa"
                value={mdrCoaId}
                onChange={(e) => setMdrCoaId(e.target.value)}
              >
                <option value="">Default Bank Admin / MDR (6101)</option>
                {expenseCoas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </ErpSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="pos-ch-mdr">MDR Rate (%)</label>
              <ErpInput
                id="pos-ch-mdr"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={mdrRate}
                onChange={(e) => setMdrRate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="pos-ch-bank">Bank / Acquirer & TID</label>
              <div className="flex gap-2">
                <ErpInput
                  id="pos-ch-bank"
                  placeholder="BCA"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                />
                <ErpInput
                  placeholder="TID"
                  value={terminalTid}
                  onChange={(e) => setTerminalTid(e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center justify-between md:col-span-4">
              <label className="inline-flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={requiresEdc}
                  onChange={(e) => setRequiresEdc(e.target.checked)}
                />
                Require EDC Approval Code / RRN / Last 4 digits at cashier checkout
              </label>
              <ErpButton type="submit" disabled={submitting}>
                Add Payment Channel
              </ErpButton>
            </div>
          </form>
        ) : null}

        <ErpTableShell
          isEmpty={channels.length === 0}
          emptyMessage="No custom POS payment channels configured yet."
          head={
            <tr>
              <th className="px-4 py-2.5">Code & Name</th>
              <th className="px-4 py-2.5">Method / Type</th>
              <th className="px-4 py-2.5">Clearing COA</th>
              <th className="px-4 py-2.5 text-right">MDR %</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          }
        >
          {channels.map((ch) => (
            <tr key={ch.id}>
              <td className="px-4 py-2.5">
                <div className="font-mono text-xs font-semibold text-ink">{ch.code}</div>
                <div className="text-xs text-muted">
                  {ch.name}
                  {ch.bank_name ? ` · ${ch.bank_name}` : ""}
                  {ch.terminal_tid ? ` (${ch.terminal_tid})` : ""}
                </div>
              </td>
              <td className="px-4 py-2.5 text-xs text-ink">
                {formatEnumLabel(ch.payment_method)}
                {ch.card_type ? ` (${ch.card_type})` : ""}
                {ch.requires_edc_details ? (
                  <ErpStatusBadge tone="peach" mono={false} className="ml-1.5 px-1.5">
                    EDC Auth
                  </ErpStatusBadge>
                ) : null}
              </td>
              <td className="px-4 py-2.5 font-mono text-xs text-muted">
                {ch.clearing_coa_code} · {ch.clearing_coa_name}
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                {ch.mdr_rate_pct.toFixed(2)}%
              </td>
              <td className="px-4 py-2.5">
                <ErpStatusBadge tone={ch.is_active ? "mint" : "neutral"}>
                  {ch.is_active ? "ACTIVE" : "INACTIVE"}
                </ErpStatusBadge>
              </td>
              <td className="px-4 py-2.5 text-right">
                {canManageChannels ? (
                  <ErpButton
                    size="sm"
                    variant="secondary"
                    disabled={submitting}
                    onClick={() => void onToggleChannelActive(ch.id, !ch.is_active)}
                  >
                    {ch.is_active ? "Disable" : "Enable"}
                  </ErpButton>
                ) : null}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      </section>

      {/* 2. Unsettled Non-Cash Z-Report Summary */}
      <section aria-labelledby="pos-unsettled-heading" className="space-y-3">
        <ErpSectionHeader
          id="pos-unsettled-heading"
          title="Unsettled Non-Cash Z-Report Summary (Across Shifts)"
          meta={`${unsettledSummary.length} channel groups pending settlement`}
        />
        <ErpTableShell
          isEmpty={unsettledSummary.length === 0}
          emptyMessage="All non-cash POS payments have been reconciled."
          head={
            <tr>
              <th className="px-4 py-2.5">Branch & Channel</th>
              <th className="px-4 py-2.5">Period</th>
              <th className="px-4 py-2.5 text-right">Tx Count</th>
              <th className="px-4 py-2.5 text-right">Gross Z-Report</th>
              <th className="px-4 py-2.5 text-right">Est. MDR</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          }
        >
          {unsettledSummary.map((row, idx) => (
            <tr key={`${row.branch_id}-${row.pos_payment_channel_id ?? idx}`}>
              <td className="px-4 py-2.5">
                <div className="font-semibold text-ink">{row.channel_name}</div>
                <div className="text-xs text-muted">
                  {row.branch_name ?? "Branch"} · {formatEnumLabel(row.payment_method)}
                </div>
              </td>
              <td className="px-4 py-2.5 font-mono text-xs text-muted">
                {row.earliest_date} → {row.latest_date}
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.payment_count}</td>
              <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                {formatIdr(row.gross_amount)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-muted tabular-nums">
                {formatIdr(row.expected_mdr_amount)}
              </td>
              <td className="px-4 py-2.5 text-right">
                {row.pos_payment_channel_id && canManageChannels ? (
                  <ErpButton
                    size="sm"
                    variant="secondary"
                    onClick={() => prefillSettlementFromSummary(row)}
                  >
                    Prepare Settlement
                  </ErpButton>
                ) : null}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      </section>

      {/* 3. Settlement Reconciliation Batches */}
      <section aria-labelledby="pos-settlements-heading" className="space-y-4">
        <ErpSectionHeader
          id="pos-settlements-heading"
          title="EDC / QRIS Settlement Reconciliation Batches"
          meta={`${settlementBatches.length} batches`}
        />

        {canManageChannels && nonCashChannels.length > 0 ? (
          <form
            onSubmit={(e) => void handleSettlementSubmit(e)}
            className="grid gap-3 rounded-xl border border-line bg-surface-2/50 p-4 md:grid-cols-4"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="stl-channel">Channel</label>
              <ErpSelect
                id="stl-channel"
                required
                value={stlChannelId}
                onChange={(e) => setStlChannelId(e.target.value)}
              >
                <option value="">Select channel...</option>
                {nonCashChannels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </ErpSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="stl-from">Period From</label>
              <ErpInput
                id="stl-from"
                type="date"
                required
                value={periodFrom}
                onChange={(e) => setPeriodFrom(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="stl-to">Period To</label>
              <ErpInput
                id="stl-to"
                type="date"
                required
                value={periodTo}
                onChange={(e) => setPeriodTo(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="stl-date">Settlement Date</label>
              <ErpInput
                id="stl-date"
                type="date"
                required
                value={settlementDate}
                onChange={(e) => setSettlementDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="stl-coa">Target Bank COA</label>
              <ErpSelect
                id="stl-coa"
                value={stlCoaId}
                onChange={(e) => setStlCoaId(e.target.value)}
              >
                <option value="">Channel Default / Bank (1102)</option>
                {assetCoas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </ErpSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="stl-settled">Net Settled to Bank (IDR)</label>
              <ErpInput
                id="stl-settled"
                type="number"
                step="0.01"
                min="0"
                required
                value={settledAmount}
                onChange={(e) => setSettledAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="stl-mdr">Actual MDR Fee (IDR)</label>
              <ErpInput
                id="stl-mdr"
                type="number"
                step="0.01"
                min="0"
                placeholder="Auto = Gross - Settled"
                value={actualMdr}
                onChange={(e) => setActualMdr(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink" htmlFor="stl-ref">Bank / Acquirer Batch Ref</label>
              <ErpInput
                id="stl-ref"
                placeholder="BATCH-BCA-001"
                value={bankRef}
                onChange={(e) => setBankRef(e.target.value)}
              />
            </div>
            <div className="flex items-end justify-between gap-3 md:col-span-4">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-medium text-ink" htmlFor="stl-notes">Notes</label>
                <ErpInput
                  id="stl-notes"
                  placeholder="Optional reconciliation notes"
                  value={stlNotes}
                  onChange={(e) => setStlNotes(e.target.value)}
                />
              </div>
              <ErpButton type="submit" disabled={submitting || !stlChannelId}>
                Create Draft Settlement
              </ErpButton>
            </div>
          </form>
        ) : null}

        <ErpTableShell
          isEmpty={settlementBatches.length === 0}
          emptyMessage="No settlement reconciliation batches created yet."
          head={
            <tr>
              <th className="px-4 py-2.5">Batch #</th>
              <th className="px-4 py-2.5">Channel & Period</th>
              <th className="px-4 py-2.5 text-right">Z-Report Gross</th>
              <th className="px-4 py-2.5 text-right">Bank Settled</th>
              <th className="px-4 py-2.5 text-right">MDR Fee</th>
              <th className="px-4 py-2.5">Status & Journal</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          }
        >
          {settlementBatches.map((b) => {
            const isSelfMaker = currentUserId !== null && b.created_by === currentUserId;
            return (
              <tr key={b.id}>
                <td className="px-4 py-2.5 font-mono text-xs font-semibold text-ink">
                  {b.settlement_number}
                  <div className="text-[11px] text-muted">{b.settlement_date}</div>
                </td>
                <td className="px-4 py-2.5 text-xs">
                  <div className="font-medium text-ink">{b.channel_name}</div>
                  <div className="font-mono text-[11px] text-muted">
                    {b.period_from} → {b.period_to} ({b.order_payment_count} tx)
                  </div>
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                  {formatIdr(b.gross_zreport_amount)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                  {formatIdr(b.settled_bank_amount)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-muted tabular-nums">
                  {formatIdr(b.actual_mdr_amount)}
                </td>
                <td className="px-4 py-2.5">
                  <ErpStatusBadge tone={b.status === "POSTED" ? "mint" : "warning"}>
                    {b.status}
                  </ErpStatusBadge>
                  {b.journal_number ? (
                    <div className="mt-0.5 font-mono text-[11px] text-muted">{b.journal_number}</div>
                  ) : null}
                </td>
                <td className="px-4 py-2.5 text-right">
                  {b.status === "DRAFT" && canPostSettlement ? (
                    <ErpButton
                      size="sm"
                      disabled={submitting || isSelfMaker}
                      title={
                        isSelfMaker
                          ? "SoD: Another checker must post this settlement batch"
                          : "Post settlement & MDR journal to GL"
                      }
                      onClick={() => void onPostSettlementBatch(b.id)}
                    >
                      {isSelfMaker ? "Awaiting Checker" : "Post to GL"}
                    </ErpButton>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </ErpTableShell>
      </section>
    </div>
  );
}
