import type { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import type { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import {
  cancelPurchaseOrder,
  closePurchaseOrder,
  createPurchaseOrderWhatsappLink,
  sendPurchaseOrderEmail,
  submitPurchaseOrder,
  updatePurchaseOrder,
  type CreatePurchaseOrderWhatsappLinkPayload,
  type PurchaseOrderWhatsappLinkResult,
  type SendPurchaseOrderEmailPayload,
  type UpdatePurchaseOrderPayload,
} from "@/lib/workspace/workspaceClient";

export interface PurchaseOrderWorkspaceMutationDeps {
  runMutation: ReturnType<typeof useErpMutation>["runMutation"];
  executeMutation: ReturnType<typeof useErpMutation>["executeMutation"];
  setNotice: ReturnType<typeof useErpFeedback>["setNotice"];
  reload: () => Promise<void>;
  closeEdit: () => void;
  closeCancel: () => void;
  closeClose: () => void;
  closeEmail: () => void;
}

/**
 * Builds the Purchase Orders workspace mutation handlers cleanly separated from query/state setup.
 */
export function createPurchaseOrderWorkspaceMutations({
  runMutation,
  executeMutation,
  setNotice,
  reload,
  closeEdit,
  closeCancel,
  closeClose,
  closeEmail,
}: PurchaseOrderWorkspaceMutationDeps) {
  async function handleUpdate(poId: string, payload: UpdatePurchaseOrderPayload): Promise<boolean> {
    return runMutation(() => updatePurchaseOrder(poId, payload), {
      errorFallback: "Failed to update draft Purchase Order.",
      successNotice: "Draft Purchase Order updated.",
      onSuccess: async () => {
        closeEdit();
        await reload();
      },
    });
  }

  async function handleCancel(poId: string): Promise<boolean> {
    return runMutation(() => cancelPurchaseOrder(poId), {
      errorFallback: "Failed to cancel draft Purchase Order.",
      successNotice: "Draft Purchase Order cancelled.",
      onSuccess: async () => {
        closeCancel();
        await reload();
      },
    });
  }

  async function handleClose(poId: string): Promise<boolean> {
    return runMutation(() => closePurchaseOrder(poId), {
      errorFallback: "Failed to close Purchase Order.",
      successNotice: "Purchase Order closed.",
      onSuccess: async () => {
        closeClose();
        await reload();
      },
    });
  }

  async function handleSendEmail(
    poId: string,
    payload: SendPurchaseOrderEmailPayload,
  ): Promise<boolean> {
    return runMutation(() => sendPurchaseOrderEmail(poId, payload), {
      errorFallback: "Failed to send Purchase Order email.",
      onSuccess: async (res) => {
        const recipient = res.data?.recipient_email ?? payload.recipient_email ?? "supplier";
        closeEmail();
        setNotice(`Purchase Order PDF sent to ${recipient}.`);
        await reload();
      },
    });
  }

  async function handleSubmit(poId: string) {
    await runMutation(() => submitPurchaseOrder(poId), {
      errorFallback: "Failed to submit PO for approval.",
      errorTarget: "feedback",
      successNotice: "Purchase Order submitted to Approval Inbox.",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handleCreateWhatsappLink(
    poId: string,
    payload: CreatePurchaseOrderWhatsappLinkPayload,
  ): Promise<PurchaseOrderWhatsappLinkResult | null> {
    const res = await executeMutation(() => createPurchaseOrderWhatsappLink(poId, payload), {
      errorFallback: "Failed to generate the WhatsApp PDF link.",
      onSuccess: async (okRes) => {
        setNotice(
          okRes.data?.recipient_phone
            ? `Signed PDF link ready to share on WhatsApp (${okRes.data.recipient_phone}).`
            : "Signed PO PDF link created and ready to share.",
        );
        await reload();
      },
    });
    return res?.data ?? null;
  }

  return {
    handleUpdate,
    handleCancel,
    handleClose,
    handleSendEmail,
    handleSubmit,
    handleCreateWhatsappLink,
  };
}
