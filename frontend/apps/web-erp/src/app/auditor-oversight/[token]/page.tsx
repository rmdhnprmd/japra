import { AuditorOversightCard } from "@/components/public/AuditorOversightCard";

interface AuditorOversightPageProps {
  params: Promise<{ token: string }>;
}

export default async function AuditorOversightPage({ params }: AuditorOversightPageProps) {
  const { token } = await params;

  return (
    <main className="min-h-screen bg-bg px-4 py-10">
      <AuditorOversightCard token={token} />
    </main>
  );
}
