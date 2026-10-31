"use client";

import { Plus, Download, FileText, ArrowUpRight, ArrowDownRight, Clock } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";

export default function FinancePage() {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Finance & Invoices"
        subtitle="Manajemen penagihan piutang, pelunasan hutang vendor, dan arus kas keuangan"
        dateRange="Sep 1 – Sep 30, 2026"
        primaryAction={{
          label: "Buat Invoice Baru",
          icon: Plus,
        }}
      />

      {/* Finance Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-[10px] bg-card border border-border flex flex-col gap-2 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-[12px] font-sans font-medium">Piutang Belum Tertagih</span>
            <ArrowUpRight className="w-4 h-4 text-amber-500" />
          </div>
          <span className="text-2xl font-bold font-sans tracking-tight">
            Rp 42.150.000
          </span>
          <span className="text-[11px] font-sans text-muted-foreground">
            8 invoice menunggu pembayaran
          </span>
        </div>

        <div className="p-5 rounded-[10px] bg-card border border-border flex flex-col gap-2 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-[12px] font-sans font-medium">Hutang Vendor (AP)</span>
            <ArrowDownRight className="w-4 h-4 text-rose-500" />
          </div>
          <span className="text-2xl font-bold font-sans tracking-tight">
            Rp 18.300.000
          </span>
          <span className="text-[11px] font-sans text-muted-foreground">
            Jatuh tempo dalam 14 hari
          </span>
        </div>

        <div className="p-5 rounded-[10px] bg-card border border-border flex flex-col gap-2 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-[12px] font-sans font-medium">Kas & Bank Tersedia</span>
            <Clock className="w-4 h-4 text-emerald-500" />
          </div>
          <span className="text-2xl font-bold font-sans tracking-tight">
            Rp 85.600.000
          </span>
          <span className="text-[11px] font-sans text-emerald-600 dark:text-emerald-400">
            Rekening operasional BCA & Mandiri
          </span>
        </div>
      </div>

      {/* Invoices List Placeholder / Table Area */}
      <div className="rounded-[10px] border border-border bg-card overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Daftar Invoice Terkini</h3>
            <p className="text-xs text-muted-foreground">Status pembayaran dan jatuh tempo penagihan</p>
          </div>
          <button
            type="button"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border rounded-md hover:bg-muted transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>

        <div className="p-8 text-center flex flex-col items-center justify-center text-muted-foreground min-h-[240px]">
          <FileText className="w-8 h-8 mb-2 text-muted-foreground/50" />
          <p className="text-xs font-medium text-foreground">Data tabel invoice siap diintegrasikan</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Komponen data table dengan pagination dan filter status pembayaran akan ditampilkan di sini.
          </p>
        </div>
      </div>
    </div>
  );
}

