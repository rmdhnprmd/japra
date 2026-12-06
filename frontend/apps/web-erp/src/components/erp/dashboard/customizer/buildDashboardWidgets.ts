import type { DashboardSummaryDto, DashboardWidgetLayoutItemDto } from "@japra/api-contract";
import { buildBranchManagerWidgets } from "../buildBranchManagerWidgets";
import { buildOperationalWidgets } from "../buildOperationalWidgets";
import { buildExecutiveWidgets } from "../executive/buildExecutiveWidgets";
import type { DashboardWidgetDefinition } from "./types";

export function buildDashboardWidgets(
  summary: DashboardSummaryDto,
  options?: { onTargetsUpdated?: () => void },
): DashboardWidgetDefinition[] {
  if (summary.view_mode === "EXECUTIVE_TA") {
    return buildExecutiveWidgets(summary, options?.onTargetsUpdated);
  }
  if (summary.view_mode === "BRANCH_MANAGER") {
    return buildBranchManagerWidgets(summary);
  }
  return buildOperationalWidgets(summary);
}

export function buildDefaultLayoutFromDefinitions(
  definitions: DashboardWidgetDefinition[],
): DashboardWidgetLayoutItemDto[] {
  return definitions.map((def) => ({
    id: def.id,
    visible: true,
    col_span: def.defaultColSpan,
    row_span: 1,
  }));
}
