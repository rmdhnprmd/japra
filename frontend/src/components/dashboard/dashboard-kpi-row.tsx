"use client";

import * as React from "react";
import {
  TrendingUp,
  Info,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";

interface KpiItem {
  id: string;
  label: string;
  value: string;
  trendText: string;
  contextText?: string;
  trendType: "up" | "down" | "neutral";
  variant?: "mint" | "red" | "default";
  hintIcon?: React.ReactNode;
}

const KPI_DATA: KpiItem[] = [
  {
    id: "gross-revenue",
    label: "GROSS REVENUE",
    value: "Rp 164.200.000",
    trendText: "+14.8%",
    contextText: "vs yesterday",
    trendType: "up",
    variant: "mint",
    hintIcon: <TrendingUp className="w-[14px] h-[14px] text-[#737373] dark:text-[#A3A3A3]" />,
  },
  {
    id: "net-profit",
    label: "EST. NET PROFIT",
    value: "Rp 2.960.000",
    trendText: "35.1%",
    contextText: "margin",
    trendType: "up",
    variant: "default",
    hintIcon: <Info className="w-[14px] h-[14px] text-[#737373] dark:text-[#A3A3A3]" />,
  },
  {
    id: "cash-balance",
    label: "CASH BALANCE",
    value: "Rp 142.850.000",
    trendText: "+12.4%",
    contextText: "vs last month",
    trendType: "up",
    variant: "default",
    hintIcon: <Info className="w-[14px] h-[14px] text-[#737373] dark:text-[#A3A3A3]" />,
  },
  {
    id: "open-receivables",
    label: "OPEN RECEIVABLES",
    value: "Rp 28.600.000",
    trendText: "-4.2%",
    contextText: "14 invoices",
    trendType: "down",
    variant: "default",
    hintIcon: <Info className="w-[14px] h-[14px] text-[#737373] dark:text-[#A3A3A3]" />,
  },
  {
    id: "low-stock-alert",
    label: "LOW STOCK ITEMS",
    value: "3 SKUs",
    trendText: "2 out of stock",
    trendType: "neutral",
    variant: "red",
    hintIcon: <AlertTriangle className="w-[14px] h-[14px] text-[#E7000B]" />,
  },
];

export function DashboardKpiRow() {
  return (
    <div className="w-full grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-3.5 md:gap-[11px]">
      {KPI_DATA.map((kpi, idx) => {
        const isMint = kpi.variant === "mint";
        const isRed = kpi.variant === "red";
        const isHero = idx === 0;

        return (
          <div
            key={kpi.id}
            className={`group relative overflow-hidden cursor-pointer select-none p-3 sm:p-4 md:p-[16px] rounded-[12px] sm:rounded-[14px] flex flex-col justify-between items-start transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1.5 hover:scale-[1.02] active:scale-[0.98] active:translate-y-0 active:duration-100 motion-reduce:hover:transform-none motion-reduce:transition-none ${
              isHero
                ? "col-span-2 min-h-[110px] sm:min-h-[124px] md:col-span-1 md:h-[132px]"
                : "col-span-1 min-h-[110px] sm:min-h-[124px] md:h-[132px]"
            } ${
              isMint
                ? "bg-[#ECFDF5] dark:bg-[#0D9488]/10 border border-[#E5E5E5] dark:border-[#0D9488]/30 shadow-xs hover:border-[#0D9488]/50 hover:shadow-lg hover:shadow-[#0D9488]/15 dark:hover:border-[#0D9488]/60"
                : isRed
                ? "bg-[#FEF2F2] dark:bg-[#E7000B]/10 border border-[#E5E5E5] dark:border-[#E7000B]/30 shadow-xs hover:border-[#E7000B]/50 hover:shadow-lg hover:shadow-[#E7000B]/15 dark:hover:border-[#E7000B]/60"
                : "bg-background border border-[#E5E5E5] dark:border-[#262626] shadow-xs hover:border-[#D4D4D4] dark:hover:border-[#404040] hover:shadow-lg hover:shadow-black/5 dark:hover:shadow-black/20"
            }`}
          >
            {/* Ambient Playful Light Glow */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-all duration-500 ease-out group-hover:scale-125 motion-reduce:hidden ${
                isMint
                  ? "bg-[#0D9488]/20 dark:bg-[#0D9488]/30"
                  : isRed
                  ? "bg-[#E7000B]/15 dark:bg-[#E7000B]/25"
                  : "bg-neutral-400/15 dark:bg-neutral-200/10"
              }`}
            />

            {/* Head */}
            <div className="w-full flex items-center justify-between gap-[6px] relative z-10">
              <span
                className={`text-[10px]/[12px] sm:text-[10.5px]/[13px] md:text-[10px]/[12px] font-sans font-semibold tracking-[0.5px] md:tracking-[0.6px] uppercase transition-colors duration-200 ${
                  isRed
                    ? "text-[#E7000B] dark:text-[#F87171]"
                    : "text-[#737373] dark:text-[#A3A3A3] group-hover:text-[#525252] dark:group-hover:text-[#D4D4D4]"
                }`}
              >
                {kpi.label}
              </span>
              <div className="[&_svg]:w-[14px] [&_svg]:h-[14px] md:[&_svg]:w-[12px] md:[&_svg]:h-[12px] p-1 -mr-1 -mt-1 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-125 group-hover:rotate-12 motion-reduce:group-hover:transform-none">
                {kpi.hintIcon}
              </div>
            </div>

            {/* Value */}
            <div
              className={`my-1 md:my-0 font-sans font-bold tracking-[-0.5px] text-[#0A0A0A] dark:text-[#FAFAFA] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0.5 motion-reduce:group-hover:transform-none relative z-10 ${
                isHero
                  ? "text-[21px]/[25px] sm:text-[24px]/[28px] md:text-[22px]/[25px]"
                  : "text-[16px]/[20px] sm:text-[18px]/[22px] md:text-[22px]/[25px]"
              }`}
            >
              {kpi.value}
            </div>

            {/* Foot */}
            <div className="w-full flex items-center gap-1.5 md:gap-[5px] flex-wrap relative z-10">
              {kpi.trendType === "up" && (
                <ArrowUpRight className="w-[14px] h-[14px] md:w-[12px] md:h-[12px] text-[#0D9488] shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:scale-110 motion-reduce:group-hover:transform-none" />
              )}
              {kpi.trendType === "down" && (
                <ArrowDownRight className="w-[14px] h-[14px] md:w-[12px] md:h-[12px] text-[#E7000B] shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-y-0.5 group-hover:translate-x-0.5 group-hover:scale-110 motion-reduce:group-hover:transform-none" />
              )}
              {kpi.trendType === "neutral" && (
                <ArrowRight className="w-[14px] h-[14px] md:w-[12px] md:h-[12px] text-[#E7000B] shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-1 group-hover:scale-110 motion-reduce:group-hover:transform-none" />
              )}

              <span
                className={`text-[11.5px]/[16px] md:text-[11px]/[17px] font-sans font-semibold transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-105 origin-left motion-reduce:group-hover:transform-none ${
                  kpi.trendType === "up"
                    ? "text-[#0D9488] dark:text-[#2DD4BF]"
                    : "text-[#E7000B] dark:text-[#F87171]"
                }`}
              >
                {kpi.trendText}
              </span>

              {kpi.contextText && (
                <span className="text-[11px]/[16px] md:text-[11px]/[17px] font-sans font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
                  {kpi.contextText}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

