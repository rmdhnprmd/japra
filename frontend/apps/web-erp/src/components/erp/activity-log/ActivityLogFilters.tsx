"use client";

import type { ActivityLogPageDto } from "@japra/api-contract";
import { FileSearch, Filter } from "lucide-react";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { formatEnumLabel } from "@/lib/workspace/formatters";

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
    <ErpFormSectionCard
      headerBorder={false}
      className="grid gap-3 p-4 md:grid-cols-4 md:items-end"
    >
      <ErpFormField
        htmlFor="activity-log-search"
        label={
          <span className="inline-flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider">
            <FileSearch className="size-3" aria-hidden />
            <span>Search event, actor, or metadata</span>
          </span>
        }
        labelTone="muted"
        className="md:col-span-2"
      >
        <ErpSearchInput
          id="activity-log-search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="e.g., SINGLE_OWNER_OVERRIDE, APPROVAL, actor name..."
          containerClassName="mt-1"
        />
      </ErpFormField>

      <ErpFormField
        htmlFor="activity-log-event-type"
        label={
          <span className="inline-flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider">
            <Filter className="size-3" aria-hidden />
            <span>Event Type</span>
          </span>
        }
        labelTone="muted"
      >
        <ErpSelect
          id="activity-log-event-type"
          value={eventType}
          onChange={(e) => onEventTypeChange(e.target.value)}
        >
          <option value="">All Events</option>
          {facets.event_types.map((ev) => (
            <option key={ev} value={ev}>
              {formatEnumLabel(ev)}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      <ErpFormField
        htmlFor="activity-log-rule-code"
        label={
          <span className="font-mono text-[10.5px] uppercase tracking-wider">
            SoD Rule Code
          </span>
        }
        labelTone="muted"
      >
        <ErpSelect
          id="activity-log-rule-code"
          value={ruleCode}
          onChange={(e) => onRuleCodeChange(e.target.value)}
        >
          <option value="">All Rule Codes</option>
          {facets.rule_codes.map((rc) => (
            <option key={rc} value={rc}>
              {formatEnumLabel(rc)}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>
    </ErpFormSectionCard>
  );
}
