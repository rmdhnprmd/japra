interface OgHeroProps {
  headlinePrimary: string;
  headlineAccent: string;
  summary: string;
}

/** Center hero block displaying the primary headline, accent line, and summary. */
export function OgHero({ headlinePrimary, headlineAccent, summary }: OgHeroProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "22px", maxWidth: "980px" }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          fontSize: "64px",
          lineHeight: 1.08,
          letterSpacing: "-0.035em",
          fontWeight: 700,
        }}
      >
        <span style={{ color: "#f8fcfd" }}>{headlinePrimary}</span>
        <span style={{ color: "#d591fe" }}>{headlineAccent}</span>
      </div>
      <div
        style={{
          display: "flex",
          fontSize: "25px",
          lineHeight: 1.45,
          color: "#afb8c2",
          maxWidth: "920px",
        }}
      >
        {summary}
      </div>
    </div>
  );
}

