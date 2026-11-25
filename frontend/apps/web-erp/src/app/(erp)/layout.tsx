import { ErpAppShell } from "@/components/erp/ErpAppShell";
import { WorkspaceContextProvider } from "@/components/erp/WorkspaceContextProvider";

export default function ErpLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceContextProvider>
      <ErpAppShell>{children}</ErpAppShell>
    </WorkspaceContextProvider>
  );
}

