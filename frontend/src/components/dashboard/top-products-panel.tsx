"use client";

import * as React from "react";

interface TopProduct {
  rank: number;
  name: string;
  sku: string;
  soldCount: number;
  revenue: string;
  sharePercent: number;
}

const TOP_PRODUCTS_DATA: TopProduct[] = [
  {
    rank: 1,
    name: "Espresso Blend 1kg",
    sku: "COF-01",
    soldCount: 140,
    revenue: "Rp 3.500.000",
    sharePercent: 43.4,
  },
  {
    rank: 2,
    name: "Chocolate Cake",
    sku: "CAK-06",
    soldCount: 66,
    revenue: "Rp 1.980.000",
    sharePercent: 24.6,
  },
  {
    rank: 3,
    name: "Tuna Sandwich",
    sku: "SND-05",
    soldCount: 38,
    revenue: "Rp 1.520.000",
    sharePercent: 18.9,
  },
  {
    rank: 4,
    name: "Mineral Water 600ml",
    sku: "BOT-04",
    soldCount: 64,
    revenue: "Rp 640.000",
    sharePercent: 7.9,
  },
  {
    rank: 5,
    name: "Chicken Dimsum",
    sku: "BOT-06",
    soldCount: 30,
    revenue: "Rp 1.200.000",
    sharePercent: 5.2,
  },
];

export function TopProductsPanel() {
  return (
    <div className="w-full rounded-[14px] bg-background border border-[#E5E5E5] dark:border-[#262626] p-5 md:p-[24px] flex flex-col gap-5 md:gap-[12px] shadow-xs">
      {/* Head */}
      <div className="w-full flex flex-col gap-[2px] md:gap-[3px]">
        <h3 className="text-[14.5px] md:text-[13.5px]/[18px] font-sans font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
          Top Selling Today
        </h3>
        <p className="text-[12px] md:text-[11px]/[14px] font-sans font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
          By revenue contribution
        </p>
      </div>

      {/* List */}
      <div className="w-full flex flex-col gap-3.5 md:gap-[8px]">
        {TOP_PRODUCTS_DATA.slice(0, 5).map((product) => {
          const isRankOne = product.rank === 1;

          return (
            <div key={product.rank} className="w-full flex flex-col gap-[7px] md:gap-[8px]">
              <div className="w-full flex items-center gap-[10px]">
                {/* Rank Badge */}
                <div
                  className={`w-[24px] h-[24px] md:w-[20px] md:h-[20px] rounded-[7px] md:rounded-[6px] flex items-center justify-center shrink-0 ${
                    isRankOne
                      ? "bg-[#171717] dark:bg-[#E5E5E5] text-[#FAFAFA] dark:text-[#171717]"
                      : "bg-[#F5F5F5] dark:bg-[#262626] text-[#737373] dark:text-[#A3A3A3]"
                  }`}
                >
                  <span className="text-[11px] md:text-[10px]/[10px] font-mono font-semibold">
                    {product.rank}
                  </span>
                </div>

                {/* Product Info */}
                <div className="flex-1 min-w-0 flex flex-col gap-[1.5px]">
                  <span className="text-[13px]/[17px] md:text-[12px]/[15px] font-sans font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] truncate">
                    {product.name}
                  </span>
                  <span className="text-[11px]/[14px] md:text-[10px]/[12px] font-mono font-normal text-[#737373] dark:text-[#A3A3A3] whitespace-nowrap">
                    {product.sku} · {product.soldCount} sold
                  </span>
                </div>

                {/* Revenue and Share */}
                <div className="shrink-0 flex flex-col items-end gap-[1.5px]">
                  <span className="text-[12px]/[16px] md:text-[11px]/[14px] font-mono font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] text-right whitespace-nowrap">
                    {product.revenue}
                  </span>
                  <span className="text-[11px]/[14px] md:text-[10px]/[12px] font-mono font-normal text-[#737373] dark:text-[#A3A3A3] text-right whitespace-nowrap">
                    {product.sharePercent}%
                  </span>
                </div>
              </div>

              {/* Progress Track */}
              <div className="w-full h-[5px] md:h-[4px] bg-[#F5F5F5] dark:bg-[#262626] rounded-[4px] overflow-hidden">
                <div
                  className={`h-full rounded-[4px] transition-all ${
                    isRankOne
                      ? "bg-[#171717] dark:bg-[#E5E5E5]"
                      : "bg-[#171717]/45 dark:bg-[#E5E5E5]/45"
                  }`}
                  style={{ width: `${product.sharePercent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

