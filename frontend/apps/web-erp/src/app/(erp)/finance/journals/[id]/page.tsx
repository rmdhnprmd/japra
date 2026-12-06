import { JournalDetailWorkspace } from "@/components/erp/finance/journals/detail/JournalDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function FinanceJournalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "finance", subKey: "finance-journals" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Journal Entry...">
        <JournalDetailWorkspace journalId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
