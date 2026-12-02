import { ApprovalDetailWorkspace } from "@/components/erp/approvals/detail/ApprovalDetailWorkspace";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function ApprovalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpSuspenseBoundary loadingMessage="Loading Approval Details...">
      <ApprovalDetailWorkspace approvalId={id} />
    </ErpSuspenseBoundary>
  );
}
