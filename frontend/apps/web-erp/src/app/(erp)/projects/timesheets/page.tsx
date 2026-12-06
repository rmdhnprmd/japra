import { TimesheetsWorkspace } from "@/components/erp/projects/timesheets/TimesheetsWorkspace";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default function ProjectTimesheetsPage() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Project Timesheets...">
      <TimesheetsWorkspace />
    </ErpSuspenseBoundary>
  );
}
