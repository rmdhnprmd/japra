import { ImageResponse } from "next/og";
import { OG_IMAGE_SIZE, OG_VARIANTS, type OgImageVariant } from "./config";
import { OgFooterRow } from "./OgFooterRow";
import { OgHeader } from "./OgHeader";
import { OgHero } from "./OgHero";
import { OgKnotBackdrop } from "./OgKnotBackdrop";

export type { OgImageVariant };

/** Renders the Open Graph / Twitter card image styled after the Hero Section & 3D louver knot backdrop. */
export function renderJapraOgImage(variant: OgImageVariant = "home") {
  const content = OG_VARIANTS[variant];

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          padding: "38px 48px 46px",
          backgroundColor: "#121314",
          color: "#f8fcfd",
          fontFamily: "sans-serif",
        }}
      >
        <OgKnotBackdrop />
        <div
          style={{
            position: "relative",
            display: "flex",
            flex: 1,
            flexDirection: "column",
            width: "100%",
            height: "100%",
          }}
        >
          <OgHeader badge={content.badge} />
          <OgHero
            headlinePrimary={content.headlinePrimary}
            headlineSoft={content.headlineSoft}
          />
          <OgFooterRow
            summary={content.summary}
            specs={content.specs}
            routeLabel={content.routeLabel}
          />
        </div>
      </div>
    ),
    OG_IMAGE_SIZE,
  );
}
