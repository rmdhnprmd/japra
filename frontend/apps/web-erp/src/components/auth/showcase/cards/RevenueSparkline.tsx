export function RevenueSparkline() {
  return (
    <div className="auth-sparkline-wrap mt-3">
      <svg
        viewBox="0 0 320 56"
        fill="none"
        aria-hidden
        className="h-14 w-full overflow-visible"
      >
        <path
          className="auth-sparkline-baseline"
          d="M2 46L52 40L102 43L152 33L202 35L252 24L318 15"
          stroke="var(--border-strong)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
        <path
          className="auth-sparkline-area"
          d="M2 42L52 34L102 39L152 24L202 27L252 14L318 6V54H2V42Z"
          fill="var(--accent-soft)"
        />
        <path
          className="auth-sparkline-line"
          pathLength={1}
          d="M2 42L52 34L102 39L152 24L202 27L252 14L318 6"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle className="auth-sparkline-dot" cx="318" cy="6" r="3.5" fill="var(--accent)" />
      </svg>
    </div>
  );
}

