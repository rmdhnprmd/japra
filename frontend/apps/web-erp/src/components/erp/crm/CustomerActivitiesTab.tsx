"use client";

import type {
  CrmActivityType,
  CrmCustomerActivityRecord,
  CustomerDto,
} from "@japra/api-contract";
import { MessageSquarePlus, Plus } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  ErpTableEmptyRow,
  ErpTableShell,
} from "@/components/erp/shared/ui/ErpTableShell";
import { createCustomerActivity } from "@/lib/workspace/client/crmClient";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

interface Props {
  activities: CrmCustomerActivityRecord[];
  customers: CustomerDto[];
  activeBranchId?: string;
  onRefresh: (notice: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function CustomerActivitiesTab({
  activities,
  customers,
  activeBranchId,
  onRefresh,
  onError,
}: Props) {
  const [customerId, setCustomerId] = useState("");
  const [activityType, setActivityType] = useState<CrmActivityType>("WHATSAPP");
  const [subject, setSubject] = useState("");
  const [outcome, setOutcome] = useState("");
  const [nextFollowUp, setNextFollowUp] = useState("");
  const [notes, setNotes] = useState("");
  const { submitting, runAction } = useErpAsyncAction(onError);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      onError("Please select a customer.");
      return;
    }
    await runAction(
      () =>
        createCustomerActivity({
          customer_id: customerId,
          branch_id: activeBranchId,
          activity_type: activityType,
          subject,
          outcome: outcome || undefined,
          notes: notes || undefined,
          next_follow_up_at: nextFollowUp || null,
        }),
      {
        errorFallback: "Failed to log customer activity.",
        onSuccess: async () => {
          setSubject("");
          setOutcome("");
          setNextFollowUp("");
          setNotes("");
          await onRefresh("Customer activity logged.");
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <ErpFormSectionCard
        icon={MessageSquarePlus}
        title="Log Customer Activity & Follow-up"
        description="Track customer outreach channels, outcomes, and scheduled retention follow-ups."
        className="space-y-4"
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <ErpFormField htmlFor="crm-activity-customer" label="Customer" size="compact" required>
            <ErpSelect
              id="crm-activity-customer"
              name="customer_id"
              sizeVariant="compact"
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="crm-activity-type" label="Channel" size="compact">
            <ErpSelect
              id="crm-activity-type"
              name="activity_type"
              sizeVariant="compact"
              value={activityType}
              onChange={(e) => setActivityType(e.target.value as CrmActivityType)}
            >
              <option value="WHATSAPP">WhatsApp</option>
              <option value="CALL">Phone Call</option>
              <option value="EMAIL">Email</option>
              <option value="MEETING">Meeting</option>
              <option value="FOLLOW_UP">Follow-up</option>
              <option value="RETENTION_NOTE">Retention Note</option>
            </ErpSelect>
          </ErpFormField>

          <ErpFormField
            htmlFor="crm-activity-subject"
            label="Subject"
            size="compact"
            required
            className="md:col-span-2"
          >
            <ErpInput
              id="crm-activity-subject"
              name="subject"
              sizeVariant="compact"
              required
              placeholder="e.g. Quarterly renewal check-in"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="crm-activity-outcome" label="Outcome" size="compact">
            <ErpInput
              id="crm-activity-outcome"
              name="outcome"
              sizeVariant="compact"
              placeholder="e.g. POSITIVE"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="crm-activity-followup" label="Next Follow-up" size="compact">
            <ErpInput
              id="crm-activity-followup"
              name="next_follow_up_at"
              type="datetime-local"
              sizeVariant="compact"
              value={nextFollowUp}
              onChange={(e) => setNextFollowUp(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="crm-activity-notes" label="Notes" size="compact">
            <ErpInput
              id="crm-activity-notes"
              name="notes"
              sizeVariant="compact"
              placeholder="Optional notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </ErpFormField>

          <div className="flex items-end">
            <ErpButton type="submit" size="sm" fullWidth disabled={submitting}>
              <Plus className="size-3.5" aria-hidden />
              <span>{submitting ? "Logging..." : "Log Activity"}</span>
            </ErpButton>
          </div>
        </form>
      </ErpFormSectionCard>

      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Customer</th>
            <th className="px-4 py-2.5">Channel</th>
            <th className="px-4 py-2.5">Subject</th>
            <th className="px-4 py-2.5">Outcome</th>
            <th className="px-4 py-2.5">Next Follow-up</th>
          </tr>
        }
      >
        {activities.length === 0 ? (
          <ErpTableEmptyRow colSpan={5} message="No customer retention activities logged yet." />
        ) : (
          activities.map((a) => (
            <tr key={a.id} className="hover:bg-surface-2/60">
              <td className="px-4 py-2.5 font-medium text-ink">{a.customer_name}</td>
              <td className="px-4 py-2.5">
                <ErpStatusBadge tone="sky">{formatEnumLabel(a.activity_type)}</ErpStatusBadge>
              </td>
              <td className="px-4 py-2.5 text-ink">
                <div>{a.subject}</div>
                {a.notes ? <div className="text-[11px] text-muted">{a.notes}</div> : null}
              </td>
              <td className="px-4 py-2.5 text-ink">{a.outcome ?? "—"}</td>
              <td className="px-4 py-2.5 font-mono text-muted">
                {formatDateTimeId(a.next_follow_up_at)}
              </td>
            </tr>
          ))
        )}
      </ErpTableShell>
    </div>
  );
}
