"use client";

interface ToastMessageBodyProps {
  title: string;
  description?: string;
}

export function ToastMessageBody({ title, description }: ToastMessageBodyProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
      <span
        style={{
          fontWeight: 600,
          color: "var(--text)",
          wordBreak: "break-word",
        }}
      >
        {title}
      </span>
      {description ? (
        <span
          style={{
            fontSize: "12px",
            fontWeight: 400,
            color: "var(--muted)",
            lineHeight: 1.4,
            wordBreak: "break-word",
          }}
        >
          {description}
        </span>
      ) : null}
    </div>
  );
}
