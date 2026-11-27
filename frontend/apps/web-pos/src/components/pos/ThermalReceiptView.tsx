"use client";

import type { PosOrderDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";

interface ThermalReceiptViewProps {
  storeName: string;
  branchName: string;
  order: PosOrderDto | null;
  cashTendered?: number;
  changeAmount?: number;
}

export function ThermalReceiptView({
  storeName,
  branchName,
  order,
  cashTendered,
  changeAmount,
}: ThermalReceiptViewProps) {
  if (!order) return null;

  return (
    <div className="print-only-sheet hidden">
      <div style={{ textAlign: "center", fontWeight: 700, fontSize: "13px" }}>{storeName}</div>
      <div style={{ textAlign: "center", marginBottom: "6px" }}>{branchName}</div>
      <div>--------------------------------</div>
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
        Bayar: {order.payment_method}
        {order.is_offline_origin ? " [OFFLINE]" : ""}
      </div>
      <div>--------------------------------</div>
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
      <div>--------------------------------</div>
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
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Pajak / Layanan</span>
        <span>{formatIdr(order.tax_amount + order.service_charge_amount)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, marginTop: "4px" }}>
        <span>TOTAL</span>
        <span>{formatIdr(order.total_amount)}</span>
      </div>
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
      <div>--------------------------------</div>
      <div style={{ textAlign: "center", marginTop: "6px" }}>Terima kasih telah berbelanja</div>
    </div>
  );
}
