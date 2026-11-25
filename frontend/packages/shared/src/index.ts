export function formatIdr(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function calculateTaxBreakdown(
  subtotal: number,
  taxRate: number,
  serviceChargeRate = 0,
  isTaxInclusive = false,
): {
  subtotal: number;
  serviceCharge: number;
  tax: number;
  grandTotal: number;
} {
  if (isTaxInclusive) {
    const divisor = (1 + serviceChargeRate) * (1 + taxRate);
    const netBase = subtotal / divisor;
    const serviceCharge = netBase * serviceChargeRate;
    const tax = (netBase + serviceCharge) * taxRate;
    return {
      subtotal: Math.round(netBase),
      serviceCharge: Math.round(serviceCharge),
      tax: Math.round(tax),
      grandTotal: Math.round(subtotal),
    };
  }

  const serviceCharge = subtotal * serviceChargeRate;
  const tax = (subtotal + serviceCharge) * taxRate;
  return {
    subtotal: Math.round(subtotal),
    serviceCharge: Math.round(serviceCharge),
    tax: Math.round(tax),
    grandTotal: Math.round(subtotal + serviceCharge + tax),
  };
}

