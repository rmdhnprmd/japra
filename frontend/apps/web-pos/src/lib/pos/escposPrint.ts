import type { PosOrderDto } from "@japra/api-contract";
import { formatPaymentMethodLabel } from "@/lib/pos/paymentMethodLabel";
import { formatIdr } from "@japra/shared";

export interface ThermalReceiptModel {
  storeName: string;
  branchName: string;
  branchAddress?: string | null;
  branchPhone?: string | null;
  order: PosOrderDto;
  cashTendered?: number;
  changeAmount?: number;
}

const ORDER_TYPE_RECEIPT_LABELS: Record<string, string> = {
  DINE_IN: "Dine-in",
  TAKEAWAY: "Takeaway",
  DELIVERY: "Delivery",
};

export function buildEscPosPlainText(model: ThermalReceiptModel): string {
  const { order } = model;
  const orderTypeLabel = order.order_type ? ORDER_TYPE_RECEIPT_LABELS[order.order_type] : null;
  const addressLine = model.branchAddress?.trim();
  const phoneLine = model.branchPhone?.trim();
  const lines = [
    model.storeName.toUpperCase(),
    model.branchName,
    ...(addressLine ? [addressLine] : []),
    ...(phoneLine ? [`Tel: ${phoneLine}`] : []),
    "--------------------------------",
    `No Struk : ${order.receipt_number}`,
    `Waktu    : ${order.transaction_timestamp ? new Date(order.transaction_timestamp).toLocaleString("id-ID") : "-"}`,
    ...(orderTypeLabel ? [`Tipe     : ${orderTypeLabel}`] : []),
    ...(order.order_label ? [`Label    : ${order.order_label}`] : []),
    `Metode   : ${formatPaymentMethodLabel(order.payment_method)}${order.is_offline_origin ? " [OFFLINE]" : ""}`,
    "--------------------------------",
    ...order.lines.flatMap((l) => {
      const baseLine = `${l.product_name ?? l.sku ?? "Item"} (${l.qty} ${l.uom_name}) = ${formatIdr(l.line_total)}`;
      return l.note ? [baseLine, `  * ${l.note}`] : [baseLine];
    }),
    "--------------------------------",
    `Subtotal : ${formatIdr(order.subtotal_amount)}`,
    `Diskon   : -${formatIdr(order.discount_amount)}`,
    `Pajak    : ${formatIdr(order.tax_amount)}`,
    `Layanan  : ${formatIdr(order.service_charge_amount)}`,
    `TOTAL    : ${formatIdr(order.total_amount)}`,
  ];

  if (model.cashTendered !== undefined) {
    lines.push(`Bayar    : ${formatIdr(model.cashTendered)}`);
    lines.push(`Kembali  : ${formatIdr(model.changeAmount ?? 0)}`);
  }

  lines.push("--------------------------------", "Terima kasih telah berbelanja!");
  return `${lines.join("\n")}\n\n\n`;
}

export async function printThermalReceipt(
  model: ThermalReceiptModel,
  allowBrowserPrintDialog = false,
): Promise<"webusb" | "browser" | "skipped"> {
  if (typeof navigator !== "undefined" && "usb" in navigator) {
    try {
      const usbApi = navigator as unknown as {
        usb: {
          getDevices: () => Promise<
            Array<{
              open: () => Promise<void>;
              claimInterface: (n: number) => Promise<void>;
              transferOut: (ep: number, data: BufferSource) => Promise<unknown>;
            }>
          >;
        };
      };
      const devices = await usbApi.usb.getDevices();
      const printer = devices[0];
      if (printer) {
        await printer.open();
        await printer.claimInterface(0);
        const raw = buildEscPosPlainText(model);
        await printer.transferOut(1, new TextEncoder().encode(`\x1B@${raw}\x1DVA0`));
        return "webusb";
      }
    } catch {
      // Fallback gracefully to browser @media print thermal sheet
    }
  }

  if (allowBrowserPrintDialog && typeof window !== "undefined") {
    window.print();
    return "browser";
  }
  return "skipped";
}
