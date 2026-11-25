import type { OgSpecItem } from "./config";
import { OgCornerNode } from "./OgCornerNode";

interface OgFooterRowProps {
  summary: string;
  specs: ReadonlyArray<OgSpecItem>;
  routeLabel: string;
}

/** Lower two-column Swiss Blueprint row matching HeroSection's subhead + CTA cells. */
export function OgFooterRow({ summary, specs, routeLabel }: OgFooterRowProps) {
  return (
    <div style={{ display: "flex", width: "100%" }}>
      <div
        style={{
          position: "relative",
          display: "flex",
          flex: 1,
          alignItems: "center",
          padding: "22px 32px",
          borderLeft: "1px solid rgba(175, 184, 194, 0.38)",
          borderRight: "1px solid rgba(175, 184, 194, 0.38)",
          borderBottom: "1px solid rgba(175, 184, 194, 0.38)",
          backgroundColor: "rgba(18, 19, 20, 0.42)",
        }}
      >
        <OgCornerNode top={-6} right={-6} />
        <OgCornerNode bottom={-6} left={-6} />
        <span
          style={{
            fontFamily: "monospace",
            fontSize: "16px",
            lineHeight: 1.55,
            color: "#afb8c2",
          }}
        >
          {summary}
        </span>
      </div>

      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "flex-end",
          gap: "10px",
          width: "390px",
          padding: "22px 28px",
          borderRight: "1px solid rgba(175, 184, 194, 0.38)",
          borderBottom: "1px solid rgba(175, 184, 194, 0.38)",
          backgroundColor: "rgba(18, 19, 20, 0.42)",
        }}
      >
        <OgCornerNode bottom={-6} right={-6} />
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {specs.map((spec) => (
            <div
              key={spec.label}
              style={{
                display: "flex",
                alignItems: "center",
                padding: "9px 14px",
                borderRadius: spec.accent ? "999px" : "6px",
                backgroundColor: spec.accent ? "#d591fe" : "rgba(22, 24, 27, 0.82)",
                border: spec.accent
                  ? "1px solid #d591fe"
                  : "1px dashed rgba(175, 184, 194, 0.38)",
                color: spec.accent ? "#121314" : "#f8fcfd",
                fontFamily: "monospace",
                fontSize: "13px",
                fontWeight: 600,
                letterSpacing: "0.04em",
              }}
            >
              {spec.label}
            </div>
          ))}
        </div>
        <span
          style={{
            fontFamily: "monospace",
            fontSize: "12px",
            letterSpacing: "0.08em",
            color: "#848d98",
            textTransform: "uppercase",
          }}
        >
          {routeLabel}
        </span>
      </div>
    </div>
  );
}
