import { ErpAppShell } from "@/components/erp/ErpAppShell";
import { ErpThemeProvider } from "@/components/erp/ErpThemeProvider";
import { WorkspaceContextProvider } from "@/components/erp/WorkspaceContextProvider";

export default function ErpLayout({ children }: { children: React.ReactNode }) {
  return (
    <ErpThemeProvider>
      <WorkspaceContextProvider>
        <ErpAppShell>{children}</ErpAppShell>
      </WorkspaceContextProvider>
    </ErpThemeProvider>
  );
}

