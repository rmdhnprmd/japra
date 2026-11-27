"use client";

import { Camera, Trash2, Upload } from "lucide-react";
import { useRef, useState, useTransition, type ChangeEvent } from "react";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { deleteProfileAvatar, updateProfileAvatar } from "@/lib/workspace/workspaceClient";

interface ProfileAvatarCardProps {
  fullName: string;
  currentAvatarUrl: string | null | undefined;
  updatedAt: string | null | undefined;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

const MAX_UPLOAD_BYTES = 2_097_152; // 2 MB

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JE";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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
  const [isPending, startTransition] = useTransition();
  const [draftDataUrl, setDraftDataUrl] = useState<string | null>(null);

  function clearDraft() {
    setDraftDataUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    onBeforeSubmit();
    if (!["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.type)) {
      onError(null, "Use a PNG, JPG, or WEBP image.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      onError(null, "Avatar image must be 2 MB or smaller.");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraftDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSaveAvatar() {
    if (!draftDataUrl) return;
    onBeforeSubmit();
    startTransition(async () => {
      const res = await updateProfileAvatar(draftDataUrl);
      if (!res.ok) {
        onError(res.data, "Failed to save avatar.");
        return;
      }
      clearDraft();
      await onSuccess("Updated profile photo.");
    });
  }

  function handleRemoveAvatar() {
    onBeforeSubmit();
    startTransition(async () => {
      const res = await deleteProfileAvatar();
      if (!res.ok) {
        onError(res.data, "Failed to remove avatar.");
        return;
      }
      clearDraft();
      await onSuccess("Removed profile photo. Your avatar now displays your initials.");
    });
  }

  const previewUrl = draftDataUrl ?? currentAvatarUrl ?? null;

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
          <Camera className="size-4 text-accent" aria-hidden />
          <span>Account Avatar</span>
        </h2>
        <span
          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
            currentAvatarUrl
              ? "bg-tint-mint text-[var(--tint-ink-mint)]"
              : "bg-bg text-muted"
          }`}
        >
          {currentAvatarUrl ? "CUSTOM" : "INITIALS"}
        </span>
      </div>
      <p className="text-xs text-muted">
        Upload a PNG, JPG, or WEBP image (max 2 MB). The image crops to a 1:1 ratio for the sidebar and member list.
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
            {getInitials(fullName)}
          </span>
        )}

        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              id="profile-avatar-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="sr-only"
            />
            <label
              htmlFor="profile-avatar-upload"
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-bg px-3 text-[11.5px] font-medium text-ink transition hover:border-accent"
            >
              <Upload className="size-3.5 text-muted" aria-hidden />
              <span>Choose Photo</span>
            </label>

            {draftDataUrl ? (
              <button
                type="button"
                disabled={isPending}
                onClick={clearDraft}
                className="inline-flex min-h-8 items-center rounded-lg border border-line px-2.5 text-[11.5px] text-muted hover:text-ink disabled:opacity-50"
              >
                Cancel
              </button>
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
        <button
          type="button"
          disabled={isPending || !draftDataUrl}
          onClick={handleSaveAvatar}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
        >
          <span>{isPending ? "Saving..." : "Save Avatar"}</span>
        </button>

        {currentAvatarUrl ? (
          <button
            type="button"
            disabled={isPending}
            onClick={handleRemoveAvatar}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-danger-border bg-danger-soft px-3 text-xs font-medium text-danger-ink disabled:opacity-50"
          >
            <Trash2 className="size-3.5" aria-hidden />
            <span>Remove Avatar</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
