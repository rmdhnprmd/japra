import type { SocialProof } from "./types";

/**
 * §3.7.1 Social proof — static dummy testimonials for the landing marquee.
 * Every quote is ≤ 220 characters and focused on business outcomes per PRD 11 §3.7.1.
 */
export const SOCIAL_PROOF: SocialProof = {
  title: "Trusted by multi-branch operators.",
  intro:
    "See how retail, F&B, and distribution teams replace late-night spreadsheet reconciliations with one unified ledger.",
  logos: [],
  testimonials: [
    {
      name: "Nadira Kusuma",
      role: "Head of Finance",
      company: "Kopi Tujuh Ruang · 18 outlets",
      quote:
        "Closing the books across 18 coffee shops used to take six days of matching CSVs. Now every POS sale posts straight into a balanced ledger.",
      tint: "lavender",
    },
    {
      name: "Rendra Pratama",
      role: "Director of Operations",
      company: "Apotek Sehat Mandiri · 11 branches",
      quote:
        "Our regional pharmacies often lose signal. With 72-hour offline POS, queues stay fast and journals sync automatically once internet returns.",
      tint: "mint",
    },
    {
      name: "Siti Rahmawati",
      role: "VP of Supply Chain",
      company: "Surya Bangunan Nusantara",
      quote:
        "PSAK 202 moving-average COGS used to break whenever stores sold ahead of warehouse receipts. JapraERP keeps inter-branch stock and margins clean.",
      tint: "peach",
    },
    {
      name: "Daniel Wijaya",
      role: "Founder & CEO",
      company: "Bistro Loka Group · 9 kitchens",
      quote:
        "I used to wait until the 5th of next month to see branch gross margin. Now by 9 PM I can review live P&L and COGS for every outlet.",
      tint: "sky",
    },
    {
      name: "Maya Anggraini",
      role: "Internal Audit Lead",
      company: "Prima Retailindo",
      quote:
        "The 24 separation-of-duties rules closed the exact procurement gaps auditors flagged—no manager can raise a PO, receive stock, and approve payout.",
      tint: "lavender",
    },
    {
      name: "Hendra Gunawan",
      role: "Head of IT & Systems",
      company: "Karya Logistik Timur · 24 depots",
      quote:
        "Strict per-company data isolation satisfies our compliance team, while cashiers run through peak hours with zero duplicate billing.",
      tint: "mint",
    },
    {
      name: "Clarissa Tanoto",
      role: "Finance Controller",
      company: "Optik Lensa Jaya · 14 stores",
      quote:
        "Automated 3-way matching across purchase orders, goods receipts, and vendor bills cut invoice discrepancies to zero. Tax export takes one click.",
      tint: "peach",
    },
    {
      name: "Bagus Santoso",
      role: "Co-Founder",
      company: "Roti Hangat Artisan · 7 bakeries",
      quote:
        "Training a new cashier takes fifteen minutes. Shift open, barcode checkout, and end-of-day cash count flow into accounting without manual entries.",
      tint: "sky",
    },
    {
      name: "Putri Maharani",
      role: "Chief Operating Officer",
      company: "GrocerMart Fresh · 15 supermarkets",
      quote:
        "Real-time stock locking ended overselling between online orders and store counters. Every branch manager now works from the same inventory count.",
      tint: "lavender",
    },
  ],
};

