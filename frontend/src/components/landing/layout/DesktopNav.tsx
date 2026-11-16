import type { RefObject } from "react";
import { NAV_ITEMS } from "../content/navigation";
import { RollingLink } from "../primitives/RollingText";

const DESKTOP_NAV_LINKS = (
  <ul className="flex items-center gap-0.5">
    {NAV_ITEMS.map((item) => (
      <li key={item.href} data-intro="nav-item">
        <RollingLink
          useNextLink={item.href.startsWith("/")}
          href={item.href}
          label={item.label}
          hoverInk
          className="inline-flex min-h-10 items-center rounded-md px-3 font-mono text-[0.8125rem] uppercase tracking-[0.04em] text-muted motion-reduce:hover:text-ink motion-reduce:focus-visible:text-ink"
        />
      </li>
    ))}
  </ul>
);

/** Desktop primary navigation bar inside the landing header. */
export function DesktopNav({ navRef }: { navRef: RefObject<HTMLElement | null> }) {
  return (
    <nav
      ref={navRef}
      aria-label="Main"
      className="hidden lg:pointer-events-auto lg:block lg:will-change-transform"
    >
      {DESKTOP_NAV_LINKS}
    </nav>
  );
}

