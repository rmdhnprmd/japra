import { formatIdr } from "@japra/shared";
import { getPosMessages } from "@japra/i18n";

export default function PosShellPage() {
  const t = getPosMessages("id");

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-4 p-8 text-center">
      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
        {t.shell.badge}
      </span>
      <h1 className="text-2xl font-semibold tracking-tight">
        {t.shell.title}
      </h1>
      <p className="text-sm text-neutral-400">{t.shell.subtitle}</p>
      <p className="text-xs text-neutral-500">
        {t.shell.sampleTotalLabel}: {formatIdr(0)}
      </p>
    </main>
  );
}

