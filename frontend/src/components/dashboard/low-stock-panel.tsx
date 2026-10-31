"use client";

import * as React from "react";
import { PackageX, PackageMinus, Plus } from "lucide-react";

interface LowStockItem {
  id: string;
  name: string;
  sku: string;
  reorderLevel: number;
  qtyLeft: number;
  ratioText: string;
  fillPercent: number;
  severity: "critical" | "warning";
}

const LOW_STOCK_DATA: LowStockItem[] = [
  {
    id: "item-1",
    name: "Green Jasmine Tea",
    sku: "TEA-02",
    reorderLevel: 5,
    qtyLeft: 4,
    ratioText: "80% min",
    fillPercent: 80,
    severity: "critical",
  },
  {
    id: "item-2",
    name: "Chocolate Cake",
    sku: "CAK-06",
    reorderLevel: 4,
    qtyLeft: 2,
    ratioText: "50% min",
    fillPercent: 50,
    severity: "critical",
  },
  {
    id: "item-3",
    name: "Butter Croissant",
    sku: "BAK-03",
    reorderLevel: 10,
    qtyLeft: 8,
    ratioText: "80% min",
    fillPercent: 80,
    severity: "warning",
  },
];

export function LowStockPanel() {
  return (
    <div className="w-full rounded-[14px] bg-background border border-[#E5E5E5] dark:border-[#262626] p-5 md:p-[24px] flex flex-col gap-5 md:gap-[16px] shadow-xs">
      {/* Head */}
      <div className="w-full flex items-center justify-between">
        <div className="flex flex-col gap-[2px]">
          <h3 className="text-[15px] md:text-[14px]/[18px] font-sans font-semibold tracking-[-0.3px] text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
            Low Stock Alerts
          </h3>
          <p className="text-[13px] md:text-[12px]/[17px] font-sans font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
            Reorder before weekend rush
          </p>
        </div>
        <div className="flex items-center gap-[6px] md:gap-[5px] px-[9px] py-[3.5px] md:h-[22px] md:p-[0px_8px] bg-[#FEF2F2] dark:bg-[#E7000B]/15 rounded-full">
          <span className="w-[7px] h-[7px] md:w-[6px] md:h-[6px] rounded-full bg-[#E7000B]" />
          <span className="text-[12px] md:text-[11px]/[normal] font-sans font-semibold text-[#E7000B] dark:text-[#F87171] whitespace-nowrap">
            3 SKUs
          </span>
        </div>
      </div>

      {/* Items */}
      <div className="w-full flex flex-col gap-4 md:gap-[12px]">
        {LOW_STOCK_DATA.map((item) => {
          const isCritical = item.severity === "critical";

          return (
            <div key={item.id} className="w-full flex flex-col gap-[8px]">
              <div className="w-full flex items-center gap-[10px]">
                {/* Icon Box */}
                <div
                  className={`w-[32px] h-[32px] md:w-[28px] md:h-[28px] rounded-[9px] md:rounded-[8px] flex items-center justify-center shrink-0 ${
                    isCritical
                      ? "bg-[#FEF2F2] dark:bg-[#E7000B]/15 text-[#E7000B] dark:text-[#F87171]"
                      : "bg-[#FFFBEB] dark:bg-[#B45309]/15 text-[#A16207] dark:text-[#FBBF24]"
                  }`}
                >
                  {isCritical ? (
                    <PackageX className="w-[16px] h-[16px] md:w-[14px] md:h-[14px]" />
                  ) : (
                    <PackageMinus className="w-[16px] h-[16px] md:w-[14px] md:h-[14px]" />
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0 flex flex-col gap-[1.5px]">
                  <span className="text-[13.5px]/[17px] md:text-[12.5px]/[16px] font-sans font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] truncate">
                    {item.name}
                  </span>
                  <span className="text-[11px]/[14px] md:text-[10px]/[12px] font-mono font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
                    {item.sku} · Reorder at {item.reorderLevel}
                  </span>
                </div>

                {/* Qty Box */}
                <div className="shrink-0 flex flex-col items-end gap-[1.5px]">
                  <span
                    className={`text-[12px]/[15px] md:text-[11px]/[14px] font-mono font-semibold whitespace-nowrap ${
                      isCritical
                        ? "text-[#E7000B] dark:text-[#F87171]"
                        : "text-[#A16207] dark:text-[#FBBF24]"
                    }`}
                  >
                    {item.qtyLeft} left
                  </span>
                  <span className="text-[11px]/[14px] md:text-[10px]/[12px] font-mono font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
                    {item.ratioText}
                  </span>
                </div>
              </div>

              {/* Progress Track */}
              <div className="w-full h-[5px] md:h-[4px] bg-[#E5E5E5] dark:bg-[#262626] rounded-[4px] overflow-hidden">
                <div
                  className={`h-full rounded-[4px] transition-all ${
                    isCritical ? "bg-[#E7000B]" : "bg-[#A16207]"
                  }`}
                  style={{ width: `${item.fillPercent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* CTA Button */}
      <button
        type="button"
        className="w-full h-[36px] md:h-[32px] px-[16px] md:p-[0px_14px] rounded-[8px] flex items-center justify-center gap-[7px] md:gap-[8px] bg-background border border-[#E5E5E5] dark:border-[#333333] hover:bg-[#F5F5F5] dark:hover:bg-[#262626] transition-colors cursor-pointer text-[#0A0A0A] dark:text-[#FAFAFA] text-[13.5px] md:text-[13px]/[normal] font-sans font-medium"
      >
        <Plus className="w-[15px] h-[15px] md:w-[13px] md:h-[13px]" />
        <span>Create Purchase Order</span>
      </button>
    </div>
  );
}

