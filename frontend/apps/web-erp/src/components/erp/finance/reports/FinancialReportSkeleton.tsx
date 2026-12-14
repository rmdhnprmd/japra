/**
 * Calm, layout-matched loading placeholder mirroring the statement metadata bar,
 * hairline-divided summary strip, and ledger table while initial data loads.
 */
export function FinancialReportSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading financial statement">
      <div className="flex items-center justify-between border-b border-line/70 pb-4">
        <div className="space-y-2">
          <div className="h-4 w-44 animate-pulse rounded-md bg-surface-2" />
          <div className="h-3 w-56 animate-pulse rounded-md bg-surface-2" />
        </div>
        <div className="h-5 w-20 animate-pulse rounded-full bg-surface-2" />
      </div>

      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
        <div className="space-y-2.5">
          <div className="h-3 w-24 animate-pulse rounded bg-surface-2" />
          <div className="h-8 w-52 animate-pulse rounded-lg bg-surface-2" />
          <div className="h-3 w-40 animate-pulse rounded bg-surface-2" />
        </div>
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="space-y-2.5 lg:border-l lg:border-line lg:pl-8"
          >
            <div className="h-3 w-20 animate-pulse rounded bg-surface-2" />
            <div className="h-5 w-32 animate-pulse rounded-md bg-surface-2" />
            <div className="h-3 w-24 animate-pulse rounded bg-surface-2" />
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-4 w-36 animate-pulse rounded bg-surface-2" />
          <div className="h-3 w-28 animate-pulse rounded bg-surface-2" />
        </div>
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="border-b border-line bg-surface-2/40 px-4 py-3">
            <div className="h-3 w-full max-w-md animate-pulse rounded bg-surface-2" />
          </div>
          <div className="divide-y divide-line">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex items-center gap-4">
                  <div className="h-3.5 w-16 animate-pulse rounded bg-surface-2" />
                  <div className="h-3.5 w-48 animate-pulse rounded bg-surface-2" />
                </div>
                <div className="h-3.5 w-28 animate-pulse rounded bg-surface-2" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
