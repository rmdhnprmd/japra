import type { PosCrmCustomerDto, PosOrderType } from "@japra/api-contract";
import { roundRupiah } from "@japra/shared";
import type { CartLine } from "./posCheckoutActions";

const DRAFT_CART_STORAGE_KEY = "japra:pos:draft_cart_v1";

export interface StoredDraftCart {
  lines: CartLine[];
  discountAmount: number;
  selectedCustomer: PosCrmCustomerDto | null;
  orderType?: PosOrderType;
  orderLabel?: string;
  activeBillLabel?: string | null;
}

export function loadDraftCartFromStorage(): StoredDraftCart | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_CART_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraftCart>;
    if (!Array.isArray(parsed.lines)) return null;
    const validType =
      parsed.orderType && ["DIRECT", "DINE_IN", "TAKEAWAY", "DELIVERY"].includes(parsed.orderType)
        ? parsed.orderType
        : "DIRECT";
    return {
      lines: parsed.lines,
      discountAmount:
        typeof parsed.discountAmount === "number" ? Math.max(0, roundRupiah(parsed.discountAmount)) : 0,
      selectedCustomer: parsed.selectedCustomer ?? null,
      orderType: validType,
      orderLabel: typeof parsed.orderLabel === "string" ? parsed.orderLabel.slice(0, 60) : "",
      activeBillLabel: typeof parsed.activeBillLabel === "string" ? parsed.activeBillLabel : null,
    };
  } catch {
    return null;
  }
}

export function saveDraftCartToStorage(cart: StoredDraftCart): void {
  if (typeof window === "undefined") return;
  try {
    const isClean =
      cart.lines.length === 0 &&
      cart.discountAmount === 0 &&
      !cart.selectedCustomer &&
      (!cart.orderType || cart.orderType === "DIRECT") &&
      !cart.orderLabel &&
      !cart.activeBillLabel;
    if (isClean) {
      window.localStorage.removeItem(DRAFT_CART_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(DRAFT_CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}
