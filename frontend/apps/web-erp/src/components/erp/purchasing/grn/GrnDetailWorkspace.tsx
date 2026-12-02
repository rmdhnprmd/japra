"use client";

import type { GrnDetailDto } from "@japra/api-contract";
import { RotateCcw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { fetchGrnDetail, reverseGrn } from "@/lib/workspace/workspaceClient";
import {
  buildGrnMetadataItems,
  GrnDetailBody,
  GrnDetailSidebar,
} from "./GrnDetailContent";
import { GrnReverseModal } from "./GrnReverseModal";

interface GrnDetailWorkspaceProps {
  grnId: string;
}

export function GrnDetailWorkspace({ grnId }: GrnDetailWorkspaceProps) {
  const { context } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const {
    submitting,
    errorMessage: modalError,
    setErrorMessage: setModalError,
    runMutation,
  } = useErpMutation(feedback, { errorTarget: "local" });

  const [grn, setGrn] = useState<GrnDetailDto | null>(null);
  const [notFound, setNotFound] = useState(false);
  const reverseTarget = useOverlayTarget<GrnDetailDto>();

  const canMutate = canOperationalMutate(
    context,
    "purchasing.receive_grn",
    "inventory.receive_stock",
  );

  const loadGrn = useCallback(
    async (isCurrent: () => boolean) => {
      setNotFound(false);
      const res = await fetchGrnDetail(grnId);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setGrn(res.data.data);
      } else if (res.status === 404) {
        setGrn(null);
        setNotFound(true);
      } else {
        handleApiError(res.data, "Failed to load Goods Received Note details.");
      }
    },
    [grnId, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadGrn);

  async function handleReverse(targetGrnId: string, reason: string): Promise<boolean> {
    return runMutation(() => reverseGrn(targetGrnId, { reason }), {
      errorFallback: "Failed to reverse GRN.",
      onSuccess: async (res) => {
        const jeNo = res.data?.reversal_journal_number;
        reverseTarget.close();
        feedback.setNotice(
          `GRN ${grn?.grn_number ?? ""} reversed${jeNo ? ` (Reversal Journal: ${jeNo})` : ""}.`,
        );
        await reload();
      },
    });
  }

  const isReversed = grn?.status === "REVERSED";
  const totals = useMemo(() => {
    if (!grn) return { received: 0, damaged: 0, value: 0 };
    return grn.lines.reduce(
      (acc, l) => ({
        received: acc.received + l.received_qty,
        damaged: acc.damaged + l.damaged_qty,
        value: acc.value + l.line_total,
      }),
      { received: 0, damaged: 0, value: 0 },
    );
  }, [grn]);

  return (
    <>
      <ErpDocumentDetailShell
        backHref="/purchasing/grn"
        backLabel="Back to GRNs"
        icon="inventory"
        title={grn ? grn.grn_number : "GRN Details"}
        statusBadge={
          grn ? (
            <ErpStatusBadge tone={isReversed ? "danger" : "mint"}>
              {formatEnumLabel(grn.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={
          grn
            ? `${grn.supplier_name ?? "Supplier"}${grn.po_number ? ` · PO ${grn.po_number}` : ""}`
            : undefined
        }
        headerActions={
          grn && canMutate && grn.status === "POSTED" ? (
            <ErpButton
              type="button"
              variant="danger"
              size="sm"
              rounded="lg"
              disabled={submitting}
              onClick={() => {
                setModalError(null);
                reverseTarget.openWith(grn);
              }}
              className="gap-1.5"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              <span>Reverse GRN</span>
            </ErpButton>
          ) : null
        }
        loading={loading}
        notFound={notFound}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void reload()}
        traceSlot={grn ? <ErpDocumentTraceWidget trace={grn.trace} /> : null}
        metadataItems={grn ? buildGrnMetadataItems(grn) : []}
        sidebar={grn ? <GrnDetailSidebar lineCount={grn.lines.length} totals={totals} /> : null}
      >
        {grn ? <GrnDetailBody grn={grn} /> : null}
      </ErpDocumentDetailShell>

      <GrnReverseModal
        open={reverseTarget.open}
        grn={reverseTarget.target}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          reverseTarget.close();
        }}
        onExited={reverseTarget.clear}
        onConfirm={handleReverse}
      />
    </>
  );
}
