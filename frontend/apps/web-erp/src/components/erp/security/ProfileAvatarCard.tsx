"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { ErpButton, ErpFormSectionCard } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpImageFileTrigger } from "@/components/erp/shared/ErpImageFileTrigger";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { readValidatedImageDataUrl } from "@/components/erp/shared/imageUploadUtils";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import { extractInitials, formatDateTimeId } from "@/lib/workspace/formatters";
import { deleteProfileAvatar, updateProfileAvatar } from "@/lib/workspace/workspaceClient";

interface ProfileAvatarCardProps {
  fullName: string;
  currentAvatarUrl: string | null | undefined;
  updatedAt: string | null | undefined;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function ProfileAvatarCard({
  fullName,
  currentAvatarUrl,
  updatedAt,
  onBeforeSubmit,
  onError,
  onSuccess,
}: ProfileAvatarCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [draftDataUrl, setDraftDataUrl] = useState<string | null>(null);

  function clearDraft() {
    setDraftDataUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleFileSelect(file: File) {
    onBeforeSubmit();
    try {
      const dataUrl = await readValidatedImageDataUrl(file, {
        invalidTypeMessage: "Use a PNG, JPG, or WEBP image.",
        oversizeMessage: "Avatar image must be 2 MB or smaller.",
      });
      setDraftDataUrl(dataUrl);
    } catch (err) {
      onError(null, err instanceof Error ? err.message : "Failed to read image file.");
    }
  }

  async function handleSaveAvatar() {
    if (!draftDataUrl) return;
    await runMutation(() => updateProfileAvatar(draftDataUrl), {
      errorFallback: "Failed to save avatar.",
      onError: (res) => onError(res.data, "Failed to save avatar."),
      onSuccess: async () => {
        clearDraft();
        await onSuccess("Updated profile photo.");
      },
    });
  }

  async function handleRemoveAvatar() {
    await runMutation(() => deleteProfileAvatar(), {
      errorFallback: "Failed to remove avatar.",
      onError: (res) => onError(res.data, "Failed to remove avatar."),
      onSuccess: async () => {
        clearDraft();
        await onSuccess("Removed profile photo. Your avatar now displays your initials.");
      },
    });
  }

  const previewUrl = draftDataUrl ?? currentAvatarUrl ?? null;

  return (
    <ErpFormSectionCard
      icon={Camera}
      title="Account Avatar"
      headerBorder={false}
      className="space-y-3"
      actions={
        <ErpStatusBadge tone={currentAvatarUrl ? "mint" : "neutral"}>
          {currentAvatarUrl ? "CUSTOM" : "INITIALS"}
        </ErpStatusBadge>
      }
    >
      <p className="text-xs text-muted">
        Upload a PNG, JPG, or WEBP image (max 2 MB). The image crops to a 1:1 ratio for the
        sidebar and member list.
      </p>

      <div className="flex items-center gap-4 pt-1">
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt={`${fullName} avatar`}
            className="size-16 shrink-0 rounded-full border border-line-strong object-cover"
          />
        ) : (
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[var(--cta-bg)] font-mono text-base font-semibold text-[var(--cta-ink)]">
            {extractInitials(fullName, { pairStrategy: "first-last" })}
          </span>
        )}

        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <ErpImageFileTrigger
              id="profile-avatar-upload"
              inputRef={fileInputRef}
              label="Choose Photo"
              disabled={isPending}
              onFileSelect={handleFileSelect}
            />

            {draftDataUrl ? (
              <ErpButton
                variant="secondary"
                size="sm"
                disabled={isPending}
                onClick={clearDraft}
                className="min-h-8 border-line text-[11.5px] text-muted"
              >
                Cancel
              </ErpButton>
            ) : null}
          </div>

          <p className="text-[11px] text-muted">
            {draftDataUrl
              ? "New photo preview ready to save."
              : currentAvatarUrl && updatedAt
                ? `Last updated: ${formatDateTimeId(updatedAt)}`
                : "Currently using automatic initials from your account name."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <ErpButton
          variant="cta"
          disabled={isPending || !draftDataUrl}
          onClick={handleSaveAvatar}
          className="min-h-9"
        >
          <span>{isPending ? "Saving..." : "Save Avatar"}</span>
        </ErpButton>

        {currentAvatarUrl ? (
          <ErpButton
            variant="danger"
            disabled={isPending}
            onClick={handleRemoveAvatar}
            className="min-h-9 px-3 font-medium"
          >
            <Trash2 className="size-3.5" aria-hidden />
            <span>Remove Avatar</span>
          </ErpButton>
        ) : null}
      </div>
    </ErpFormSectionCard>
  );
}
