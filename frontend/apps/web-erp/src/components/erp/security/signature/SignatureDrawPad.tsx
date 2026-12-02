"use client";

import { Eraser, PenLine, Trash2 } from "lucide-react";
import type { PointerEvent, RefObject } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpImageFileTrigger } from "@/components/erp/shared/forms/ErpImageFileTrigger";
import {
  SIGNATURE_CANVAS_HEIGHT,
  SIGNATURE_CANVAS_WIDTH,
} from "./useSignaturePad";

interface SignatureDrawPadProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  hasCanvasStrokes: boolean;
  uploadedDataUrl: string | null;
  hasDraftReady: boolean;
  hasCurrentSignature: boolean;
  isPending: boolean;
  onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLCanvasElement>) => void;
  onPointerUp: (e: PointerEvent<HTMLCanvasElement>) => void;
  onFileSelect: (file: File) => void | Promise<void>;
  onClear: () => void;
  onSave: () => void;
  onDelete: () => void;
}

export function SignatureDrawPad({
  canvasRef,
  fileInputRef,
  hasCanvasStrokes,
  uploadedDataUrl,
  hasDraftReady,
  hasCurrentSignature,
  isPending,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onFileSelect,
  onClear,
  onSave,
  onDelete,
}: SignatureDrawPadProps) {
  return (
    <div className="space-y-3 lg:col-span-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-ink">
          {uploadedDataUrl ? "Signature File Preview (Unsaved)" : "Draw New Signature"}
        </p>
        <div className="flex items-center gap-2">
          <ErpImageFileTrigger
            id="signature-file-upload"
            inputRef={fileInputRef}
            label="Upload PNG / JPG"
            size="compact"
            onFileSelect={onFileSelect}
          />
          <ErpButton
            variant="secondary"
            size="sm"
            disabled={isPending || !hasDraftReady}
            onClick={onClear}
            className="gap-1 bg-transparent px-2.5 py-1 text-[11px] text-muted hover:text-ink"
          >
            <Eraser className="size-3.5" aria-hidden />
            <span>Clear</span>
          </ErpButton>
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
              width={SIGNATURE_CANVAS_WIDTH}
              height={SIGNATURE_CANVAS_HEIGHT}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="block h-40 w-full cursor-crosshair touch-none"
            />
            {!hasCanvasStrokes ? (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-center text-zinc-400 select-none">
                <span className="text-xs font-medium">
                  Draw your signature in this white area
                </span>
                <span className="text-[10.5px]">
                  Or click Upload PNG / JPG to upload a scanned image
                </span>
              </div>
            ) : null}
            <div className="pointer-events-none absolute inset-x-10 bottom-6 border-b border-zinc-300/80" />
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ErpButton
          variant="cta"
          disabled={isPending || !hasDraftReady}
          onClick={onSave}
          className="min-h-9"
        >
          <PenLine className="size-3.5" aria-hidden />
          <span>{isPending ? "Saving..." : "Save Signature"}</span>
        </ErpButton>

        {hasCurrentSignature ? (
          <ErpButton
            variant="danger"
            disabled={isPending}
            onClick={onDelete}
            className="min-h-9 px-3 font-medium"
          >
            <Trash2 className="size-3.5" aria-hidden />
            <span>Delete Signature</span>
          </ErpButton>
        ) : null}
      </div>
    </div>
  );
}
