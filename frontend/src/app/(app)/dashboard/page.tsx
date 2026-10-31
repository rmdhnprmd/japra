"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import {
  DashboardKpiRow,
  CashflowTrendPanel,
  TopDebtorsPanel,
  LowStockPanel,
  TopProductsPanel,
} from "@/components/dashboard";

export default function DashboardPage() {
  return (
    <div className="w-full flex flex-col gap-5 md:gap-[14px]">
      {/* 1. Page Header (Existing Component) */}
      <PageHeader
        title="Executive Dashboard"
        subtitle="Consolidated sales velocity, branch performance, and live financial position"
        dateRange="Sep 1 – Sep 30, 2026"
        primaryAction={{
          label: "Download summary",
          icon: Download,
          onClick: () => {
            console.log("Downloading summary...");
          },
        }}
      />

      {/* 2. KPI Metrics Row (5 Cards) */}
      <DashboardKpiRow />

      {/* 3. Main Grid (Left Column + Right Column) */}
      <div className="w-full flex flex-col xl:flex-row gap-5 md:gap-[14px] items-start">
        {/* Left Column (Cashflow Trend & Credit Utilization) */}
        <div className="flex-1 w-full min-w-0 flex flex-col gap-5 md:gap-[14px]">
          <CashflowTrendPanel />
          <TopDebtorsPanel />
        </div>

        {/* Right Column (Low Stock & Top Selling) */}
        <div className="w-full xl:w-[360px] 2xl:w-[380px] shrink-0 flex flex-col gap-5 md:gap-[14px]">
          <LowStockPanel />
          <TopProductsPanel />
        </div>
      </div>
    </div>
  );
}
