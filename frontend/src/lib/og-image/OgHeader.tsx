interface OgHeaderProps {
  badge: string;
}

/** Top bar with the JapraERP brand mark and variant badge. */
export function OgHeader({ badge }: OgHeaderProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
        <svg width="48" height="48" viewBox="0 0 32 32">
          <rect width="32" height="32" rx="4" fill="#d591fe" />
          <rect x="7" y="10" width="18" height="3.5" rx="1" fill="#121314" />
          <rect x="7" y="18.5" width="13" height="3.5" rx="1" fill="#121314" opacity="0.65" />
        </svg>
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <span
            style={{
              fontSize: "30px",
              fontWeight: 700,
              letterSpacing: "0.06em",
              color: "#f8fcfd",
              textTransform: "uppercase",
            }}
          >
            Japra
          </span>
          <span
            style={{
              display: "flex",
              alignItems: "center",
              padding: "4px 10px",
              borderRadius: "4px",
              border: "1px dashed rgba(175, 184, 194, 0.38)",
              color: "#afb8c2",
              fontSize: "15px",
              fontFamily: "monospace",
              letterSpacing: "0.06em",
            }}
          >
            v1.0
          </span>
          <span
            style={{
              fontSize: "17px",
              color: "#afb8c2",
              letterSpacing: "0.02em",
              marginLeft: "4px",
            }}
          >
            PT Japra Solusi Teknologi
          </span>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "10px 18px",
          borderRadius: "999px",
          border: "1px solid rgba(175, 184, 194, 0.24)",
          backgroundColor: "#16181b",
          color: "#f8fcfd",
          fontSize: "15px",
          fontFamily: "monospace",
          fontWeight: 600,
          letterSpacing: "0.06em",
        }}
      >
        <div
          style={{
            width: "8px",
            height: "8px",
            borderRadius: "999px",
            backgroundColor: "#34d399",
          }}
        />
        <span>{badge}</span>
      </div>
    </div>
  );
}

