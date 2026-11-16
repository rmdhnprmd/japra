/**
 * Client-side utility for exporting single-use 2FA backup recovery codes as a text file.
 */
export function downloadRecoveryCodesTxt(account: string, codes: readonly string[]): void {
  const body = [
    "JapraERP — Single-Use Backup Recovery Codes",
    `Account: ${account}`,
    `Generated: ${new Date().toISOString()}`,
    "",
    "Store these codes in a secure password manager. Each code works once.",
    "",
    ...codes.map((code, index) => `${String(index + 1).padStart(2, "0")}. ${code}`),
    "",
  ].join("\n");

  const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "japraerp-2fa-recovery-codes.txt";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

