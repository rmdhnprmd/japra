import type { ReactNode } from "react";

import { DocsLocaleProvider } from "@/components/landing/docs/DocsLocaleProvider";

export default function DocsLayout({ children }: { children: ReactNode }) {
  return <DocsLocaleProvider>{children}</DocsLocaleProvider>;
}
