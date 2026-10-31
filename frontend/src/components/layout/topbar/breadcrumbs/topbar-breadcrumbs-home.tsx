"use client";

import * as React from "react";
import Link from "next/link";
import { House } from "lucide-react";

export interface TopbarBreadcrumbsHomeProps {
  onClick?: () => void;
}

const HOME_BTN_CLASS =
  "flex items-center justify-center text-[#737373] dark:text-[#A3A3A3] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] transition-colors p-0.5 rounded cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-primary/50";

export function TopbarBreadcrumbsHome({ onClick }: TopbarBreadcrumbsHomeProps) {
  const icon = <House className="w-[16px] h-[16px] sm:w-[14px] sm:h-[14px]" />;
  const label = "Kembali ke Dashboard Utama";

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title="Dashboard Utama"
        className={HOME_BTN_CLASS}
      >
        {icon}
      </button>
    );
  }

  return (
    <Link
      href="/dashboard"
      aria-label={label}
      title="Dashboard Utama"
      className={HOME_BTN_CLASS}
    >
      {icon}
    </Link>
  );
}

