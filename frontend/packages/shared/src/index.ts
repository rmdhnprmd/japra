export function roundRupiah(amount: number): number {
  return Math.round(amount);
}

export function formatIdr(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatIdrShort(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1)}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)}rb`;
  }
  return formatIdr(amount);
}

/**
 * Generates an RFC 9562 UUIDv7 using 48-bit millisecond timestamp + CSPRNG bytes.
 */
export function generateUuidV7(nowMs = Date.now()): string {
  const bytes = new Uint8Array(16);
  const webCrypto = (
    globalThis as unknown as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }
  ).crypto;
  if (webCrypto && typeof webCrypto.getRandomValues === "function") {
    webCrypto.getRandomValues(bytes);
  } else {
    for (let i = 6; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let ts = Math.max(0, Math.floor(nowMs));
  for (let i = 5; i >= 0; i -= 1) {
    bytes[i] = ts % 256;
    ts = Math.floor(ts / 256);
  }

  // Version 7 & RFC 4122/9562 variant 10xx
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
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

export interface PosCartCalcLine {
  qty: number;
  unitPrice: number;
  taxRate: number;
  discountAmount?: number;
}

export function calculatePosCartTotals(
  lines: readonly PosCartCalcLine[],
  options: {
    cartDiscountAmount?: number;
    serviceChargeRate?: number;
    isTaxInclusive?: boolean;
    branchTaxRate?: number;
  } = {},
): {
  grossSubtotal: number;
  lineDiscountTotal: number;
  cartDiscountTotal: number;
  netSubtotal: number;
  serviceChargeAmount: number;
  taxAmount: number;
  grandTotal: number;
} {
  let grossSubtotal = 0;
  let lineDiscountTotal = 0;
  let weightedTax = 0;

  for (const line of lines) {
    const lineGross = roundRupiah(line.qty * line.unitPrice);
    const lineDisc = Math.min(lineGross, roundRupiah(line.discountAmount ?? 0));
    const lineNet = Math.max(0, lineGross - lineDisc);
    const rawRate = line.taxRate > 0 ? line.taxRate : (options.branchTaxRate ?? 0);
    const rate = rawRate > 1 ? rawRate / 100 : rawRate;

    grossSubtotal += lineGross;
    lineDiscountTotal += lineDisc;
    weightedTax += lineNet * rate;
  }

  const afterLineDisc = Math.max(0, grossSubtotal - lineDiscountTotal);
  const cartDiscountTotal = Math.min(afterLineDisc, Math.max(0, roundRupiah(options.cartDiscountAmount ?? 0)));
  const netBaseAmount = Math.max(0, afterLineDisc - cartDiscountTotal);

  const effectiveTaxRate = afterLineDisc > 0 ? weightedTax / afterLineDisc : (options.branchTaxRate ?? 0);
  const serviceRate = options.serviceChargeRate ?? 0;

  if (options.isTaxInclusive) {
    const divisor = (1 + serviceRate) * (1 + effectiveTaxRate);
    const netBase = divisor > 0 ? netBaseAmount / divisor : netBaseAmount;
    const serviceChargeAmount = roundRupiah(netBase * serviceRate);
    const taxAmount = Math.max(0, netBaseAmount - roundRupiah(netBase) - serviceChargeAmount);

    return {
      grossSubtotal,
      lineDiscountTotal,
      cartDiscountTotal,
      netSubtotal: roundRupiah(netBase),
      serviceChargeAmount,
      taxAmount,
      grandTotal: netBaseAmount,
    };
  }

  const serviceChargeAmount = roundRupiah(netBaseAmount * serviceRate);
  const taxAmount = roundRupiah((netBaseAmount + serviceChargeAmount) * effectiveTaxRate);

  return {
    grossSubtotal,
    lineDiscountTotal,
    cartDiscountTotal,
    netSubtotal: netBaseAmount,
    serviceChargeAmount,
    taxAmount,
    grandTotal: netBaseAmount + serviceChargeAmount + taxAmount,
  };
}

export function calculateCashChange(
  totalAmount: number,
  cashTendered: number,
): { change: number; isSufficient: boolean } {
  const diff = roundRupiah(cashTendered) - roundRupiah(totalAmount);
  return {
    change: Math.max(0, diff),
    isSufficient: diff >= 0,
  };
}

const LOCAL_DIRECT_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * Resolves the API base URL for browser and SSR requests.
 * Returns "" (same-origin relative path) when proxied or accessed from a remote
 * host (such as ngrok or a LAN IP) so Next.js dev rewrites forward `/api/*` cleanly.
 */
export function resolveApiBaseUrl(
  options: {
    configuredUrl?: string;
    useProxy?: boolean;
    fallbackUrl?: string;
  } = {},
): string {
  const configured = options.configuredUrl?.trim();
  if (configured && configured.length > 0) {
    return configured.replace(/\/+$/, "");
  }

  if (options.useProxy) {
    return "";
  }

  const browserLocation = (
    globalThis as unknown as { location?: { hostname?: string } }
  ).location;
  if (typeof browserLocation?.hostname === "string" && browserLocation.hostname.length > 0) {
    const hostname = browserLocation.hostname.toLowerCase();
    const isLocalHost = LOCAL_DIRECT_HOSTS.has(hostname) || hostname.endsWith(".japra.local");
    if (!isLocalHost) {
      return "";
    }
  }

  return (options.fallbackUrl ?? "http://localhost:8000").replace(/\/+$/, "");
}

export {
  ensureCsrfToken,
  fetchCsrfCookie,
  isMutatingHttpMethod,
  readXsrfTokenCookie,
} from "./csrf";

export {
  createReverbEchoClient,
  resolveReverbEnvConfig,
  type ReverbAuthPayload,
  type ReverbChannelAuthResult,
  type ReverbChannelAuthorizer,
  type ReverbClientOptions,
  type ReverbConnectionState,
  type ReverbEchoHandle,
} from "./realtime";

export {
  JAPRA_SENTRY_DATA_COLLECTION,
  REDACTED_VALUE,
  isSensitiveObservabilityKey,
  resolveSentryDsnOrigin,
  scrubSensitiveString,
  scrubSensitiveValue,
  scrubSentryEvent,
  type ScrubbableSentryEvent,
} from "./observability";
