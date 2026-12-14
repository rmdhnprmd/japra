import type { ErpButtonTabItem } from "../navigation/ErpTabBar";

export type ErpRecordStatusFilter = "active" | "deleted";

export function buildRecordStatusTabs(
  deletedCount?: number,
): ReadonlyArray<ErpButtonTabItem<ErpRecordStatusFilter>> {
  return [
    { key: "active", label: "Active" },
    { key: "deleted", label: "Deleted", count: deletedCount },
  ];
}
