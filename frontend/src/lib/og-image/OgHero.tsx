import { OgCornerNode } from "./OgCornerNode";

interface OgHeroProps {
  headlinePrimary: string;
  headlineSoft: string;
}

/** Upper Swiss Blueprint hero cell matching HeroSection.tsx typography and corner markers. */
export function OgHero({ headlinePrimary, headlineSoft }: OgHeroProps) {
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flex: 1,
        flexDirection: "column",
        justifyContent: "center",
        padding: "36px 40px",
        border: "1px solid rgba(175, 184, 194, 0.38)",
        backgroundColor: "rgba(18, 19, 20, 0.22)",
      }}
    >
      <OgCornerNode top={-6} left={-6} />
      <OgCornerNode top={-6} right={-6} />
      <OgCornerNode bottom={-6} left={-6} />
      <OgCornerNode bottom={-6} right={-6} />

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          fontSize: "52px",
          lineHeight: 1.06,
          letterSpacing: "-0.03em",
          fontWeight: 700,
          textTransform: "uppercase",
        }}
      >
        <span style={{ color: "#f8fcfd" }}>{headlinePrimary}</span>
        <span style={{ color: "#afb8c2", fontWeight: 500, marginTop: "6px" }}>
          {headlineSoft}
        </span>
      </div>
    </div>
  );
}
