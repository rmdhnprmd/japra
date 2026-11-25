import type { ShowcaseVariant } from "./showcaseData";
import { Auth01Cards } from "./cards/Auth01Cards";
import { Auth02Cards } from "./cards/Auth02Cards";
import { Auth03Cards } from "./cards/Auth03Cards";

export function ShowcaseCards({ variant }: { variant: ShowcaseVariant }) {
  if (variant === "auth-01") return <Auth01Cards />;
  if (variant === "auth-02") return <Auth02Cards />;
  return <Auth03Cards />;
}
