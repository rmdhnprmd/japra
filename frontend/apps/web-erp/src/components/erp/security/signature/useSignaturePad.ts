"use client";

import { useRef, useState, type PointerEvent } from "react";
import { readValidatedImageDataUrl } from "@/components/erp/shared/utils/imageUploadUtils";

export const SIGNATURE_CANVAS_WIDTH = 440;
export const SIGNATURE_CANVAS_HEIGHT = 160;
const MAX_UPLOAD_BYTES = 1_048_576;

interface UseSignaturePadOptions {
  onBeforeFileSelect: () => void;
  onValidationError: (message: string) => void;
}

export function useSignaturePad({
  onBeforeFileSelect,
  onValidationError,
}: UseSignaturePadOptions) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [hasCanvasStrokes, setHasCanvasStrokes] = useState(false);
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | null>(null);

  function getCanvasCoordinates(
    e: PointerEvent<HTMLCanvasElement>,
  ): { x: number; y: number } | null {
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

  async function handleFileSelect(file: File) {
    onBeforeFileSelect();
    try {
      const dataUrl = await readValidatedImageDataUrl(file, {
        maxBytes: MAX_UPLOAD_BYTES,
        invalidTypeMessage: "Use a PNG, JPG, or WEBP file.",
        oversizeMessage: "Signature image must be 1 MB or smaller.",
      });
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      setHasCanvasStrokes(false);
      setUploadedDataUrl(dataUrl);
    } catch (err) {
      onValidationError(err instanceof Error ? err.message : "Failed to read image file.");
    }
  }

  function extractPayloadDataUrl(): string | null {
    if (uploadedDataUrl) return uploadedDataUrl;
    if (hasCanvasStrokes && canvasRef.current) {
      return canvasRef.current.toDataURL("image/png");
    }
    return null;
  }

  return {
    canvasRef,
    fileInputRef,
    hasCanvasStrokes,
    uploadedDataUrl,
    hasDraftReady: Boolean(uploadedDataUrl) || hasCanvasStrokes,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    clearDraft,
    handleFileSelect,
    extractPayloadDataUrl,
  };
}
