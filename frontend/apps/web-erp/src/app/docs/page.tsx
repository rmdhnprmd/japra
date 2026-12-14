import type { Metadata } from "next";

import { DocsHubContent } from "@/components/landing/docs/DocsHubContent";
import { DocsPageShell } from "@/components/landing/docs/DocsPageShell";
import { DOCS_COPY } from "@/lib/docs/i18n";
import {
  getAllSearchEntries,
  getHubAccessMatrix,
} from "@/lib/docs/markdownParser";
import { mapDocsLocales } from "@/lib/docs/types";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-static";

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = await getSiteUrl();
  const url = `${siteUrl}/docs`;
  const enHub = DOCS_COPY.en.hub;

  return {
    title: "User Guide & Role Workflows",
    description: enHub.description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "en_US",
      url,
      title: `${enHub.title} · Role Workflows`,
      description:
        "Learn workflows for every JapraERP role — Owner, Branch Manager, Accountant, Purchasing, Warehouse, HR, Sales, Project, and POS Cashier.",
    },
  };
}

export default function DocsHubPage() {
  const entriesByLocale = mapDocsLocales(getAllSearchEntries);
  const matrixByLocale = mapDocsLocales(getHubAccessMatrix);

  return (
    <DocsPageShell>
      <DocsHubContent
        entriesByLocale={entriesByLocale}
        matrixByLocale={matrixByLocale}
      />
    </DocsPageShell>
  );
}
