import { PosRegisterSearchProvider } from "@/components/pos/register/PosRegisterSearchContext";
import type { ReactNode } from "react";

export default function PosSectionLayout({ children }: { children: ReactNode }) {
  return <PosRegisterSearchProvider>{children}</PosRegisterSearchProvider>;
}
