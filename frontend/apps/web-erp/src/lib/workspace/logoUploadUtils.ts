const ALLOWED_LOGO_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MAX_LOGO_WIDTH = 512;
const MAX_LOGO_HEIGHT = 256;

export async function resizeLogoFileToDataUrl(file: File): Promise<string> {
  if (!ALLOWED_LOGO_MIMES.has(file.type.toLowerCase())) {
    throw new Error("Unsupported image type. Please upload a PNG, JPEG, or WEBP file.");
  }
  if (file.size <= 0 || file.size > MAX_LOGO_BYTES) {
    throw new Error("Logo file size must not exceed 2 MB.");
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Could not read the selected image file."));
      image.src = objectUrl;
    });

    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    if (srcWidth < 16 || srcHeight < 16) {
      throw new Error("Logo image must be at least 16 x 16 pixels.");
    }

    const scale = Math.min(
      1,
      MAX_LOGO_WIDTH / srcWidth,
      MAX_LOGO_HEIGHT / srcHeight,
    );
    const targetWidth = Math.max(1, Math.round(srcWidth * scale));
    const targetHeight = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser canvas 2D context is unavailable.");
    }

    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
