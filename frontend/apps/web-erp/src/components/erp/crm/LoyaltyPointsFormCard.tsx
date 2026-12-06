"use client";

import type { CrmLoyaltyEntryType, CustomerDto } from "@japra/api-contract";
import { Coins, Plus } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { mutateLoyaltyPoints } from "@/lib/workspace/client/crmClient";

interface LoyaltyPointsFormCardProps {
  customers: CustomerDto[];
  activeBranchId?: string;
  onRefresh: (notice: string) => Promise<void>;
  onError: (msg: string) => void;
}

/**
 * Form card for manual loyalty point earn, redeem, and balance adjustment entries.
 */
export function LoyaltyPointsFormCard({
  customers,
  activeBranchId,
  onRefresh,
  onError,
}: LoyaltyPointsFormCardProps) {
  const [customerId, setCustomerId] = useState("");
  const [entryType, setEntryType] = useState<CrmLoyaltyEntryType>("EARN");
  const [points, setPoints] = useState("");
  const [orderAmount, setOrderAmount] = useState("");
  const [notes, setNotes] = useState("");
  const { submitting, runAction } = useErpAsyncAction(onError);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      onError("Please select a customer first.");
      return;
    }
    await runAction(
      () =>
        mutateLoyaltyPoints({
          customer_id: customerId,
          branch_id: activeBranchId,
          entry_type: entryType,
          points: points ? Number(points) : undefined,
          order_amount: orderAmount ? Number(orderAmount) : undefined,
          source_type: "MANUAL",
          notes: notes || undefined,
        }),
      {
        errorFallback: "Failed to update loyalty points.",
        onSuccess: async () => {
          setPoints("");
          setOrderAmount("");
          setNotes("");
          await onRefresh(`Loyalty ${entryType} recorded successfully.`);
        },
      },
    );
  };

  return (
    <ErpFormSectionCard
      icon={Coins}
      title="Earn / Redeem / Adjust Points"
      description="Record manual loyalty points accrual, redemption, or balance adjustments."
      className="space-y-4"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <ErpFormField
            htmlFor="crm-loyalty-customer"
            label="Customer"
            size="compact"
            required
            className="md:col-span-4"
          >
            <ErpSelect
              id="crm-loyalty-customer"
              name="customer_id"
              sizeVariant="compact"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              required
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField
            htmlFor="crm-loyalty-entry-type"
            label="Entry Type"
            size="compact"
            className="md:col-span-2"
          >
            <ErpSelect
              id="crm-loyalty-entry-type"
              name="entry_type"
              sizeVariant="compact"
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as CrmLoyaltyEntryType)}
            >
              <option value="EARN">Earn</option>
              <option value="REDEEM">Redeem</option>
              <option value="ADJUST_ADD">Adjust (+)</option>
              <option value="ADJUST_DEDUCT">Adjust (-)</option>
            </ErpSelect>
          </ErpFormField>

          <ErpFormField
            htmlFor="crm-loyalty-order-amount"
            label="Order IDR (Auto Pts)"
            size="compact"
            className="md:col-span-3"
          >
            <ErpInput
              id="crm-loyalty-order-amount"
              name="order_amount"
              type="number"
              min={0}
              sizeVariant="compact"
              mono
              placeholder="0"
              value={orderAmount}
              onChange={(e) => setOrderAmount(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor="crm-loyalty-points"
            label="Explicit Points"
            size="compact"
            className="md:col-span-3"
          >
            <ErpInput
              id="crm-loyalty-points"
              name="points"
              type="number"
              min={1}
              sizeVariant="compact"
              mono
              placeholder="Optional"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
            />
          </ErpFormField>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <ErpFormField
            htmlFor="crm-loyalty-notes"
            label="Notes"
            size="compact"
            className="flex-1"
          >
            <ErpInput
              id="crm-loyalty-notes"
              name="notes"
              type="text"
              sizeVariant="compact"
              placeholder="Notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </ErpFormField>
          <ErpButton type="submit" size="sm" disabled={submitting} className="shrink-0">
            <Plus className="size-3.5" aria-hidden />
            <span>{submitting ? "Saving..." : "Post Points"}</span>
          </ErpButton>
        </div>
      </form>
    </ErpFormSectionCard>
  );
}
