import { CreditNoteDetailWorkspace } from "@/components/erp/sales/credit-notes/CreditNoteDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function SalesCreditNoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "sales", subKey: "sales-credit-notes" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Credit Note...">
        <CreditNoteDetailWorkspace cnId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
