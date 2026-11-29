"use client";

import { memo } from "react";
import { ShowcaseCards } from "./ShowcaseCards";
import { SHOWCASE_QUOTES, type ShowcaseVariant } from "./showcaseData";
import { ShowcasePanelShell } from "@/components/shared/ShowcasePanelShell";

export type { ShowcaseVariant };

export const AuthShowcasePanel = memo(function AuthShowcasePanel({
  variant,
  motionKey,
}: {
  variant: ShowcaseVariant;
  motionKey?: string;
}) {
  const meta = SHOWCASE_QUOTES[variant];

  return (
    <ShowcasePanelShell
      ariaLabel="JapraERP operational highlights"
      statusText={meta.statusText}
      motionKey={motionKey ?? variant}
      quote={meta}
    >
      <ShowcaseCards variant={variant} />
    </ShowcasePanelShell>
  );
});
