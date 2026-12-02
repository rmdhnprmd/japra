export const DEFAULT_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

interface ValidateImageOptions {
  maxBytes?: number;
  invalidTypeMessage?: string;
  oversizeMessage?: string;
}

/**
 * Validates a PNG/JPG/WEBP image file and reads it as a base64 Data URL.
 */
export function readValidatedImageDataUrl(
  file: File,
  {
    maxBytes = DEFAULT_IMAGE_MAX_BYTES,
    invalidTypeMessage = "Please choose a PNG, JPG, or WEBP image file.",
    oversizeMessage = "Image exceeds the 2 MB upload limit.",
  }: ValidateImageOptions = {},
): Promise<string> {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return Promise.reject(new Error(invalidTypeMessage));
  }
  if (file.size > maxBytes) {
    return Promise.reject(new Error(oversizeMessage));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read image file."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}
