import { DebitNoteDetailWorkspace } from "@/components/erp/purchasing/debit-notes/DebitNoteDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function DebitNoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-debit-notes",
      }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Debit Note...">
        <DebitNoteDetailWorkspace dnId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
