import { ErpAppShell } from "@/components/erp/ErpAppShell";
import { ErpThemeProvider } from "@/components/erp/ErpThemeProvider";
import { WorkspaceContextProvider } from "@/components/erp/WorkspaceContextProvider";

export default function ErpLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="erp-theme min-h-svh bg-bg text-ink">
      <ErpThemeProvider>
        <WorkspaceContextProvider>
          <ErpAppShell>{children}</ErpAppShell>
        </WorkspaceContextProvider>
      </ErpThemeProvider>
    </div>
  );
}

