"use client";

import { CheckCircle2, Eraser, PenLine, Trash2, Upload } from "lucide-react";
import { useRef, useState, useTransition, type ChangeEvent, type PointerEvent } from "react";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { deleteProfileSignature, updateProfileSignature } from "@/lib/workspace/workspaceClient";

interface DigitalSignatureCardProps {
  currentSignatureUrl: string | null | undefined;
  updatedAt: string | null | undefined;
  roles: string[];
  isDeputy?: boolean;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

const CANVAS_WIDTH = 440;
const CANVAS_HEIGHT = 160;
const MAX_UPLOAD_BYTES = 1_048_576;

export function DigitalSignatureCard({
  currentSignatureUrl,
  updatedAt,
  roles,
  isDeputy = false,
  onBeforeSubmit,
  onError,
  onSuccess,
}: DigitalSignatureCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [isPending, startTransition] = useTransition();
  const [hasCanvasStrokes, setHasCanvasStrokes] = useState(false);
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | null>(null);

  function getCanvasCoordinates(e: PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  function handlePointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const point = getCanvasCoordinates(e);
    if (!canvas || !point) return;

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPointRef.current = point;
    setUploadedDataUrl(null);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#09090b";
    ctx.beginPath();
    ctx.arc(point.x, point.y, 1.35, 0, Math.PI * 2);
    ctx.fill();
    setHasCanvasStrokes(true);
  }

  function handlePointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const point = getCanvasCoordinates(e);
    const prev = lastPointRef.current;
    if (!canvas || !point || !prev) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.strokeStyle = "#09090b";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();

    lastPointRef.current = point;
    setHasCanvasStrokes(true);
  }

  function handlePointerUp(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    drawingRef.current = false;
    lastPointRef.current = null;
  }

  function clearDraft() {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasCanvasStrokes(false);
    setUploadedDataUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    onBeforeSubmit();
    if (!["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.type)) {
      onError(null, "Use a PNG, JPG, or WEBP file.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      onError(null, "Signature image must be 1 MB or smaller.");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      setHasCanvasStrokes(false);
      setUploadedDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function handleSaveSignature() {
    onBeforeSubmit();

    let payloadDataUrl: string | null = uploadedDataUrl;
    if (!payloadDataUrl && hasCanvasStrokes && canvasRef.current) {
      payloadDataUrl = canvasRef.current.toDataURL("image/png");
    }

    if (!payloadDataUrl) {
      onError(null, "Draw your signature on the canvas or upload an image first.");
      return;
    }

    startTransition(async () => {
      const res = await updateProfileSignature(payloadDataUrl);
      if (!res.ok) {
        onError(res.data, "Failed to save digital signature.");
        return;
      }
      clearDraft();
      await onSuccess("Saved digital signature. It attaches automatically to POs and approvals.");
    });
  }

  function handleRemoveSignature() {
    onBeforeSubmit();
    startTransition(async () => {
      const res = await deleteProfileSignature();
      if (!res.ok) {
        onError(res.data, "Failed to delete digital signature.");
        return;
      }
      clearDraft();
      await onSuccess("Deleted digital signature from your profile.");
    });
  }

  const hasDraftReady = Boolean(uploadedDataUrl) || hasCanvasStrokes;
  const roleBadges = isDeputy ? [...roles, "DEPUTY_APPROVER"] : roles;

  return (
    <section
      id="signature"
      className="space-y-4 rounded-2xl border border-line bg-surface p-5 lg:col-span-2"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
            <PenLine className="size-4 text-accent" aria-hidden />
            <span>Digital Signature (PO &amp; Approval Authorization)</span>
          </h2>
          <p className="text-xs text-muted">
            For document creators and approvers. Your saved signature attaches automatically when
            you save a PO draft, submit a PO, or approve a PO.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {roleBadges.map((roleCode) => (
            <span
              key={roleCode}
              className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] text-ink"
            >
              {roleCode}
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink">
              {uploadedDataUrl
                ? "Signature File Preview (Unsaved)"
                : "Draw New Signature"}
            </p>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="sr-only"
                id="signature-file-upload"
              />
              <label
                htmlFor="signature-file-upload"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-bg px-2.5 py-1 text-[11px] font-medium text-ink transition hover:border-accent"
              >
                <Upload className="size-3.5 text-muted" aria-hidden />
                <span>Upload PNG / JPG</span>
              </label>
              <button
                type="button"
                disabled={isPending || !hasDraftReady}
                onClick={clearDraft}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11px] text-muted transition hover:text-ink disabled:opacity-45"
              >
                <Eraser className="size-3.5" aria-hidden />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-dashed border-zinc-400 bg-white">
            {uploadedDataUrl ? (
              <div className="flex h-40 w-full items-center justify-center p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={uploadedDataUrl}
                  alt="Uploaded signature preview"
                  className="max-h-32 max-w-full object-contain"
                />
              </div>
            ) : (
              <>
                <canvas
                  ref={canvasRef}
                  width={CANVAS_WIDTH}
                  height={CANVAS_HEIGHT}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="block h-40 w-full cursor-crosshair touch-none"
                />
                {!hasCanvasStrokes ? (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-center text-zinc-400 select-none">
                    <span className="text-xs font-medium">Draw your signature in this white area</span>
                    <span className="text-[10.5px]">Or click Upload PNG / JPG to upload a scanned image</span>
                  </div>
                ) : null}
                <div className="pointer-events-none absolute inset-x-10 bottom-6 border-b border-zinc-300/80" />
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPending || !hasDraftReady}
              onClick={handleSaveSignature}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
            >
              <PenLine className="size-3.5" aria-hidden />
              <span>{isPending ? "Saving..." : "Save Signature"}</span>
            </button>

            {currentSignatureUrl ? (
              <button
                type="button"
                disabled={isPending}
                onClick={handleRemoveSignature}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-danger-border bg-danger-soft px-3 text-xs font-medium text-danger-ink disabled:opacity-50"
              >
                <Trash2 className="size-3.5" aria-hidden />
                <span>Delete Signature</span>
              </button>
            ) : null}
          </div>
        </div>

        <div className="space-y-2 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink">Current Active Signature</p>
            {currentSignatureUrl ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-tint-mint px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--tint-ink-mint)]">
                <CheckCircle2 className="size-3" aria-hidden />
                Saved
              </span>
            ) : (
              <span className="rounded-full bg-tint-peach px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--tint-ink-peach)]">
                Not Set
              </span>
            )}
          </div>

          <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-line bg-white p-4">
            {currentSignatureUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentSignatureUrl}
                alt="Active digital signature"
                className="max-h-28 max-w-full object-contain"
              />
            ) : (
              <p className="text-center text-xs text-zinc-400">
                No signature saved. Draft POs and approvals appear without a signature image.
              </p>
            )}
          </div>

          <p className="text-[11px] text-muted">
            {currentSignatureUrl && updatedAt
              ? `Last updated: ${formatDateTimeId(updatedAt)}`
              : "Use black or dark ink on a transparent or clean white background."}
          </p>
        </div>
      </div>
    </section>
  );
}
