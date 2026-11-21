import { Fragment, type ReactNode } from "react";

export function MaskedWords({
  text,
  introRole,
  indexed = false,
  nowrap = false,
}: {
  text: string;
  introRole: "rotator-word" | "soft-word";
  indexed?: boolean;
  nowrap?: boolean;
}) {
  const words = text.split(" ");
  const spanClass = nowrap
    ? "inline-block whitespace-nowrap align-bottom"
    : "inline-block align-bottom";

  return words.map((w, i) => (
    <Fragment key={`${w}-${i}`}>
      <span
        data-hero-word={indexed ? i : undefined}
        className={`intro-line-mask hero-exit-mask ${spanClass}`}
      >
        <span data-hero-exit={introRole} className={spanClass}>
          <span data-intro={introRole} className={spanClass}>
            {w}
          </span>
        </span>
      </span>
      {i < words.length - 1 ? " " : null}
    </Fragment>
  ));
}

export function HeroCtaSlot({ children }: { children: ReactNode }) {
  return (
    <span className="intro-line-mask hero-exit-mask hero-exit-mask--cta inline-flex max-sm:w-full">
      <span data-hero-exit="cta" className="inline-flex max-sm:w-full">
        <span data-intro="cta-item" className="inline-flex max-sm:w-full">
          {children}
        </span>
      </span>
    </span>
  );
}

