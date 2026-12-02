"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  CrmCustomerActivityRecord,
  CrmLoyaltyAccountRecord,
  CrmLoyaltyLedgerRecord,
  CrmLoyaltyTierRecord,
  CrmOverviewDto,
  CrmVoucherRecord,
  CustomerDto,
} from "@japra/api-contract";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  fetchCrmOverview,
  fetchCustomerActivities,
  fetchLoyaltyAccounts,
  fetchLoyaltyLedger,
  fetchLoyaltyTiers,
  fetchVouchers,
} from "@/lib/workspace/client/crmClient";
import { fetchCustomers } from "@/lib/workspace/client/salesClient";
import { CustomerActivitiesTab } from "./CustomerActivitiesTab";
import { LoyaltyAccountsTab } from "./LoyaltyAccountsTab";
import { LoyaltyTiersTab } from "./LoyaltyTiersTab";
import { VouchersTab } from "./VouchersTab";

type CrmTab = "accounts" | "tiers" | "vouchers" | "activities";

export function CrmWorkspace() {
  const { selectedScope } = useWorkspaceContext();
  const [tab, setTab] = useState<CrmTab>("accounts");
  const [overview, setOverview] = useState<CrmOverviewDto | null>(null);
  const [tiers, setTiers] = useState<CrmLoyaltyTierRecord[]>([]);
  const [accounts, setAccounts] = useState<CrmLoyaltyAccountRecord[]>([]);
  const [ledger, setLedger] = useState<CrmLoyaltyLedgerRecord[]>([]);
  const [vouchers, setVouchers] = useState<CrmVoucherRecord[]>([]);
  const [activities, setActivities] = useState<CrmCustomerActivityRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeBranchId = selectedScope && selectedScope !== "ALL" ? selectedScope : undefined;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, tierRes, accRes, ledRes, vouRes, actRes, custRes] = await Promise.all([
        fetchCrmOverview(),
        fetchLoyaltyTiers(),
        fetchLoyaltyAccounts(),
        fetchLoyaltyLedger(),
        fetchVouchers(),
        fetchCustomerActivities(),
        fetchCustomers(),
      ]);
      setOverview(ovRes.overview);
      setTiers(tierRes.tiers);
      setAccounts(accRes.accounts);
      setLedger(ledRes.ledger);
      setVouchers(vouRes.vouchers);
      setActivities(actRes.activities);
      setCustomers(custRes.ok ? custRes.data.data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load CRM & Loyalty workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const handleRefresh = async (msg: string) => {
    setNotice(msg);
    setError(null);
    await load();
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">CRM &amp; Loyalty</h1>
          <p className="text-sm text-slate-500">
            Manage customer loyalty tiers, PSAK 72 points earn/redeem, promo vouchers, and retention follow-ups.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {(
            [
              ["accounts", "Loyalty Accounts"],
              ["tiers", "Tiers"],
              ["vouchers", "Vouchers"],
              ["activities", "Activities"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === key ? "bg-slate-900 text-white" : "text-slate-600"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {overview && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {[
            ["Enrolled Members", overview.enrolled_members.toLocaleString("id-ID")],
            ["Points Outstanding", overview.total_points_outstanding.toLocaleString("id-ID")],
            ["Active Vouchers", overview.active_vouchers.toLocaleString("id-ID")],
            ["Voucher Redemptions", overview.total_voucher_redemptions.toLocaleString("id-ID")],
            ["Upcoming Follow-ups", overview.upcoming_follow_ups.toLocaleString("id-ID")],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">{label}</div>
              <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">{value}</div>
            </div>
          ))}
        </div>
      )}

      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading CRM &amp; Loyalty workspace...
        </div>
      ) : (
        <>
          {tab === "accounts" && (
            <LoyaltyAccountsTab
              accounts={accounts}
              ledger={ledger}
              customers={customers}
              activeBranchId={activeBranchId}
              onRefresh={handleRefresh}
              onError={setError}
            />
          )}
          {tab === "tiers" && <LoyaltyTiersTab tiers={tiers} onRefresh={handleRefresh} onError={setError} />}
          {tab === "vouchers" && <VouchersTab vouchers={vouchers} tiers={tiers} onRefresh={handleRefresh} onError={setError} />}
          {tab === "activities" && (
            <CustomerActivitiesTab
              activities={activities}
              customers={customers}
              activeBranchId={activeBranchId}
              onRefresh={handleRefresh}
              onError={setError}
            />
          )}
        </>
      )}
    </div>
  );
}
