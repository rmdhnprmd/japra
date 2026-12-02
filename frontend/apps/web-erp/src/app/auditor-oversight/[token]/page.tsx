import type { Metadata } from "next";
import { AuditorOversightCard } from "@/components/public/auditor/AuditorOversightCard";
import { PublicTokenShell } from "@/components/public/PublicTokenShell";

export const metadata: Metadata = {
  title: "External Auditor Authorization",
  robots: { index: false, follow: false },
};

interface AuditorOversightPageProps {
  params: Promise<{ token: string }>;
}

export default async function AuditorOversightPage({ params }: AuditorOversightPageProps) {
  const { token } = await params;

  return (
    <PublicTokenShell>
      <AuditorOversightCard token={token} />
    </PublicTokenShell>
  );
}
