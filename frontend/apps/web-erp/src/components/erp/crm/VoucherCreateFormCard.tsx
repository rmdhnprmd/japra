"use client";

import type { CrmLoyaltyTierRecord, CrmVoucherDiscountType } from "@japra/api-contract";
import { Plus, Ticket } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { createVoucher } from "@/lib/workspace/client/crmClient";

interface VoucherCreateFormCardProps {
  tiers: CrmLoyaltyTierRecord[];
  onRefresh: (notice: string) => Promise<void>;
  onError: (msg: string) => void;
}

/**
 * Form card for creating promotional voucher rules with tier and discount cap constraints.
 */
export function VoucherCreateFormCard({
  tiers,
  onRefresh,
  onError,
}: VoucherCreateFormCardProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [discountType, setDiscountType] = useState<CrmVoucherDiscountType>("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState("10");
  const [minOrder, setMinOrder] = useState("0");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [minTierId, setMinTierId] = useState("");
  const { submitting, runAction } = useErpAsyncAction(onError);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const createdCode = code.toUpperCase();
    await runAction(
      () =>
        createVoucher({
          code,
          name,
          discount_type: discountType,
          discount_value: Number(discountValue),
          min_order_amount: Number(minOrder) || 0,
          max_discount_amount: maxDiscount ? Number(maxDiscount) : null,
          min_tier_id: minTierId || null,
        }),
      {
        errorFallback: "Failed to create voucher.",
        onSuccess: async () => {
          setCode("");
          setName("");
          await onRefresh(`Voucher ${createdCode} created.`);
        },
      },
    );
  };

  return (
    <ErpFormSectionCard
      icon={Ticket}
      title="Create Voucher / Promo Rule"
      description="Configure percentage or fixed-amount promo codes with optional tier and cap rules."
      className="space-y-4"
    >
      <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <ErpFormField htmlFor="crm-voucher-code" label="Voucher Code" size="compact" required>
          <ErpInput
            id="crm-voucher-code"
            name="code"
            sizeVariant="compact"
            mono
            required
            placeholder="VIP15"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="uppercase"
          />
        </ErpFormField>

        <ErpFormField htmlFor="crm-voucher-name" label="Promo Name" size="compact" required>
          <ErpInput
            id="crm-voucher-name"
            name="name"
            sizeVariant="compact"
            required
            placeholder="VIP Weekend Promo"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="crm-voucher-type" label="Discount Type" size="compact">
          <ErpSelect
            id="crm-voucher-type"
            name="discount_type"
            sizeVariant="compact"
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as CrmVoucherDiscountType)}
          >
            <option value="PERCENTAGE">Percentage (%)</option>
            <option value="FIXED_AMOUNT">Fixed Amount (IDR)</option>
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="crm-voucher-value" label="Discount Value" size="compact" required>
          <ErpInput
            id="crm-voucher-value"
            name="discount_value"
            type="number"
            min={1}
            sizeVariant="compact"
            mono
            required
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="crm-voucher-min-order" label="Min Order (IDR)" size="compact">
          <ErpInput
            id="crm-voucher-min-order"
            name="min_order_amount"
            type="number"
            min={0}
            sizeVariant="compact"
            mono
            value={minOrder}
            onChange={(e) => setMinOrder(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="crm-voucher-max-discount"
          label="Max Discount Cap"
          size="compact"
        >
          <ErpInput
            id="crm-voucher-max-discount"
            name="max_discount_amount"
            type="number"
            min={0}
            sizeVariant="compact"
            mono
            placeholder="No cap"
            value={maxDiscount}
            onChange={(e) => setMaxDiscount(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="crm-voucher-min-tier" label="Minimum Tier" size="compact">
          <ErpSelect
            id="crm-voucher-min-tier"
            name="min_tier_id"
            sizeVariant="compact"
            value={minTierId}
            onChange={(e) => setMinTierId(e.target.value)}
          >
            <option value="">Any Tier</option>
            {tiers.map((t) => (
              <option key={t.id} value={t.id}>
                Min: {t.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <div className="flex items-end">
          <ErpButton type="submit" size="sm" fullWidth disabled={submitting}>
            <Plus className="size-3.5" aria-hidden />
            <span>{submitting ? "Saving..." : "Create Voucher"}</span>
          </ErpButton>
        </div>
      </form>
    </ErpFormSectionCard>
  );
}
