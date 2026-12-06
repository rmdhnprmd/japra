"use client";

import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils";

interface TotpQrCodeProps {
  otpAuthUri: string;
  size?: number;
  className?: string;
}

/**
 * Renders a scannable RFC 6238 otpauth:// QR code with a guaranteed white quiet zone
 * so authenticator apps (Google Authenticator, Authy, 1Password) scan reliably in both light and dark themes.
 */
export function TotpQrCode({ otpAuthUri, size = 144, className }: TotpQrCodeProps) {
  return (
    <div
      className={cn(
        "flex w-fit shrink-0 items-center justify-center rounded-lg border border-line bg-white p-2",
        className,
      )}
    >
      <QRCodeSVG
        value={otpAuthUri}
        size={size}
        level="M"
        marginSize={1}
        bgColor="#ffffff"
        fgColor="#16132b"
        title="Scan QR code with your authenticator app"
      />
    </div>
  );
}
