import { StatusTone } from "@/components/ui/status-dot-badge";

export interface InvoiceItem {
  name: string;
  quantity: number;
  unitPrice: number;
  total: string;
}

export interface InvoiceTimelineEvent {
  title: string;
  meta: string;
  tone: "destructive" | "success" | "neutral" | "info";
}

export interface Invoice {
  id: string;
  customerName: string;
  customerMeta: string;
  issuedDate: string;
  dueDate: string;
  totalAmount: string;
  outstandingBalance: string;
  status: "Overdue" | "Due" | "Paid" | "Draft" | "Partial";
  statusTone: StatusTone;
  ageing: string;
  items: InvoiceItem[];
  timeline: InvoiceTimelineEvent[];
}

export const MOCK_INVOICES: Invoice[] = [
  {
    id: "INV-2026-083",
    customerName: "Toko Berkah Mandiri",
    customerMeta: "Net 30 · Limit Rp 10M · Pak Hendra",
    issuedDate: "24 Oct 2026",
    dueDate: "31 Oct 2026",
    totalAmount: "Rp 3.100.000",
    outstandingBalance: "Rp 3.100.000",
    status: "Overdue",
    statusTone: "destructive",
    ageing: "7 days",
    items: [
      {
        name: "Brown Sugar Milk Coffee 1L",
        quantity: 10,
        unitPrice: 180000,
        total: "1,800,000",
      },
      {
        name: "Salted Caramel Syrup 750ml",
        quantity: 4,
        unitPrice: 325000,
        total: "1,300,000",
      },
    ],
    timeline: [
      {
        title: "Past due date by 7 days",
        meta: "31 Oct 2026 · Automated trigger",
        tone: "destructive",
      },
      {
        title: "WhatsApp reminder delivered",
        meta: "28 Oct 2026 · Bot notification",
        tone: "neutral",
      },
      {
        title: "Invoice issued & approved",
        meta: "24 Oct 2026 · Staff #04",
        tone: "neutral",
      },
    ],
  },
  {
    id: "INV-2026-082",
    customerName: "CV Sumber Rezeki",
    customerMeta: "Net 14 · Limit Rp 15M · Bu Dewi",
    issuedDate: "23 Oct 2026",
    dueDate: "06 Nov 2026",
    totalAmount: "Rp 8.250.000",
    outstandingBalance: "Rp 8.250.000",
    status: "Due",
    statusTone: "warning",
    ageing: "13 days",
    items: [
      {
        name: "Espresso Roast Beans 1kg",
        quantity: 25,
        unitPrice: 220000,
        total: "5,500,000",
      },
      {
        name: "Vanilla Syrup 750ml",
        quantity: 10,
        unitPrice: 275000,
        total: "2,750,000",
      },
    ],
    timeline: [
      {
        title: "Upcoming due date in 13 days",
        meta: "23 Oct 2026 · System schedule",
        tone: "neutral",
      },
      {
        title: "Invoice issued & approved",
        meta: "23 Oct 2026 · Staff #02",
        tone: "neutral",
      },
    ],
  },
  {
    id: "INV-2026-081",
    customerName: "PT Mega Lestari",
    customerMeta: "Net 30 · Limit Rp 25M · Pak Budi",
    issuedDate: "22 Oct 2026",
    dueDate: "22 Nov 2026",
    totalAmount: "Rp 14.500.000",
    outstandingBalance: "Rp 0",
    status: "Paid",
    statusTone: "success",
    ageing: "—",
    items: [
      {
        name: "Commercial Grinder Hopper",
        quantity: 2,
        unitPrice: 4500000,
        total: "9,000,000",
      },
      {
        name: "Specialty Arabica Blend 5kg",
        quantity: 5,
        unitPrice: 1100000,
        total: "5,500,000",
      },
    ],
    timeline: [
      {
        title: "Payment settled via BCA Transfer",
        meta: "23 Oct 2026 · Finance Lead",
        tone: "success",
      },
      {
        title: "Invoice issued & approved",
        meta: "22 Oct 2026 · Staff #01",
        tone: "neutral",
      },
    ],
  },
  {
    id: "INV-2026-080",
    customerName: "Aneka Kopi Nusantara",
    customerMeta: "COD · Limit Rp 5M · Mas Fajar",
    issuedDate: "21 Oct 2026",
    dueDate: "05 Nov 2026",
    totalAmount: "Rp 2.750.000",
    outstandingBalance: "Rp 2.750.000",
    status: "Draft",
    statusTone: "neutral",
    ageing: "—",
    items: [
      {
        name: "Matcha Powder Ceremonial 500g",
        quantity: 5,
        unitPrice: 550000,
        total: "2,750,000",
      },
    ],
    timeline: [
      {
        title: "Draft created, awaiting review",
        meta: "21 Oct 2026 · Staff #03",
        tone: "neutral",
      },
    ],
  },
  {
    id: "INV-2026-079",
    customerName: "Berlian Retail Group",
    customerMeta: "Net 14 · Limit Rp 20M · Ibu Rina",
    issuedDate: "18 Oct 2026",
    dueDate: "01 Nov 2026",
    totalAmount: "Rp 6.900.000",
    outstandingBalance: "Rp 3.450.000",
    status: "Partial",
    statusTone: "warning",
    ageing: "8 days",
    items: [
      {
        name: "Oat Milk Barista Edition 1L",
        quantity: 30,
        unitPrice: 120000,
        total: "3,600,000",
      },
      {
        name: "Hazelnut Syrup 750ml",
        quantity: 12,
        unitPrice: 275000,
        total: "3,300,000",
      },
    ],
    timeline: [
      {
        title: "Partial payment Rp 3.450.000 received",
        meta: "25 Oct 2026 · Mandiri VA",
        tone: "info",
      },
      {
        title: "Invoice issued & approved",
        meta: "18 Oct 2026 · Staff #02",
        tone: "neutral",
      },
    ],
  },
  {
    id: "INV-2026-078",
    customerName: "PT Sinar Abadi",
    customerMeta: "Net 14 · Limit Rp 10M · Pak Chandra",
    issuedDate: "15 Oct 2026",
    dueDate: "29 Oct 2026",
    totalAmount: "Rp 4.250.000",
    outstandingBalance: "Rp 0",
    status: "Paid",
    statusTone: "success",
    ageing: "—",
    items: [
      {
        name: "Paper Cup Double Wall 12oz",
        quantity: 500,
        unitPrice: 5000,
        total: "2,500,000",
      },
      {
        name: "Paper Straw Eco 1000pcs",
        quantity: 5,
        unitPrice: 350000,
        total: "1,750,000",
      },
    ],
    timeline: [
      {
        title: "Payment received in full",
        meta: "27 Oct 2026 · QRIS",
        tone: "success",
      },
      {
        title: "Invoice issued",
        meta: "15 Oct 2026 · Staff #04",
        tone: "neutral",
      },
    ],
  },
  {
    id: "INV-2026-077",
    customerName: "Kedai Kopi Senja",
    customerMeta: "Net 14 · Limit Rp 8M · Mas Bayu",
    issuedDate: "12 Oct 2026",
    dueDate: "26 Oct 2026",
    totalAmount: "Rp 1.850.000",
    outstandingBalance: "Rp 0",
    status: "Paid",
    statusTone: "success",
    ageing: "—",
    items: [
      {
        name: "House Blend Robusta 1kg",
        quantity: 10,
        unitPrice: 110000,
        total: "1,100,000",
      },
      {
        name: "Caramel Drizzle Sauce 1L",
        quantity: 3,
        unitPrice: 250000,
        total: "750,000",
      },
    ],
    timeline: [
      {
        title: "Payment settled via BCA Transfer",
        meta: "24 Oct 2026 · Finance Lead",
        tone: "success",
      },
    ],
  },
  {
    id: "INV-2026-076",
    customerName: "UD Makmur Jaya",
    customerMeta: "Net 14 · Limit Rp 12M · Pak Joko",
    issuedDate: "09 Oct 2026",
    dueDate: "23 Oct 2026",
    totalAmount: "Rp 5.600.000",
    outstandingBalance: "Rp 5.600.000",
    status: "Overdue",
    statusTone: "destructive",
    ageing: "1 day",
    items: [
      {
        name: "Single Origin Aceh Gayo 1kg",
        quantity: 15,
        unitPrice: 240000,
        total: "3,600,000",
      },
      {
        name: "Torani Puremade Syrup",
        quantity: 8,
        unitPrice: 250000,
        total: "2,000,000",
      },
    ],
    timeline: [
      {
        title: "Overdue alert generated",
        meta: "24 Oct 2026 · Automated trigger",
        tone: "destructive",
      },
    ],
  },
  {
    id: "INV-2026-075",
    customerName: "CV Bintang Timur",
    customerMeta: "Net 45 · Limit Rp 18M · Bu Santi",
    issuedDate: "05 Oct 2026",
    dueDate: "19 Nov 2026",
    totalAmount: "Rp 9.450.000",
    outstandingBalance: "Rp 9.450.000",
    status: "Due",
    statusTone: "warning",
    ageing: "21 days",
    items: [
      {
        name: "Filter Paper Cone V60 1000pcs",
        quantity: 10,
        unitPrice: 420000,
        total: "4,200,000",
      },
      {
        name: "Flavored Tea Concentrate 2L",
        quantity: 7,
        unitPrice: 750000,
        total: "5,250,000",
      },
    ],
    timeline: [
      {
        title: "Invoice issued & approved",
        meta: "05 Oct 2026 · Staff #01",
        tone: "neutral",
      },
    ],
  },
  {
    id: "INV-2026-074",
    customerName: "RM Padang Minang Raya",
    customerMeta: "Net 14 · Limit Rp 6M · Uda Rizal",
    issuedDate: "02 Oct 2026",
    dueDate: "16 Oct 2026",
    totalAmount: "Rp 3.800.000",
    outstandingBalance: "Rp 0",
    status: "Paid",
    statusTone: "success",
    ageing: "—",
    items: [
      {
        name: "Black Tea BOP1 5kg",
        quantity: 4,
        unitPrice: 600000,
        total: "2,400,000",
      },
      {
        name: "Sweet Condensed Milk 1kg",
        quantity: 20,
        unitPrice: 70000,
        total: "1,400,000",
      },
    ],
    timeline: [
      {
        title: "Payment received in full via Cashier POS",
        meta: "15 Oct 2026 · Cashier 1",
        tone: "success",
      },
    ],
  },
];

