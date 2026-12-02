"use client";

import { useState } from "react";
import type {
  CrmActivityType,
  CrmCustomerActivityRecord,
  CustomerDto,
} from "@japra/api-contract";
import { createCustomerActivity } from "@/lib/workspace/client/crmClient";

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
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      onError("Please select a customer.");
      return;
    }
    setSubmitting(true);
    try {
      await createCustomerActivity({
        customer_id: customerId,
        branch_id: activeBranchId,
        activity_type: activityType,
        subject,
        outcome: outcome || undefined,
        notes: notes || undefined,
        next_follow_up_at: nextFollowUp || null,
      });
      setSubject("");
      setOutcome("");
      setNextFollowUp("");
      setNotes("");
      await onRefresh("Customer activity logged.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to log customer activity.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Log Customer Activity &amp; Follow-up</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <select required value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select customer...</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
            ))}
          </select>
          <select value={activityType} onChange={(e) => setActivityType(e.target.value as CrmActivityType)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="WHATSAPP">WhatsApp</option>
            <option value="CALL">Phone Call</option>
            <option value="EMAIL">Email</option>
            <option value="MEETING">Meeting</option>
            <option value="FOLLOW_UP">Follow-up</option>
            <option value="RETENTION_NOTE">Retention Note</option>
          </select>
          <input required placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2" />
          <input placeholder="Outcome (e.g. POSITIVE)" value={outcome} onChange={(e) => setOutcome(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input type="datetime-local" value={nextFollowUp} onChange={(e) => setNextFollowUp(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" disabled={submitting} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
            {submitting ? "Logging..." : "Log Activity"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Channel</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Outcome</th>
              <th className="px-4 py-3">Next Follow-up</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {activities.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-3 font-medium text-slate-900">{a.customer_name}</td>
                <td className="px-4 py-3 text-xs font-semibold text-slate-600">{a.activity_type}</td>
                <td className="px-4 py-3">
                  <div>{a.subject}</div>
                  {a.notes && <div className="text-xs text-slate-500">{a.notes}</div>}
                </td>
                <td className="px-4 py-3 text-xs">{a.outcome ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {a.next_follow_up_at ? new Date(a.next_follow_up_at).toLocaleString("id-ID") : "—"}
                </td>
              </tr>
            ))}
            {activities.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  No customer retention activities logged yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
