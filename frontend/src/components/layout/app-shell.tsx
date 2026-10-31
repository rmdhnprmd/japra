"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sidebar } from "./sidebar";
import { Topbar, BreadcrumbItem } from "./topbar";

export interface AppShellProps {
  children: React.ReactNode;
}

function subscribeTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getThemeSnapshot(): boolean {
  try {
    return localStorage.getItem("japra_theme") === "dark";
  } catch {
    return false;
  }
}

function getServerSnapshot(): boolean {
  return false;
}

export function AppShell({ children }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [prevPathname, setPrevPathname] = React.useState(pathname);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);

  const toggleSidebarCollapsed = React.useCallback(() => {
    setIsSidebarCollapsed((prev) => !prev);
  }, []);

  // Close mobile sidebar during render when route changes (React 19 recommended pattern)
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setIsMobileSidebarOpen(false);
  }

  const [isDesktop, setIsDesktop] = React.useState(false);

  // Synchronize responsive breakpoint and close mobile sidebar when resizing to desktop
  React.useEffect(() => {
    const handleResize = () => {
      const desktop = window.innerWidth >= 1024;
      setIsDesktop(desktop);
      if (desktop) {
        setIsMobileSidebarOpen(false);
      }
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Lock background body scroll when mobile drawer is open
  React.useEffect(() => {
    if (isMobileSidebarOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobileSidebarOpen]);

  // Close mobile drawer on Escape key press
  React.useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isMobileSidebarOpen) {
        setIsMobileSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isMobileSidebarOpen]);

  // Subscribe to theme stored in localStorage (default: light mode)
  const isDarkMode = React.useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerSnapshot
  );

  // Sync DOM class with isDarkMode
  React.useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [isDarkMode]);

  // Determine active nav item and section based on current URL
  const activeNavItem = React.useMemo(() => {
    if (!pathname) return "Dashboard";
    if (pathname.startsWith("/finance")) return "Finance";
    if (pathname.startsWith("/pos")) return "POS Terminal";
    if (pathname.startsWith("/inventory")) return "Inventory";
    if (pathname.startsWith("/purchasing")) return "Purchasing";
    if (pathname.startsWith("/hr")) return "HR & Attendance";
    if (pathname.startsWith("/settings")) return "Settings";
    return "Dashboard";
  }, [pathname]);

  // Dictionary for custom / friendly route labels
  const routeLabels: Record<string, string> = React.useMemo(
    () => ({
      dashboard: "Dashboard",
      finance: "Finance",
      pos: "POS Terminal",
      inventory: "Inventory",
      purchasing: "Purchasing",
      hr: "HR & Attendance",
      settings: "Settings",
      transactions: "Transactions",
      invoices: "Invoices",
      reports: "Reports",
      products: "Products",
      stock: "Stock",
      categories: "Categories",
      suppliers: "Suppliers",
      orders: "Orders",
      employees: "Employees",
      attendance: "Attendance",
      payroll: "Payroll",
      profile: "Profile",
      users: "Users",
      roles: "Roles & Permissions",
    }),
    []
  );

  const formatBreadcrumbLabel = React.useCallback(
    (segment: string) => {
      const decoded = decodeURIComponent(segment);
      if (routeLabels[decoded.toLowerCase()]) {
        return routeLabels[decoded.toLowerCase()];
      }
      return decoded
        .replace(/[-_]+/g, " ")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/\b\w/g, (c) => c.toUpperCase());
    },
    [routeLabels]
  );

  // Generate dynamic breadcrumbs based on current pathname
  const breadcrumbs = React.useMemo<BreadcrumbItem[]>(() => {
    if (!pathname) return [{ label: "Dashboard" }];

    const segments = pathname.split("/").filter(Boolean);
    if (segments.length === 0) {
      return [{ label: "Dashboard" }];
    }

    let accumulatedPath = "";
    return segments.map((segment, index) => {
      accumulatedPath += `/${segment}`;
      const isLast = index === segments.length - 1;
      return {
        label: formatBreadcrumbLabel(segment),
        href: isLast ? undefined : accumulatedPath,
      };
    });
  }, [pathname, formatBreadcrumbLabel]);

  // Toggle Dark Mode
  const toggleDarkMode = () => {
    try {
      const next = !isDarkMode;
      if (next) {
        document.documentElement.classList.add("dark");
        localStorage.setItem("japra_theme", "dark");
      } else {
        document.documentElement.classList.remove("dark");
        localStorage.setItem("japra_theme", "light");
      }
      window.dispatchEvent(new Event("storage"));
    } catch {
      // Ignore localStorage access errors
    }
  };

  // Keyboard shortcut ⌘[ or Ctrl+[ (plus ⌘B / ⌘\ alternatives) to collapse/expand sidebar
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      if (!isCmdOrCtrl) return;

      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      // Support ⌘[ (e.key === "[" or e.code === "BracketLeft")
      const isBracket = e.key === "[" || e.code === "BracketLeft";
      // Support ⌘B (KeyB) and ⌘\ (Backslash) as standard alternatives when not in text input
      const isKeyB = !isTextInput && (e.key === "b" || e.key === "B" || e.code === "KeyB");
      const isBackslash = !isTextInput && (e.key === "\\" || e.code === "Backslash");

      if (isBracket || isKeyB || isBackslash) {
        e.preventDefault();
        e.stopPropagation();
        toggleSidebarCollapsed();
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [toggleSidebarCollapsed]);

  const isDashboard = pathname === "/dashboard";

  return (
    <div className="flex min-h-screen bg-background text-foreground antialiased selection:bg-primary selection:text-primary-foreground">
      {/* Mobile/Tablet Sidebar Backdrop */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden touch-manipulation transition-opacity duration-300 ease-in-out",
          isMobileSidebarOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        )}
        onClick={() => setIsMobileSidebarOpen(false)}
        aria-hidden={!isMobileSidebarOpen}
      />

      {/* 1. Sidebar (Desktop/Laptop Sticky & Tablet/Mobile Drawer) */}
      <div
        className={cn(
          "fixed lg:sticky top-0 left-0 z-50 lg:z-20 h-screen shrink-0 transition-transform duration-300 ease-in-out",
          isMobileSidebarOpen
            ? "translate-x-0 shadow-2xl pointer-events-auto"
            : "-translate-x-full pointer-events-none lg:pointer-events-auto lg:translate-x-0"
        )}
      >
        <Sidebar
          isCollapsed={isDesktop ? isSidebarCollapsed : false}
          onToggleCollapse={toggleSidebarCollapsed}
          activeItem={activeNavItem}
        />

        {/* Mobile close button on top-right of drawer */}
        <button
          type="button"
          onClick={() => setIsMobileSidebarOpen(false)}
          aria-label="Tutup menu navigasi"
          className="lg:hidden absolute top-[18px] right-2.5 w-7 h-7 flex items-center justify-center rounded-md text-[#737373] dark:text-[#A3A3A3] hover:text-foreground hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-all cursor-pointer z-10 touch-manipulation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Layout Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* 2. Topbar */}
        <Topbar
          breadcrumbs={breadcrumbs}
          onHomeClick={() => router.push("/dashboard")}
          tenant={{
            name: "Toko Maju Jaya",
            branch: "Cabang Utama",
          }}
          onToggleSidebarMobile={() => setIsMobileSidebarOpen((prev) => !prev)}
          isDarkMode={isDarkMode}
          onToggleDarkMode={toggleDarkMode}
        />

        {/* Content Canvas */}
        <main
          className={
            isDashboard
              ? "flex-1 w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-3.5 sm:py-5 lg:py-6 max-w-7xl"
              : "flex-1 w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 max-w-7xl space-y-5 sm:space-y-6"
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}

