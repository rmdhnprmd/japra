"use client";

import type { OfflineOrderRecord, OfflineShiftRecord } from "@/lib/pos/indexedDb";
import {
  computeExpectedShiftClosingCash,
  computeShiftChannelBreakdown,
} from "@/lib/pos/posCheckoutActions";
import { formatIdr } from "@japra/shared";

interface ShiftSummaryPrintViewProps {
  storeName: string;
  branchName: string;
  logoDataUrl?: string | null;
  branchAddress?: string | null;
  branchPhone?: string | null;
  shift: OfflineShiftRecord;
  shiftOrders: readonly OfflineOrderRecord[];
  pendingQueueCount: number;
}

export function ShiftSummaryPrintView({
  storeName,
  branchName,
  logoDataUrl,
  branchAddress,
  branchPhone,
  shift,
  shiftOrders,
  pendingQueueCount,
}: ShiftSummaryPrintViewProps) {
  const validOrders = shiftOrders.filter((o) => !o.is_voided);
  const voidedOrders = shiftOrders.filter((o) => o.is_voided);
  const channelBreakdown = computeShiftChannelBreakdown(shiftOrders);
  const cashSales = channelBreakdown
    .filter((c) => c.paymentMethod === "CASH")
    .reduce((sum, c) => sum + c.grossAmount, 0);
  const nonCashChannels = channelBreakdown.filter((c) => c.paymentMethod !== "CASH");
  const nonCashSales = nonCashChannels.reduce((sum, c) => sum + c.grossAmount, 0);
  const voidedTotal = voidedOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const cashInTotal = shift.cash_movements
    .filter((m) => m.event_type === "CASH_IN")
    .reduce((sum, m) => sum + m.amount, 0);
  const cashOutTotal = shift.cash_movements
    .filter((m) => m.event_type === "CASH_OUT")
    .reduce((sum, m) => sum + m.amount, 0);
  const expectedCash = computeExpectedShiftClosingCash(shift, shiftOrders);

  const trimmedAddress = branchAddress?.trim();
  const trimmedPhone = branchPhone?.trim();

  return (
    <div className="print-only-sheet hidden">
      {logoDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoDataUrl}
          alt={storeName}
          style={{
            maxHeight: "42px",
            maxWidth: "140px",
            margin: "0 auto 4px",
            objectFit: "contain",
            filter: "grayscale(100%) contrast(120%)",
          }}
        />
      ) : null}
      <div style={{ textAlign: "center", fontWeight: 700, fontSize: "13px" }}>{storeName}</div>
      <div style={{ textAlign: "center", marginBottom: trimmedAddress || trimmedPhone ? "2px" : "4px" }}>
        {branchName}
      </div>
      {trimmedAddress ? (
        <div style={{ textAlign: "center", fontSize: "10px", marginBottom: trimmedPhone ? "2px" : "4px" }}>
          {trimmedAddress}
        </div>
      ) : null}
      {trimmedPhone ? (
        <div style={{ textAlign: "center", fontSize: "10px", marginBottom: "4px" }}>
          Tel: {trimmedPhone}
        </div>
      ) : null}
      <div style={{ textAlign: "center", fontWeight: 700, marginBottom: "6px" }}>RINGKASAN SHIFT (X-REPORT)</div>
      <div>--------------------------------</div>
      <div>Shift : {shift.shift_number}</div>
      <div>Kasir : {shift.cashier_name ?? "Kasir"}</div>
      <div>Buka  : {shift.opened_at ? new Date(shift.opened_at).toLocaleString("id-ID") : "-"}</div>
      <div>Cetak : {new Date().toLocaleString("id-ID")}</div>
      <div>--------------------------------</div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Modal Awal</span>
        <span>{formatIdr(shift.opening_cash_float)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Penjualan Tunai</span>
        <span>{formatIdr(cashSales)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Non-Tunai (Total)</span>
        <span>{formatIdr(nonCashSales)}</span>
      </div>
      {nonCashChannels.map((ch) => (
        <div
          key={ch.key}
          style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", paddingLeft: "8px" }}
        >
          <span>
            {ch.channelName} ({ch.txCount}x)
          </span>
          <span>{formatIdr(ch.grossAmount)}</span>
        </div>
      ))}
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Kas Masuk</span>
        <span>{formatIdr(cashInTotal)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Kas Keluar</span>
        <span>-{formatIdr(cashOutTotal)}</span>
      </div>
      <div>--------------------------------</div>
      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
        <span>Estimasi Kas Laci</span>
        <span>{formatIdr(expectedCash)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "4px" }}>
        <span>Total Struk Sah</span>
        <span>{validOrders.length}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Void ({voidedOrders.length})</span>
        <span>{formatIdr(voidedTotal)}</span>
      </div>
      {pendingQueueCount > 0 ? (
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Antrean Offline</span>
          <span>{pendingQueueCount}</span>
        </div>
      ) : null}
      <div>--------------------------------</div>
      <div style={{ textAlign: "center", marginTop: "6px" }}>Dicetak dari JapraERP POS</div>
    </div>
  );
}
