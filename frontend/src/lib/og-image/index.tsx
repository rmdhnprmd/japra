import { ImageResponse } from "next/og";
import { OG_IMAGE_SIZE, OG_VARIANTS, type OgImageVariant } from "./config";
import { OgHeader } from "./OgHeader";
import { OgHero } from "./OgHero";
import { OgPills } from "./OgPills";

export type { OgImageVariant };

const CONTAINER_STYLE = {
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column" as const,
  justifyContent: "space-between",
  padding: "60px 68px",
  backgroundColor: "#121314",
  backgroundImage:
    "radial-gradient(circle at 16% 18%, rgba(213, 145, 254, 0.22), transparent 46%), radial-gradient(circle at 86% 24%, rgba(175, 184, 194, 0.14), transparent 44%), radial-gradient(circle at 74% 88%, rgba(213, 145, 254, 0.12), transparent 44%), linear-gradient(to right, rgba(175, 184, 194, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(175, 184, 194, 0.05) 1px, transparent 1px)",
  backgroundSize: "100% 100%, 100% 100%, 100% 100%, 64px 64px, 64px 64px",
  color: "#f8fcfd",
  fontFamily: "sans-serif",
};

/** Renders the Open Graph / Twitter card image for the requested route variant. */
export function renderJapraOgImage(variant: OgImageVariant = "home") {
  const content = OG_VARIANTS[variant];

  return new ImageResponse(
    (
      <div style={CONTAINER_STYLE}>
        <OgHeader badge={content.badge} />
        <OgHero
          headlinePrimary={content.headlinePrimary}
          headlineAccent={content.headlineAccent}
          summary={content.summary}
        />
        <OgPills pills={content.pills} />
      </div>
    ),
    OG_IMAGE_SIZE,
  );
}

