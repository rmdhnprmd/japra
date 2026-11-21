interface OgHeaderProps {
  badge: string;
}

/** Top header bar matching LandingHeader's LogoMark + Japra v1.0 + section tag. */
export function OgHeader({ badge }: OgHeaderProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        marginBottom: "22px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
        <svg width="34" height="34" viewBox="0 0 32 32">
          <rect width="32" height="32" rx="4" fill="#d591fe" />
          <rect x="7" y="10" width="18" height="3.5" rx="1" fill="#121314" />
          <rect x="7" y="18.5" width="13" height="3.5" rx="1" fill="#121314" opacity="0.65" />
        </svg>
        <span
          style={{
            fontSize: "22px",
            fontWeight: 700,
            letterSpacing: "0.06em",
            color: "#f8fcfd",
            textTransform: "uppercase",
          }}
        >
          JAPRA
        </span>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            padding: "3px 8px",
            borderRadius: "4px",
            border: "1px dashed rgba(175, 184, 194, 0.38)",
            color: "#afb8c2",
            fontSize: "13px",
            fontFamily: "monospace",
            letterSpacing: "0.06em",
          }}
        >
          v1.0
        </span>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "8px 16px",
          borderRadius: "999px",
          border: "1px solid rgba(175, 184, 194, 0.28)",
          backgroundColor: "rgba(22, 24, 27, 0.88)",
          color: "#d591fe",
          fontSize: "13px",
          fontFamily: "monospace",
          fontWeight: 600,
          letterSpacing: "0.12em",
        }}
      >
        <div
          style={{
            width: "7px",
            height: "7px",
            borderRadius: "999px",
            backgroundColor: "#34d399",
          }}
        />
        <span>{badge}</span>
      </div>
    </div>
  );
}
