import { ShortageClaimDetailWorkspace } from "@/components/erp/finance/periods-claims/detail/ShortageClaimDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function FinanceShortageClaimDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "finance", subKey: "finance-periods" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Shortage Claim...">
        <ShortageClaimDetailWorkspace claimId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
