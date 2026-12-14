"use client";

import { useDocsLocale } from "./DocsLocaleProvider";

interface DocsLanguageToggleProps {
  className?: string;
}

export function DocsLanguageToggle({ className = "" }: DocsLanguageToggleProps) {
  const { locale, copy, setLocale } = useDocsLocale();

  const options: readonly { code: "en" | "id"; label: string }[] = [
    { code: "en", label: copy.toggle.englishLabel },
    { code: "id", label: copy.toggle.indonesianLabel },
  ];

  return (
    <div
      role="group"
      aria-label={copy.toggle.ariaLabel}
      data-testid="docs-language-toggle"
      className={`inline-flex items-center border border-[rgba(175,184,194,0.3)] bg-[#16181b] p-0.5 font-mono text-[11px] tracking-[0.07em] uppercase ${className}`}
    >
      {options.map((opt) => {
        const isActive = locale === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            aria-pressed={isActive}
            data-cursor-mode="morph"
            onClick={() => setLocale(opt.code)}
            className={`px-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d591fe] ${
              isActive
                ? "border border-[#d591fe]/45 bg-[#d591fe]/15 font-medium text-[#d591fe]"
                : "border border-transparent text-[#afb8c2] hover:text-[#f8fcfd]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
