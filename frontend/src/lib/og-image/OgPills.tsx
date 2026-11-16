import { PILL_STYLES, type OgPill } from "./config";

interface OgPillsProps {
  pills: ReadonlyArray<OgPill>;
}

/** Bottom row of capability pills styled by tone. */
export function OgPills({ pills }: OgPillsProps) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
      {pills.map((pill) => {
        const toneStyle = PILL_STYLES[pill.tone];
        return (
          <div
            key={pill.label}
            style={{
              display: "flex",
              alignItems: "center",
              padding: "12px 20px",
              borderRadius: "12px",
              backgroundColor: toneStyle.backgroundColor,
              border: toneStyle.border,
              color: toneStyle.color,
              fontSize: "18px",
              fontFamily: "monospace",
              fontWeight: 600,
              letterSpacing: "0.02em",
            }}
          >
            {pill.label}
          </div>
        );
      })}
    </div>
  );
}

