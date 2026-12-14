import type { DocsLocale } from "./types";

export interface DocsUiCopy {
  shell: {
    skipToMain: string;
  };
  toggle: {
    ariaLabel: string;
    englishLabel: string;
    indonesianLabel: string;
  };
  hub: {
    title: string;
    description: string;
    code: string;
    categoryLabel: string;
    onboardingEyebrow: string;
    onboardingTitle: string;
    onboardingDescription: string;
    startGuideCta: string;
    crossRoleCta: string;
    faqCta: string;
  };
  header: {
    utilityLabel: string;
    breadcrumbAria: string;
    breadcrumbsRoot: string;
    backLabel: string;
    defaultBackLabel: string;
    chapterLabel: string;
    categoryLabel: string;
    appLabel: string;
    planLabel: string;
    comparePlansCta: string;
    readTimeLabel: string;
    minUnit: string;
  };
  search: {
    label: string;
    placeholder: string;
    clearAria: string;
    quickTopicsLabel: string;
    noResultsPrefix: string;
    resetButton: string;
    footerBefore: string;
    footerMiddle: string;
    footerAfter: string;
  };
  roleGrid: {
    spotlightHeading: string;
    spotlightEyebrow: string;
    openGuide: string;
    directoryHeading: string;
    directorySubtitle: string;
    filterAria: string;
    allRolesLabel: string;
    rolePrefix: string;
    readCta: string;
    minUnit: string;
  };
  matrix: {
    heading: string;
    subtitle: string;
    legendOperational: string;
    legendApproval: string;
    legendReadBadge: string;
    legendReadLabel: string;
    legendPlansHeading: string;
    noAccessAria: string;
    fullAccessAria: string;
  };
  planOverview: {
    heading: string;
    subtitle: string;
    trialBadge: string;
    trialText: string;
    quotaLabel: string;
    comparePricingCta: string;
  };
  sidebar: {
    navAria: string;
    overviewLink: string;
    groupFoundation: string;
    groupRoles: string;
    mobileEyebrow: string;
    mobileFallback: string;
  };
  toc: {
    inlineTitle: string;
    railTitle: string;
    railAria: string;
  };
  pagination: {
    navAria: string;
    prevPrefix: string;
    nextPrefix: string;
    mainIndexEyebrow: string;
    mainIndexTitle: string;
    finishedEyebrow: string;
    finishedTitle: string;
  };
  flowDiagram: {
    title: string;
    mainStepsUnit: string;
    specialPathsUnit: string;
    nextFallback: string;
    escalationHeading: string;
    specialConditionFallback: string;
  };
}

export const DOCS_COPY: Record<DocsLocale, DocsUiCopy> = {
  en: {
    shell: {
      skipToMain: "Skip to main content",
    },
    toggle: {
      ariaLabel: "Documentation language",
      englishLabel: "EN",
      indonesianLabel: "ID",
    },
    hub: {
      title: "JapraERP User Guide",
      description:
        "End-to-end operational guides for new Trial users and active branch teams. Pick your role chapter to learn daily workflows, permission limits, and quick fixes.",
      code: "13 GUIDES",
      categoryLabel: "Public Documentation",
      onboardingEyebrow: "New to JapraERP?",
      onboardingTitle: "Start with Registration, Trial, & Setup",
      onboardingDescription:
        "Follow the startup sequence: create your company workspace, finish the onboarding wizard, invite branch staff, and test POS transactions.",
      startGuideCta: "00 · Getting Started",
      crossRoleCta: "Cross-Role Workflows",
      faqCta: "Troubleshooting FAQ",
    },
    header: {
      utilityLabel: "DOCS // BILINGUAL",
      breadcrumbAria: "Guide breadcrumb",
      breadcrumbsRoot: "Docs",
      backLabel: "All Guides",
      defaultBackLabel: "Back to Docs Hub",
      chapterLabel: "Chapter",
      categoryLabel: "Category",
      appLabel: "App",
      planLabel: "Plan",
      comparePlansCta: "Compare Plans",
      readTimeLabel: "Read Time",
      minUnit: "min",
    },
    search: {
      label: "Search Guides, Roles, or Issues",
      placeholder: "Try: pos offline, 3-way match, payroll, pin...",
      clearAria: "Clear search query",
      quickTopicsLabel: "Quick topics:",
      noResultsPrefix: "No guides matched",
      resetButton: "Reset search",
      footerBefore: "Covers 10 operational roles (",
      footerMiddle: " & ",
      footerAfter:
        "), trial setup, cross-team handoff maps, and common troubleshooting FAQs.",
    },
    roleGrid: {
      spotlightHeading: "Quick Start & Core References",
      spotlightEyebrow: "Recommended for New Users",
      openGuide: "Open Guide",
      directoryHeading: "10 JapraERP Roles Directory",
      directorySubtitle:
        "Select your role to review daily workflows, approval boundaries, and solutions when blocked.",
      filterAria: "Filter role categories",
      allRolesLabel: "All Roles (10)",
      rolePrefix: "ROLE",
      readCta: "Read",
      minUnit: "min",
    },
    matrix: {
      heading: "Role vs Module Access Matrix",
      subtitle:
        "At-a-glance summary of which modules each role operates, verifies, or approves.",
      legendOperational: "Operational",
      legendApproval: "Approval",
      legendReadBadge: "View",
      legendReadLabel: "View / Scoped",
      legendPlansHeading: "Plan Tiers",
      noAccessAria: "No access",
      fullAccessAria: "Full access",
    },
    planOverview: {
      heading: "What's Included by Plan",
      subtitle:
        "All Core ERP modules work across every plan. Add-ons, multi-branch limits, and governance controls scale by tier.",
      trialBadge: "14-DAY FREE TRIAL",
      trialText:
        "Includes 1 Unit · 1 Branch · up to 2 POS (+ SANDBOX-POS-01) with all 4 business types, all 6 Business+ add-ons, Custom Roles, and CSV Export unlocked for testing.",
      quotaLabel: "Quotas",
      comparePricingCta: "Compare Full Pricing",
    },
    sidebar: {
      navAria: "Role guide navigation",
      overviewLink: "Overview & Matrix",
      groupFoundation: "Start & Reference",
      groupRoles: "10 Role Guides",
      mobileEyebrow: "Switch Role / Chapter (13)",
      mobileFallback: "Select Guide",
    },
    toc: {
      inlineTitle: "Chapter Contents",
      railTitle: "On This Page",
      railAria: "Table of contents for this page",
    },
    pagination: {
      navAria: "Guide chapter navigation",
      prevPrefix: "Previous",
      nextPrefix: "Next",
      mainIndexEyebrow: "Main Index",
      mainIndexTitle: "All Guides & Role Matrix",
      finishedEyebrow: "Finished",
      finishedTitle: "Back to Docs Hub",
    },
    flowDiagram: {
      title: "Cross-Role Handoff Flow",
      mainStepsUnit: "Main Steps",
      specialPathsUnit: "Special Paths",
      nextFallback: "Next",
      escalationHeading: "Special Conditions / Escalation",
      specialConditionFallback: "Special condition",
    },
  },
  id: {
    shell: {
      skipToMain: "Lompat ke konten utama",
    },
    toggle: {
      ariaLabel: "Bahasa dokumentasi",
      englishLabel: "EN",
      indonesianLabel: "ID",
    },
    hub: {
      title: "Panduan Pengguna JapraERP",
      description:
        "Panduan operasional end-to-end untuk calon pengguna yang sedang mencoba mode Trial maupun tim aktif di cabang. Pilih bab sesuai peran Anda untuk memahami langkah kerja harian dan solusi saat menemui kendala.",
      code: "13 BAB",
      categoryLabel: "Dokumentasi Publik",
      onboardingEyebrow: "Baru Mencoba JapraERP?",
      onboardingTitle: "Mulai dari Registrasi, Trial, & Setup Awal",
      onboardingDescription:
        "Ikuti urutan langkah pertama: membuat workspace perusahaan, melengkapi wizard onboarding, mengundang staf cabang, hingga menguji POS.",
      startGuideCta: "00 · Mulai di Sini",
      crossRoleCta: "Alur Lintas Role",
      faqCta: "FAQ Kendala",
    },
    header: {
      utilityLabel: "DOKUMENTASI // BILINGUAL",
      breadcrumbAria: "Breadcrumb panduan",
      breadcrumbsRoot: "Panduan",
      backLabel: "Semua Panduan",
      defaultBackLabel: "Kembali ke Hub Panduan",
      chapterLabel: "Bab",
      categoryLabel: "Kategori",
      appLabel: "Aplikasi",
      planLabel: "Paket",
      comparePlansCta: "Bandingkan Paket",
      readTimeLabel: "Durasi Baca",
      minUnit: "menit",
    },
    search: {
      label: "Cari Panduan, Role, atau Kendala",
      placeholder: "Contoh: kasir offline, 3-way match, payroll, pin...",
      clearAria: "Hapus kata kunci pencarian",
      quickTopicsLabel: "Topik cepat:",
      noResultsPrefix: "Tidak ditemukan panduan untuk",
      resetButton: "Reset pencarian",
      footerBefore: "Mencakup 10 role operasional (",
      footerMiddle: " & ",
      footerAfter:
        "), setup trial, peta estafet lintas bagian, dan daftar FAQ kendala umum.",
    },
    roleGrid: {
      spotlightHeading: "Mulai Cepat & Referensi Utama",
      spotlightEyebrow: "Rekomendasi Untuk Pengguna Baru",
      openGuide: "Buka Panduan",
      directoryHeading: "Direktori 10 Role JapraERP",
      directorySubtitle:
        "Pilih peran Anda untuk melihat alur kerja harian, batasan hak akses, dan solusi saat menemui kendala.",
      filterAria: "Filter kategori role",
      allRolesLabel: "Semua Role (10)",
      rolePrefix: "ROLE",
      readCta: "Baca",
      minUnit: "menit",
    },
    matrix: {
      heading: "Matriks Akses Role vs Modul",
      subtitle:
        "Ringkasan cepat modul yang dapat diakses, diverifikasi, atau disetujui oleh masing-masing role.",
      legendOperational: "Operasional",
      legendApproval: "Approval",
      legendReadBadge: "Lihat",
      legendReadLabel: "Baca / Khusus",
      legendPlansHeading: "Paket",
      noAccessAria: "Tidak memiliki akses",
      fullAccessAria: "Akses penuh",
    },
    planOverview: {
      heading: "Fitur per Paket Langganan",
      subtitle:
        "Semua modul Core ERP tersedia di seluruh paket. Modul add-on, kuota cabang, dan kontrol kepatuhan meningkat sesuai tier.",
      trialBadge: "TRIAL GRATIS 14 HARI",
      trialText:
        "Mencakup 1 Unit · 1 Cabang · maks. 2 POS (+ SANDBOX-POS-01) dengan 4 tipe bisnis, semua 6 add-on Business+, Custom Role, dan Ekspor CSV aktif penuh untuk evaluasi.",
      quotaLabel: "Kuota",
      comparePricingCta: "Lihat Tabel Harga",
    },
    sidebar: {
      navAria: "Navigasi panduan role",
      overviewLink: "Ringkasan & Matriks",
      groupFoundation: "Mulai & Referensi",
      groupRoles: "Panduan 10 Role",
      mobileEyebrow: "Pindah Role / Bab (13)",
      mobileFallback: "Pilih Panduan",
    },
    toc: {
      inlineTitle: "Daftar Isi Bab",
      railTitle: "Di Halaman Ini",
      railAria: "Daftar isi halaman ini",
    },
    pagination: {
      navAria: "Navigasi bab panduan",
      prevPrefix: "Sebelumnya",
      nextPrefix: "Berikutnya",
      mainIndexEyebrow: "Indeks Utama",
      mainIndexTitle: "Semua Panduan & Matriks Role",
      finishedEyebrow: "Selesai",
      finishedTitle: "Kembali ke Hub Panduan",
    },
    flowDiagram: {
      title: "Alur Estafet Lintas Role",
      mainStepsUnit: "Tahap Utama",
      specialPathsUnit: "Jalur Khusus",
      nextFallback: "Lanjut",
      escalationHeading: "Jalur Kondisi Khusus / Eskalasi",
      specialConditionFallback: "Kondisi khusus",
    },
  },
};
