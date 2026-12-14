import type {
  SalesChannelConnectionStatus,
  SalesChannelOrderStatus,
  SalesChannelProvider,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

export const CHANNEL_PROVIDER_LABEL: Record<SalesChannelProvider, string> = {
  SHOPEE: "Shopee",
  TOKOPEDIA: "Tokopedia",
  TIKTOK_SHOP: "TikTok Shop",
};

export const CHANNEL_CONNECTION_STATUS_META: Record<
  SalesChannelConnectionStatus,
  { label: string; tone: ErpStatusBadgeTone }
> = {
  CHANNEL_CONNECTED: { label: "Connected", tone: "mint" },
  TOKEN_EXPIRED: { label: "Token Expired", tone: "warning" },
  DISCONNECTED: { label: "Disconnected", tone: "neutral" },
};

export const CHANNEL_ORDER_STATUS_META: Record<
  SalesChannelOrderStatus,
  { label: string; tone: ErpStatusBadgeTone }
> = {
  ORDER_SYNCED: { label: "Order Synced", tone: "mint" },
  UNMAPPED_SKU_HOLD: { label: "Unmapped SKU Hold", tone: "warning" },
  OUT_OF_STOCK_CONFLICT: { label: "OOS Conflict", tone: "danger" },
  SHIPPED: { label: "Shipped", tone: "sky" },
  PAYOUT_SETTLED: { label: "Payout Settled", tone: "lavender" },
  DISPUTED: { label: "Disputed", tone: "peach" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

export function formatChannelCurrency(amount: string | number | null | undefined): string {
  const numeric = typeof amount === "number" ? amount : Number(amount ?? 0);
  return formatIdr(Number.isFinite(numeric) ? numeric : 0);
}
