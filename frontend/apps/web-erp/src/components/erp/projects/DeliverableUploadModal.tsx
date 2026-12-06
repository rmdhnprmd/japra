"use client";

import type { ProjectMilestoneDto } from "@japra/api-contract";
import { Upload } from "lucide-react";
import { useState } from "react";
import {
  ErpFileTrigger,
  ErpFormField,
  ErpInput,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpModalError, ErpModalFooter, ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalChrome";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { uploadMilestoneDeliverable } from "@/lib/workspace/client/projectsClient";

interface DeliverableUploadModalProps {
  open: boolean;
  projectId: string;
  milestone: ProjectMilestoneDto | null;
  onClose: () => void;
  onUploaded: (msg: string) => Promise<void>;
}

export function DeliverableUploadModal({
  open,
  projectId,
  milestone,
  onClose,
  onUploaded,
}: DeliverableUploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [progressPct, setProgressPct] = useState("100");
  const [notes, setNotes] = useState("");
  const { submitting, errorMessage, setErrorMessage, runMutation } = useErpMutation();

  if (!milestone) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!milestone) return;
    if (!file && !fileName.trim()) {
      setErrorMessage("Select a file or enter a deliverable document reference.");
      return;
    }
    await runMutation(
      () =>
        uploadMilestoneDeliverable(projectId, milestone.id, {
          file,
          file_name: fileName.trim() || undefined,
          progress_pct: Number(progressPct) || 100,
          notes: notes.trim() || undefined,
        }),
      {
        errorFallback: "Failed to upload deliverable.",
        onSuccess: async () => {
          setFile(null);
          setFileName("");
          setNotes("");
          await onUploaded(`Deliverable attached to ${milestone.milestone_code}.`);
          onClose();
        },
      },
    );
  }

  return (
    <ErpModal open={open} onClose={onClose} ariaLabel="Attach milestone deliverable" panelClassName="w-full max-w-lg">
      <ErpModalFrame
        eyebrow={milestone.milestone_code}
        title="Attach Deliverable Proof"
        subtitle={`Upload handover proof (PDF/Image/Archive) for "${milestone.title}".`}
        onClose={onClose}
        closeDisabled={submitting}
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <ErpModalError message={errorMessage} />
          <ErpFormField label="Upload File (PDF, PNG, JPG, DOCX, ZIP — max 5 MB)">
            <ErpFileTrigger
              tone="surface"
              icon={<Upload className="size-4 text-accent" aria-hidden />}
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt,.zip"
              label={
                file
                  ? `${file.name} (${Math.round(file.size / 1024)} KB)`
                  : "Choose deliverable file..."
              }
              onFileSelect={(picked) => {
                setFile(picked);
                if (!fileName) setFileName(picked.name);
              }}
              className="mt-1 flex w-full justify-start rounded-xl border-dashed bg-surface-2/60 px-4 py-3 text-xs font-normal"
            />
          </ErpFormField>
          <ErpFormField label="Or Document Reference Name">
            <ErpInput
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="e.g. BAST-Milestone-01-Signed.pdf"
            />
          </ErpFormField>
          <ErpFormField label="Completion Progress (%)">
            <ErpInput
              mono
              type="number"
              min="0"
              max="100"
              value={progressPct}
              onChange={(e) => setProgressPct(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField label="Handover Notes">
            <ErpTextarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Client sign-off reference or delivery details..." />
          </ErpFormField>
          <ErpModalFooter onCancel={onClose} submitting={submitting} submitLabel="Upload Proof" />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
