import { notify } from "@japra/ui/toast";

/** Copies plain text to the system clipboard without throwing when unavailable. */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    return false;
  }

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Copies plain text to the clipboard and displays a deduplicated toast notification
 * confirming success or reporting failure.
 */
export async function copyTextWithToast(
  text: string,
  label: string,
): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }

  const copied = await copyTextToClipboard(trimmed);
  if (copied) {
    notify.success(`${label} copied`, {
      id: "clipboard-copy",
      description: trimmed,
      duration: 2400,
    });
    return true;
  }

  notify.error(`Failed to copy ${label.toLowerCase()}`, {
    id: "clipboard-copy",
    description: "Please copy it manually.",
  });
  return false;
}
