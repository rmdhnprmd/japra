"use client";

import type { ActivityLogPageDto } from "@japra/api-contract";
import { FileSearch, Filter } from "lucide-react";

interface ActivityLogFiltersProps {
  search: string;
  eventType: string;
  ruleCode: string;
  facets: ActivityLogPageDto["facets"];
  onSearchChange: (value: string) => void;
  onEventTypeChange: (value: string) => void;
  onRuleCodeChange: (value: string) => void;
}

export function ActivityLogFilters({
  search,
  eventType,
  ruleCode,
  facets,
  onSearchChange,
  onEventTypeChange,
  onRuleCodeChange,
}: ActivityLogFiltersProps) {
  return (
    <div className="grid gap-3 rounded-2xl border border-line bg-surface p-4 md:grid-cols-4">
      <div className="md:col-span-2">
        <label className="mb-1 flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-muted">
          <FileSearch className="size-3" aria-hidden />
          <span>Search event, actor, or metadata</span>
        </label>
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="e.g., SINGLE_OWNER_OVERRIDE, APPROVAL, actor name..."
          className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink outline-none focus:border-accent"
        />
      </div>

      <div>
        <label className="mb-1 flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-muted">
          <Filter className="size-3" aria-hidden />
          <span>Event Type</span>
        </label>
        <select
          value={eventType}
          onChange={(e) => onEventTypeChange(e.target.value)}
          className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink outline-none focus:border-accent"
        >
          <option value="">All Events</option>
          {facets.event_types.map((ev) => (
            <option key={ev} value={ev}>
              {ev}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block font-mono text-[10.5px] uppercase tracking-wider text-muted">
          SoD Rule Code
        </label>
        <select
          value={ruleCode}
          onChange={(e) => onRuleCodeChange(e.target.value)}
          className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink outline-none focus:border-accent"
        >
          <option value="">All Rule Codes</option>
          {facets.rule_codes.map((rc) => (
            <option key={rc} value={rc}>
              {rc}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
