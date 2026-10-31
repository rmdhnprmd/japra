"use client";

import * as React from "react";
import { SlidersHorizontal, ChevronRight } from "lucide-react";

interface Debtor {
  id: string;
  name: string;
  initials: string;
  code: string;
  terms: string;
  outstanding: string;
  limit: string;
  usagePercent: number;
  usageBadge: string;
  agingText: string;
  actionText: string;
  statusLevel: "danger" | "warning" | "safe";
}

const DEBTORS_DATA: Debtor[] = [
  {
    id: "d-1",
    name: "UD Megah Perkasa",
    initials: "MP",
    code: "CUST-0015",
    terms: "Net 14",
    outstanding: "Rp 13.800.000",
    limit: "Rp 15.000.000",
    usagePercent: 92,
    usageBadge: "92% Limit",
    agingText: "32 days overdue",
    actionText: "Collect",
    statusLevel: "danger",
  },
  {
    id: "d-2",
    name: "PT Maju Lancar Sentosa",
    initials: "ML",
    code: "CUST-0021",
    terms: "Net 30",
    outstanding: "Rp 42.500.000",
    limit: "Rp 50.000.000",
    usagePercent: 85,
    usageBadge: "85% Limit",
    agingText: "18 days overdue",
    actionText: "Remind",
    statusLevel: "danger",
  },
  {
    id: "d-3",
    name: "CV Berkah Abadi Makmur",
    initials: "BA",
    code: "CUST-0008",
    terms: "Net 45",
    outstanding: "Rp 26.250.000",
    limit: "Rp 35.000.000",
    usagePercent: 75,
    usageBadge: "75% Limit",
    agingText: "7 days overdue",
    actionText: "Follow-up",
    statusLevel: "warning",
  },
  {
    id: "d-4",
    name: "PT Sinar Jaya Abadi",
    initials: "SJ",
    code: "CUST-0034",
    terms: "Net 30",
    outstanding: "Rp 14.250.000",
    limit: "Rp 25.000.000",
    usagePercent: 57,
    usageBadge: "57% Limit",
    agingText: "Due in 2 days",
    actionText: "Details",
    statusLevel: "safe",
  },
];

export function TopDebtorsPanel() {
  return (
    <div className="w-full rounded-[14px] bg-background border border-[#E5E5E5] dark:border-[#262626] p-5 md:p-[20px] flex flex-col gap-4 md:gap-[16px] shadow-xs">
      {/* Header */}
      <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-col gap-[2px]">
          <h3 className="text-[14.5px] md:text-[13.5px]/[17px] font-sans font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
            Top Debtors &amp; Credit Utilization
          </h3>
          <p className="text-[12px] md:text-[11px]/[14px] font-sans font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
            Receivables exposure vs. credit limit and aging status
          </p>
        </div>
        <button
          type="button"
          className="h-[32px] md:h-[28px] px-[12px] md:px-[10px] md:py-0 rounded-[8px] flex items-center justify-center gap-[6px] bg-background border border-[#E5E5E5] dark:border-[#333333] hover:bg-[#F5F5F5] dark:hover:bg-[#262626] transition-colors cursor-pointer text-[#0A0A0A] dark:text-[#FAFAFA] text-[12.5px] md:text-[11.5px]/[normal] font-sans font-medium shrink-0 self-start sm:self-auto whitespace-nowrap"
        >
          <SlidersHorizontal className="w-[14px] h-[14px] md:w-[12px] md:h-[12px] text-foreground" />
          <span>Manage Limits</span>
        </button>
      </div>

      {/* Debtors List */}
      <div className="w-full flex flex-col divide-y divide-[#E5E5E5]/50 dark:divide-[#262626]">
        {DEBTORS_DATA.map((debtor) => {
          const isDanger = debtor.statusLevel === "danger";
          const isWarning = debtor.statusLevel === "warning";

          const badgeBg = isDanger
            ? "bg-[#FEF2F2] dark:bg-[#E7000B]/15 text-[#E7000B] dark:text-[#F87171]"
            : isWarning
            ? "bg-[#FFFBEB] dark:bg-[#B45309]/15 text-[#B45309] dark:text-[#FBBF24]"
            : "bg-[#ECFDF5] dark:bg-[#0D9488]/15 text-[#0D9488] dark:text-[#2DD4BF]";

          const barColor = isDanger
            ? "bg-[#E7000B]"
            : isWarning
            ? "bg-[#B45309]"
            : "bg-[#0D9488]";

          return (
            <div
              key={debtor.id}
              className="w-full py-3.5 md:py-[10px] flex flex-col hover:bg-[#FAFAFA] dark:hover:bg-[#1E1E1E]/50 transition-colors"
            >
              {/* Mobile View (< md) */}
              <div className="flex md:hidden flex-col gap-3.5">
                {/* Top: Customer Identity & Badge */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#F5F5F5] dark:bg-[#262626] flex items-center justify-center shrink-0">
                      <span className="text-[11px] font-sans font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                        {debtor.initials}
                      </span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[13.5px] font-sans font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] truncate">
                        {debtor.name}
                      </span>
                      <span className="text-[11px] font-mono text-[#737373] dark:text-[#A3A3A3]">
                        {debtor.code} · {debtor.terms}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-sans font-semibold px-2.5 py-1 rounded-[6px] shrink-0 ${badgeBg}`}
                  >
                    {debtor.usageBadge}
                  </span>
                </div>

                {/* Middle: Outstanding Amount vs Limit */}
                <div className="flex items-center justify-between text-[12px] font-mono bg-[#F9F9F9] dark:bg-[#1C1C1C] px-3 py-2 rounded-[7px] border border-[#EAEAEA] dark:border-[#2C2C2C]">
                  <span className="font-sans text-[#737373] dark:text-[#A3A3A3]">Outstanding / Limit</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                      {debtor.outstanding}
                    </span>
                    <span className="text-[#737373] dark:text-[#A3A3A3]">/</span>
                    <span className="text-[#737373] dark:text-[#A3A3A3]">
                      {debtor.limit}
                    </span>
                  </div>
                </div>

                {/* Progress Bar Track (Full Width) */}
                <div className="w-full h-[6px] bg-[#F5F5F5] dark:bg-[#262626] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${debtor.usagePercent}%` }}
                  />
                </div>

                {/* Bottom: Aging Status & Action Button */}
                <div className="flex items-center justify-between pt-0.5">
                  <div className="flex items-center gap-[6px]">
                    <span className={`w-[7px] h-[7px] rounded-full ${barColor}`} />
                    <span
                      className={`text-[12px] font-sans font-medium ${
                        isDanger
                          ? "text-[#E7000B] dark:text-[#F87171]"
                          : isWarning
                          ? "text-[#B45309] dark:text-[#FBBF24]"
                          : "text-[#0D9488] dark:text-[#2DD4BF]"
                      }`}
                    >
                      {debtor.agingText}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="flex items-center gap-[3px] text-[12px] font-sans font-medium text-[#4F46E5] dark:text-[#818CF8] hover:underline cursor-pointer"
                  >
                    <span>{debtor.actionText}</span>
                    <ChevronRight className="w-[14px] h-[14px]" />
                  </button>
                </div>
              </div>

              {/* Desktop View (>= md) */}
              <div className="hidden md:flex md:flex-col md:gap-[7px]">
                {/* Line 1: Identity & Amounts */}
                <div className="w-full flex items-center justify-between gap-3">
                  <div className="flex items-center gap-[8px] min-w-0 flex-1">
                    <div className="w-[22px] h-[22px] rounded-full bg-[#F5F5F5] dark:bg-[#262626] flex items-center justify-center shrink-0">
                      <span className="text-[10px]/[normal] font-sans font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                        {debtor.initials}
                      </span>
                    </div>
                    <span className="text-[12.5px]/[normal] font-sans font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] truncate">
                      {debtor.name}
                    </span>
                    <span className="text-[11px]/[normal] text-[#737373] dark:text-[#A3A3A3] shrink-0">·</span>
                    <span className="text-[10.5px]/[normal] font-mono font-normal text-[#737373] dark:text-[#A3A3A3] shrink-0 whitespace-nowrap">
                      {debtor.code} · {debtor.terms}
                    </span>
                  </div>

                  <div className="flex items-center gap-[8px] shrink-0">
                    <div className="flex items-center gap-[4px] font-mono">
                      <span className="text-[11.5px]/[normal] font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                        {debtor.outstanding}
                      </span>
                      <span className="text-[10.5px]/[normal] text-[#737373] dark:text-[#A3A3A3]">/</span>
                      <span className="text-[11px]/[normal] font-normal text-[#737373] dark:text-[#A3A3A3]">
                        {debtor.limit}
                      </span>
                    </div>
                    <span
                      className={`text-[10.5px]/[normal] font-sans font-semibold p-[2px_6px] rounded-[6px] whitespace-nowrap ${badgeBg}`}
                    >
                      {debtor.usageBadge}
                    </span>
                  </div>
                </div>

                {/* Line 2: Progress Track & Aging Status */}
                <div className="w-full flex items-center gap-[16px]">
                  {/* Progress Bar Track */}
                  <div className="flex-1 h-[5px] bg-[#F5F5F5] dark:bg-[#262626] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${debtor.usagePercent}%` }}
                    />
                  </div>

                  {/* Aging and Action Button */}
                  <div className="w-[210px] shrink-0 flex items-center justify-between">
                    <div className="flex items-center gap-[5px]">
                      <span
                        className={`w-[5px] h-[5px] rounded-full ${barColor}`}
                      />
                      <span
                        className={`text-[10.5px]/[normal] font-sans font-medium whitespace-nowrap ${
                          isDanger
                            ? "text-[#E7000B] dark:text-[#F87171]"
                            : isWarning
                            ? "text-[#B45309] dark:text-[#FBBF24]"
                            : "text-[#0D9488] dark:text-[#2DD4BF]"
                        }`}
                      >
                        {debtor.agingText}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="flex items-center gap-[3px] text-[10.5px]/[normal] font-sans font-medium text-[#4F46E5] dark:text-[#818CF8] hover:underline cursor-pointer"
                    >
                      <span>{debtor.actionText}</span>
                      <ChevronRight className="w-[10px] h-[10px]" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

