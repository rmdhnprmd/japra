import { ProjectsWorkspace } from "@/components/erp/projects/ProjectsWorkspace";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default function ProjectsPage() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Projects & Milestones...">
      <ProjectsWorkspace />
    </ErpSuspenseBoundary>
  );
}
