"use client";

import { memo, useMemo } from "react";
import type { AuthTab } from "@/lib/auth/types";
import { SegmentedTabs, type SegmentedTabOption } from "../primitives/SegmentedTabs";

interface AuthMethodTabsProps {
  activeTab: AuthTab;
  onChangeTab: (tab: AuthTab) => void;
  onPreloadStaff?: () => void;
}

export const AuthMethodTabs = memo(function AuthMethodTabs({
  activeTab,
  onChangeTab,
  onPreloadStaff,
}: AuthMethodTabsProps) {
  const options = useMemo<ReadonlyArray<SegmentedTabOption<AuthTab>>>(
    () => [
      { id: "email", label: "Email Sign-In" },
      { id: "staff", label: "Staff ID", onPrefetch: onPreloadStaff },
    ],
    [onPreloadStaff],
  );

  return (
    <SegmentedTabs
      ariaLabel="Sign-in method"
      value={activeTab}
      options={options}
      onChange={onChangeTab}
      size="lg"
    />
  );
});

