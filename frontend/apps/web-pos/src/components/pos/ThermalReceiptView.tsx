"use client";

import type { PosOrderDto } from "@japra/api-contract";
import { formatPaymentMethodLabel } from "@/lib/pos/paymentMethodLabel";
import { formatIdr } from "@japra/shared";

interface ThermalReceiptViewProps {
  storeName: string;
  branchName: string;
  logoDataUrl?: string | null;
  branchAddress?: string | null;
  branchPhone?: string | null;
  order: PosOrderDto | null;
  cashTendered?: number;
  changeAmount?: number;
}

export function ThermalReceiptView({
  storeName,
  branchName,
  logoDataUrl,
  branchAddress,
  branchPhone,
  order,
  cashTendered,
  changeAmount,
}: ThermalReceiptViewProps) {
  if (!order) return null;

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
      <div style={{ textAlign: "center", marginBottom: trimmedAddress || trimmedPhone ? "2px" : "6px" }}>
        {branchName}
      </div>
      {trimmedAddress ? (
        <div style={{ textAlign: "center", fontSize: "10px", marginBottom: trimmedPhone ? "2px" : "6px" }}>
          {trimmedAddress}
        </div>
      ) : null}
      {trimmedPhone ? (
        <div style={{ textAlign: "center", fontSize: "10px", marginBottom: "6px" }}>
          Tel: {trimmedPhone}
        </div>
      ) : null}
      <div style={{ borderTop: "1px dashed #000000", margin: "4px 0" }} />
      <div>No : {order.receipt_number}</div>
      <div>
        Tgl: {order.transaction_timestamp ? new Date(order.transaction_timestamp).toLocaleString("id-ID") : "-"}
      </div>
      {order.order_type && order.order_type !== "DIRECT" ? (
        <div>
          Tipe:{" "}
          {order.order_type === "DINE_IN"
            ? "Dine-in"
            : order.order_type === "TAKEAWAY"
              ? "Takeaway"
              : "Delivery"}
        </div>
      ) : null}
      {order.order_label ? <div>Label: {order.order_label}</div> : null}
      <div>
        Bayar: {formatPaymentMethodLabel(order.payment_method)}
        {order.is_offline_origin ? " [OFFLINE]" : ""}
      </div>
      <div style={{ borderTop: "1px dashed #000000", margin: "4px 0" }} />
      {order.lines.map((l) => (
        <div key={l.id} style={{ marginBottom: "3px" }}>
          <div>{l.product_name ?? l.sku}</div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>
              {l.qty} {l.uom_name} x {formatIdr(l.unit_price_snapshot)}
            </span>
            <span>{formatIdr(l.line_total)}</span>
          </div>
          {l.note ? (
            <div style={{ fontSize: "10px", fontStyle: "italic", paddingLeft: "6px" }}>
              * {l.note}
            </div>
          ) : null}
        </div>
      ))}
      <div style={{ borderTop: "1px dashed #000000", margin: "4px 0" }} />
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Subtotal</span>
        <span>{formatIdr(order.subtotal_amount)}</span>
      </div>
      {order.discount_amount > 0 ? (
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Diskon</span>
          <span>-{formatIdr(order.discount_amount)}</span>
        </div>
      ) : null}
      {order.voucher_code ? (
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Voucher ({order.voucher_code})</span>
          <span>-{formatIdr(order.voucher_discount_amount ?? 0)}</span>
        </div>
      ) : null}
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Pajak / Layanan</span>
        <span>{formatIdr(order.tax_amount + order.service_charge_amount)}</span>
      </div>
      {(order.loyalty_redeem_amount ?? 0) > 0 ? (
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Tukar Poin ({order.loyalty_points_redeemed} pts)</span>
          <span>-{formatIdr(order.loyalty_redeem_amount ?? 0)}</span>
        </div>
      ) : null}
      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, marginTop: "4px" }}>
        <span>TOTAL</span>
        <span>{formatIdr(order.total_amount)}</span>
      </div>
      {order.payments && order.payments.length > 0 ? (
        <div style={{ marginTop: "3px" }}>
          {order.payments.map((p, idx) => (
            <div key={p.id ?? idx} style={{ fontSize: "10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{p.channel_name ?? formatPaymentMethodLabel(p.payment_method)}</span>
                <span>{formatIdr(p.amount)}</span>
              </div>
              {p.approval_code ? (
                <div style={{ paddingLeft: "6px" }}>
                  Appr: {p.approval_code}
                  {p.last4 ? ` · ****${p.last4}` : ""}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {cashTendered !== undefined ? (
        <>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Tunai</span>
            <span>{formatIdr(cashTendered)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Kembali</span>
            <span>{formatIdr(changeAmount ?? 0)}</span>
          </div>
        </>
      ) : null}
      <div style={{ borderTop: "1px dashed #000000", margin: "4px 0" }} />
      <div style={{ textAlign: "center", marginTop: "6px" }}>Terima kasih telah berbelanja</div>
    </div>
  );
}
