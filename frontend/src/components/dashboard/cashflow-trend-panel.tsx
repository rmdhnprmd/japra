"use client";

import * as React from "react";

type RangeOption = "14D" | "30D" | "90D";

export function CashflowTrendPanel() {
  const [selectedRange, setSelectedRange] = React.useState<RangeOption>("30D");

  return (
    <div className="w-full h-full rounded-[14px] bg-background border border-[#E5E5E5] dark:border-[#262626] p-5 md:p-[20px] md:h-[300px] flex flex-col justify-between shadow-xs">
      {/* Header Area */}
      <div className="w-full flex flex-col gap-4 md:gap-[10px]">
        {/* Top Title & Controls */}
        <div className="w-full flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-[8px]">
            <h3 className="text-[14.5px] md:text-[14px]/[normal] font-sans font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
              Cashflow Trend
            </h3>
            <div className="flex items-center gap-[6px] md:gap-[5px] px-[9px] py-[3px] md:h-[22px] md:px-[8px] md:py-0 bg-[#ECFDF5] dark:bg-[#0D9488]/15 rounded-full">
              <span className="w-[7px] h-[7px] md:w-[6px] md:h-[6px] rounded-full bg-[#0D9488] animate-pulse" />
              <span className="text-[12px] md:text-[11px]/[normal] font-sans font-semibold text-[#0D9488] dark:text-[#2DD4BF] whitespace-nowrap">
                Live
              </span>
            </div>
          </div>

          {/* Segmented Range Control */}
          <div className="flex items-center gap-[2.5px] md:gap-[2px] p-[3px] md:h-[32px] bg-[#F5F5F5] dark:bg-[#262626] border border-[#E5E5E5] dark:border-[#333333] rounded-[9px] md:rounded-[8px]">
            {(["14D", "30D", "90D"] as RangeOption[]).map((range) => {
              const isActive = selectedRange === range;
              return (
                <button
                  key={range}
                  type="button"
                  onClick={() => setSelectedRange(range)}
                  className={`w-[52px] md:w-[54px] h-[28px] md:h-full flex items-center justify-center rounded-[7px] md:rounded-[6px] text-[11.5px] md:text-[11px]/[normal] font-mono transition-colors cursor-pointer ${
                    isActive
                      ? "bg-background text-[#0A0A0A] dark:text-[#FAFAFA] font-semibold shadow-2xs border border-[#E5E5E5] dark:border-[#404040]"
                      : "text-[#737373] dark:text-[#A3A3A3] font-medium hover:text-foreground"
                  }`}
                >
                  {range}
                </button>
              );
            })}
          </div>
        </div>

        {/* Aggregate Value Badges */}
        <div className="flex flex-wrap items-center gap-2.5 md:gap-[8px]">
          {/* Revenue */}
          <div className="flex items-center gap-[7px] md:gap-[5px] px-[9px] py-[4.5px] md:p-[3px_8px] bg-[#F5F5F5] dark:bg-[#262626] rounded-[7px] md:rounded-[6px]">
            <div className="w-[8px] h-[8px] md:w-[7px] md:h-[7px] rounded-full bg-[#F54A00] shrink-0" />
            <span className="text-[12px] md:text-[11px]/[normal] font-sans font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
              Revenue
            </span>
            <span className="hidden md:inline text-[9px]/[normal] font-mono font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
              --chart-1
            </span>
            <span className="text-[12.5px] md:text-[11.5px]/[normal] font-mono font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
              Rp 214.9M
            </span>
            <span className="text-[11px] md:text-[10px]/[normal] font-mono font-normal text-[#0D9488] dark:text-[#2DD4BF] whitespace-nowrap">
              +14.2%
            </span>
          </div>

          {/* Expenses */}
          <div className="flex items-center gap-[7px] md:gap-[5px] px-[9px] py-[4.5px] md:p-[3px_8px] bg-[#F5F5F5] dark:bg-[#262626] rounded-[7px] md:rounded-[6px]">
            <div className="w-[8px] h-[8px] md:w-[7px] md:h-[7px] rounded-full bg-[#009689] shrink-0" />
            <span className="text-[12px] md:text-[11px]/[normal] font-sans font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
              Expenses
            </span>
            <span className="hidden md:inline text-[9px]/[normal] font-mono font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
              --chart-2
            </span>
            <span className="text-[12.5px] md:text-[11.5px]/[normal] font-mono font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
              Rp 131.4M
            </span>
            <span className="text-[11px] md:text-[10px]/[normal] font-mono font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
              -3.1%
            </span>
          </div>

          {/* Net Cash */}
          <div className="flex items-center gap-[7px] md:gap-[5px] px-[9px] py-[4.5px] md:p-[3px_8px] bg-[#F5F5F5] dark:bg-[#262626] rounded-[7px] md:rounded-[6px]">
            <div className="w-[8px] h-[8px] md:w-[7px] md:h-[7px] rounded-full bg-[#104E64] dark:bg-[#38BDF8] shrink-0" />
            <span className="text-[12px] md:text-[11px]/[normal] font-sans font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
              Net Cash
            </span>
            <span className="hidden md:inline text-[9px]/[normal] font-mono font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
              --chart-3
            </span>
            <span className="text-[12.5px] md:text-[11.5px]/[normal] font-mono font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
              +Rp 83.5M
            </span>
            <span className="text-[11px] md:text-[10px]/[normal] font-mono font-normal text-[#0D9488] dark:text-[#2DD4BF] whitespace-nowrap">
              +22.8%
            </span>
          </div>
        </div>
      </div>

      {/* Plot Area */}
      <div className="w-full flex flex-col gap-[4px] mt-5 md:mt-0">
        <div className="w-full h-[158px] md:h-[154px] flex items-start gap-[6px]">
          {/* Y Axis */}
          <div className="w-[26px] h-[154px] md:h-[148px] shrink-0 flex flex-col justify-between items-end pt-[10px] pb-[20px] md:p-[10px_0px_20px_0px]">
            <span className="text-[8px]/[normal] font-mono font-normal text-[#737373] dark:text-[#A3A3A3]">80M</span>
            <span className="text-[8px]/[normal] font-mono font-normal text-[#737373] dark:text-[#A3A3A3]">66M</span>
            <span className="text-[8px]/[normal] font-mono font-normal text-[#737373] dark:text-[#A3A3A3]">52M</span>
            <span className="text-[8px]/[normal] font-mono font-normal text-[#737373] dark:text-[#A3A3A3]">38M</span>
            <span className="text-[8px]/[normal] font-mono font-normal text-[#737373] dark:text-[#A3A3A3]">25M</span>
          </div>

          {/* Plot Wrap */}
          <div className="flex-1 h-[154px] md:h-[148px] relative overflow-hidden">
            {/* Grid Lines */}
            <svg
              viewBox="0 0 708 128"
              preserveAspectRatio="none"
              className="w-full h-full absolute inset-0 z-0"
            >
              <line x1="0" y1="12" x2="708" y2="12" stroke="currentColor" strokeDasharray="3 3" className="text-[#E5E5E5] dark:text-[#2E2E2E]" strokeWidth="1" />
              <line x1="0" y1="36" x2="708" y2="36" stroke="currentColor" strokeDasharray="3 3" className="text-[#E5E5E5] dark:text-[#2E2E2E]" strokeWidth="1" />
              <line x1="0" y1="60" x2="708" y2="60" stroke="currentColor" strokeDasharray="3 3" className="text-[#E5E5E5] dark:text-[#2E2E2E]" strokeWidth="1" />
              <line x1="0" y1="84" x2="708" y2="84" stroke="currentColor" strokeDasharray="3 3" className="text-[#E5E5E5] dark:text-[#2E2E2E]" strokeWidth="1" />
              <line x1="0" y1="108" x2="708" y2="108" stroke="currentColor" strokeDasharray="3 3" className="text-[#E5E5E5] dark:text-[#2E2E2E]" strokeWidth="1" />
            </svg>

            {/* Revenue Gradient Area */}
            <svg
              viewBox="0 0 708 128"
              preserveAspectRatio="none"
              className="w-full h-full absolute inset-0 z-1"
            >
              <defs>
                <linearGradient id="revenue-area-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F54A00" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#F54A00" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path
                d="M0 42.1c4.9-2.6 14.6-15.5 24.4-12.9 9.8 2.6 14.7 25.7 24.4 25.7 9.8 0 14.7-21.8 24.4-25.7 9.8-3.9 14.7 6.4 24.5 6.4 9.7 0 14.6-5.1 24.4-6.4 9.7-1.3 14.6 0.7 24.4 0 9.7-0.6 14.6-3.9 24.4-3.2 9.8 0.6 14.6 6.4 24.4 6.4 9.8 0 14.7-5.4 24.4-6.4 9.8-1 14.7 1 24.4 1.6 9.8 0.6 14.7 1.6 24.5 1.6 9.7 0 14.6-1.6 24.4-1.6 9.7 0 14.6 2.3 24.4 1.6 9.7-0.6 14.6-8 24.4-4.8 9.8 3.2 14.6 20.6 24.4 20.9 9.8 0.3 14.7-15.4 24.4-19.3 9.8-3.9 14.7-0.7 24.4 0 9.8 0.6 14.7 0.6 24.4 3.2 9.8 2.6 14.7 9.7 24.5 9.7 9.7 0 14.6-6.8 24.4-9.7 9.7-2.9 14.6-4.8 24.4-4.8 9.8 0 14.6 2.2 24.4 4.8 9.8 2.6 14.7 6.1 24.4 8.1 9.8 1.9 14.7 1.6 24.4 1.6 9.8 0 14.7-1.3 24.4-1.6 9.8-0.4 14.7 0.3 24.5 0 9.7-0.4 14.6-1.7 24.4-1.7 9.7 0 14.6 1.3 24.4 1.7 9.8 0.3 19.5 0 24.4 0l0 68.7-708 0z"
                fill="url(#revenue-area-fill)"
              />
            </svg>

            {/* Revenue Line */}
            <svg
              viewBox="0 0 708 128"
              preserveAspectRatio="none"
              className="w-full h-full absolute inset-0 z-2"
            >
              <path
                d="M0 42.1c4.9-2.6 14.6-15.5 24.4-12.9 9.8 2.6 14.7 25.7 24.4 25.7 9.8 0 14.7-21.8 24.4-25.7 9.8-3.9 14.7 6.4 24.5 6.4 9.7 0 14.6-5.1 24.4-6.4 9.7-1.3 14.6 0.7 24.4 0 9.7-0.6 14.6-3.9 24.4-3.2 9.8 0.6 14.6 6.4 24.4 6.4 9.8 0 14.7-5.4 24.4-6.4 9.8-1 14.7 1 24.4 1.6 9.8 0.6 14.7 1.6 24.5 1.6 9.7 0 14.6-1.6 24.4-1.6 9.7 0 14.6 2.3 24.4 1.6 9.7-0.6 14.6-8 24.4-4.8 9.8 3.2 14.6 20.6 24.4 20.9 9.8 0.3 14.7-15.4 24.4-19.3 9.8-3.9 14.7-0.7 24.4 0 9.8 0.6 14.7 0.6 24.4 3.2 9.8 2.6 14.7 9.7 24.5 9.7 9.7 0 14.6-6.8 24.4-9.7 9.7-2.9 14.6-4.8 24.4-4.8 9.8 0 14.6 2.2 24.4 4.8 9.8 2.6 14.7 6.1 24.4 8.1 9.8 1.9 14.7 1.6 24.4 1.6 9.8 0 14.7-1.3 24.4-1.6 9.8-0.4 14.7 0.3 24.5 0 9.7-0.4 14.6-1.7 24.4-1.7 9.7 0 14.6 1.3 24.4 1.7 9.8 0.3 19.5 0 24.4 0"
                fill="none"
                stroke="#F54A00"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            {/* Expenses Line */}
            <svg
              viewBox="0 0 708 128"
              preserveAspectRatio="none"
              className="w-full h-full absolute inset-0 z-3"
            >
              <path
                d="M0 93.5c4.9-1.7 14.6-9.5 24.4-8.4 9.8 1.1 14.7 14 24.4 14 9.8 0 14.7-11.8 24.4-14 9.8-2.3 14.7 2.8 24.5 2.8 9.7 0 14.6-2.2 24.4-2.8 9.7-0.6 14.6-0.6 24.4 0 9.7 0.6 14.6 2.2 24.4 2.8 9.8 0.6 14.6 0 24.4 0 9.8 0 14.7 0.3 24.4 0 9.8-0.3 14.7-0.8 24.4-1.4 9.8-0.6 14.7-1.4 24.5-1.4 9.7 0 14.6 0.3 24.4 1.4 9.7 1.1 14.6 3.6 24.4 4.2 9.7 0.6 14.6-2.5 24.4-1.4 9.8 1.1 14.6 7.6 24.4 7 9.8-0.5 14.7-8.1 24.4-9.8 9.8-1.7 14.7 1.7 24.4 1.4 9.8-0.3 14.7-3.9 24.4-2.8 9.8 1.1 14.7 7.9 24.5 8.4 9.7 0.6 14.6-4.5 24.4-5.6 9.7-1.1 14.6 0.6 24.4 0 9.8-0.6 14.6-2.8 24.4-2.8 9.8 0 14.7 2 24.4 2.8 9.8 0.8 14.7 1.1 24.4 1.4 9.8 0.3 14.7-0.3 24.4 0 9.8 0.3 14.7 1.4 24.5 1.4 9.7 0 14.6-0.6 24.4-1.4 9.7-0.8 14.6-2 24.4-2.8 9.8-0.8 19.5-1.1 24.4-1.4"
                fill="none"
                stroke="#009689"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            {/* Net Line */}
            <svg
              viewBox="0 0 708 128"
              preserveAspectRatio="none"
              className="w-full h-full absolute inset-0 z-4"
            >
              <path
                d="M0 66c9.83333-1 19.66667-2 29.5-3 9.83333 2 19.66667 4 29.5 6 9.83333 1.33333 19.66667 2.66667 29.5 4 9.83333-1.66667 19.66667-3.33333 29.5-5 9.83333-2 19.66667-4 29.5-6 9.83333 0.66667 19.66667 1.33333 29.5 2 9.83333 2 19.66667 4 29.5 6 9.83333-1 19.66667-2 29.5-3 9.83333-1.33333 19.66667-2.66667 29.5-4 9.83333 0.66667 19.66667 1.33333 29.5 2 9.83333 2 19.66667 4 29.5 6 9.83333-0.66667 19.66667-1.33333 29.5-2 9.83333-1.66667 19.66667-3.33333 29.5-5 9.83333-0.66667 19.66667-1.33333 29.5-2 9.83333 1.33333 19.66667 2.66667 29.5 4 9.83333 2 19.66667 4 29.5 6 9.83333-0.66667 19.66667-1.33333 29.5-2 9.83333-1.66667 19.66667-3.33333 29.5-5 9.83333-0.66667 19.66667-1.33333 29.5-2 9.83333 1.33333 19.66667 2.66667 29.5 4 9.83333 1.33333 19.66667 2.66667 29.5 4 9.83333-1 19.66667-2 29.5-3 9.83333-1.33333 19.66667-2.66667 29.5-4 9.83333 0.66667 19.66667 1.33333 29.5 2"
                fill="none"
                stroke="#104E64"
                className="dark:stroke-[#38BDF8]"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            {/* Crosshair Guide Line at ~70% */}
            <div className="absolute left-[70%] top-0 bottom-0 w-[1px] bg-[#E5E5E5] dark:bg-[#333333] z-5" />

            {/* Active Points at Crosshair */}
            <div className="absolute left-[calc(70%-5px)] top-[24.2%] -translate-y-1/2 w-[10px] h-[10px] bg-[#F54A00] rounded-full border-2 border-background z-6" />
            <div className="absolute left-[calc(70%-4px)] top-[57.8%] -translate-y-1/2 w-[8px] h-[8px] bg-[#104E64] dark:bg-[#38BDF8] rounded-full border-2 border-background z-7" />
            <div className="absolute left-[calc(70%-3.5px)] top-[84.4%] -translate-y-1/2 w-[7px] h-[7px] bg-[#009689] rounded-full border-[1.5px] border-background z-8" />

            {/* Hover Tooltip Card (Positioned neatly near crosshair) */}
            <div className="hidden md:flex absolute right-[2%] top-[6px] w-[180px] p-[8px_10px] bg-background dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#333333] rounded-[8px] shadow-sm flex-col gap-[5px] z-10">
              <span className="text-[9.5px]/[normal] font-mono font-medium text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
                Sep 21, 2026 · Peak Day
              </span>
              <div className="w-full flex items-center justify-between text-[10.5px]/[normal]">
                <div className="flex items-center gap-[5px]">
                  <span className="w-[6px] h-[6px] rounded-full bg-[#F54A00]" />
                  <span className="text-[#0A0A0A] dark:text-[#FAFAFA]">Revenue</span>
                </div>
                <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                  Rp 8.450.000
                </span>
              </div>
              <div className="w-full flex items-center justify-between text-[10.5px]/[normal]">
                <div className="flex items-center gap-[5px]">
                  <span className="w-[6px] h-[6px] rounded-full bg-[#104E64] dark:bg-[#38BDF8]" />
                  <span className="text-[#737373] dark:text-[#A3A3A3]">Net Cash</span>
                </div>
                <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                  +Rp 4.330.000
                </span>
              </div>
              <div className="w-full flex items-center justify-between text-[10.5px]/[normal]">
                <div className="flex items-center gap-[5px]">
                  <span className="w-[6px] h-[6px] rounded-full bg-[#009689]" />
                  <span className="text-[#0A0A0A] dark:text-[#FAFAFA]">Expenses</span>
                </div>
                <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                  Rp 4.120.000
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* X Axis */}
        <div className="w-full h-[16px] flex justify-between items-center pl-[28px] md:pl-[32px] pr-[10px] md:pr-[14px] text-[8px]/[normal] font-mono text-[#737373] dark:text-[#A3A3A3]">
          <span>Sep 1</span>
          <span className="hidden md:inline">Sep 6</span>
          <span>Sep 11</span>
          <span className="hidden md:inline">Sep 16</span>
          <span className="font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">Sep 21</span>
          <span className="hidden md:inline">Sep 26</span>
          <span>Sep 30</span>
        </div>
      </div>
    </div>
  );
}

