"use client";

import type {
  CrmCustomerActivityRecord,
  CrmLoyaltyAccountRecord,
  CrmLoyaltyLedgerRecord,
  CrmLoyaltyTierRecord,
  CrmOverviewDto,
  CrmVoucherRecord,
  CustomerDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useErpWorkspaceRefresh } from "@/components/erp/shared/hooks/useErpWorkspaceRefresh";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import {
  fetchCrmOverview,
  fetchCustomerActivities,
  fetchLoyaltyAccounts,
  fetchLoyaltyLedger,
  fetchLoyaltyTiers,
  fetchVouchers,
} from "@/lib/workspace/client/crmClient";
import { fetchCustomers } from "@/lib/workspace/client/salesClient";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import { CustomerActivitiesTab } from "./CustomerActivitiesTab";
import { LoyaltyAccountsTab } from "./LoyaltyAccountsTab";
import { LoyaltyTiersTab } from "./LoyaltyTiersTab";
import { VouchersTab } from "./VouchersTab";

type CrmTab = "accounts" | "tiers" | "vouchers" | "activities";

export function CrmWorkspace() {
  const { branchParam, feedback } = useErpWorkspaceBootstrap();
  const { setErrorMessage } = feedback;

  const [tab, setTab] = useState<CrmTab>("accounts");
  const [overview, setOverview] = useState<CrmOverviewDto | null>(null);
  const [tiers, setTiers] = useState<CrmLoyaltyTierRecord[]>([]);
  const [accounts, setAccounts] = useState<CrmLoyaltyAccountRecord[]>([]);
  const [ledger, setLedger] = useState<CrmLoyaltyLedgerRecord[]>([]);
  const [vouchers, setVouchers] = useState<CrmVoucherRecord[]>([]);
  const [activities, setActivities] = useState<CrmCustomerActivityRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);

  const loadAll = useCallback(
    async (isCurrent: () => boolean) => {
      setErrorMessage(null);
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
        if (!isCurrent()) return;
        setOverview(ovRes.overview);
        setTiers(tierRes.tiers);
        setAccounts(accRes.accounts);
        setLedger(ledRes.ledger);
        setVouchers(vouRes.vouchers);
        setActivities(actRes.activities);
        setCustomers(custRes.ok ? custRes.data.data : []);
      } catch (err) {
        if (!isCurrent()) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load CRM & Loyalty workspace.",
        );
      }
    },
    [setErrorMessage],
  );

  const { loading, reload } = useErpAsyncLoad(loadAll);
  const { handleRefresh, handleError, handleManualRefresh } = useErpWorkspaceRefresh(
    feedback,
    reload,
  );

  const tabItems = [
    { key: "accounts" as const, label: "Loyalty Accounts", count: accounts.length || undefined },
    { key: "tiers" as const, label: "Tiers", count: tiers.length || undefined },
    { key: "vouchers" as const, label: "Vouchers", count: vouchers.length || undefined },
    { key: "activities" as const, label: "Activities", count: activities.length || undefined },
  ];

  return (
    <ErpListWorkspaceShell<CrmTab>
      title="CRM & Loyalty"
      description="Manage customer loyalty tiers, PSAK 72 points earn/redeem, promo vouchers, and retention follow-ups."
      headerActions={
        <ErpRefreshButton refreshing={loading} onClick={() => void handleManualRefresh()} />
      }
      tabs={{
        ariaLabel: "CRM and loyalty sections",
        activeKey: tab,
        onChange: setTab,
        items: tabItems,
      }}
      feedback={feedback}
      beforeContent={
        overview ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <ErpStatCard
              label="Enrolled Members"
              value={formatGroupedNumber(overview.enrolled_members)}
            />
            <ErpStatCard
              label="Points Outstanding"
              value={formatGroupedNumber(overview.total_points_outstanding)}
            />
            <ErpStatCard
              label="Active Vouchers"
              value={formatGroupedNumber(overview.active_vouchers)}
            />
            <ErpStatCard
              label="Voucher Redemptions"
              value={formatGroupedNumber(overview.total_voucher_redemptions)}
            />
            <ErpStatCard
              label="Upcoming Follow-ups"
              value={formatGroupedNumber(overview.upcoming_follow_ups)}
            />
          </div>
        ) : null
      }
      loading={loading}
      loadingMessage="Loading CRM & Loyalty workspace..."
      className="space-y-6"
    >
      {tab === "accounts" ? (
        <LoyaltyAccountsTab
          accounts={accounts}
          ledger={ledger}
          customers={customers}
          activeBranchId={branchParam}
          onRefresh={handleRefresh}
          onError={handleError}
        />
      ) : tab === "tiers" ? (
        <LoyaltyTiersTab tiers={tiers} onRefresh={handleRefresh} onError={handleError} />
      ) : tab === "vouchers" ? (
        <VouchersTab
          vouchers={vouchers}
          tiers={tiers}
          onRefresh={handleRefresh}
          onError={handleError}
        />
      ) : (
        <CustomerActivitiesTab
          activities={activities}
          customers={customers}
          activeBranchId={branchParam}
          onRefresh={handleRefresh}
          onError={handleError}
        />
      )}
    </ErpListWorkspaceShell>
  );
}
