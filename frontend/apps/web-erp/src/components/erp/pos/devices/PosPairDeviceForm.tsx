"use client";

import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpPinInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface PosPairDeviceFormProps {
  isTa: boolean;
  submitting: boolean;
  onPairDevice: (payload: {
    device_name: string;
    device_fingerprint: string;
    device_public_key: string;
    manager_pin?: string;
    online_pin?: string;
  }) => Promise<boolean>;
}

export function PosPairDeviceForm({ isTa, submitting, onPairDevice }: PosPairDeviceFormProps) {
  const [deviceName, setDeviceName] = useState("");
  const [fingerprint, setFingerprint] = useState("");
  const [publicKey, setPublicKey] = useState("ECDSA-P256-HARDWARE-PUBKEY");
  const [pin, setPin] = useState("");

  async function handlePairSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onPairDevice({
      device_name: deviceName.trim(),
      device_fingerprint: fingerprint.trim(),
      device_public_key: publicKey.trim(),
      ...(isTa ? { online_pin: pin.trim() } : { manager_pin: pin.trim() }),
    });
    if (ok) {
      setDeviceName("");
      setFingerprint("");
      setPin("");
    }
  }

  return (
    <form onSubmit={handlePairSubmit}>
      <ErpFormSectionCard title="Pair New POS Terminal" headerBorder={false}>
        <div className="mt-3 grid gap-3 md:grid-cols-5">
          <ErpFormField htmlFor="pos-pair-name" label="Terminal Name" required>
            <ErpInput
              id="pos-pair-name"
              required
              placeholder="e.g., Front Register 01"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField htmlFor="pos-pair-fp" label="Device Fingerprint" required>
            <ErpInput
              id="pos-pair-fp"
              required
              mono
              placeholder="Hardware fingerprint"
              value={fingerprint}
              onChange={(e) => setFingerprint(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField htmlFor="pos-pair-pubkey" label="ECDSA P-256 Public Key" required>
            <ErpInput
              id="pos-pair-pubkey"
              required
              mono
              placeholder="ECDSA P-256 Public Key"
              value={publicKey}
              onChange={(e) => setPublicKey(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField
            htmlFor="pos-pair-pin"
            label={isTa ? "Tenant Admin Online PIN" : "Manager POS PIN"}
            required
          >
            <ErpPinInput
              id="pos-pair-pin"
              required
              placeholder={isTa ? "6–8 digits" : "6 digits"}
              value={pin}
              onValueChange={setPin}
            />
          </ErpFormField>
          <div className="flex items-end">
            <ErpButton type="submit" variant="cta" disabled={submitting} fullWidth>
              Pair New Device
            </ErpButton>
          </div>
        </div>
      </ErpFormSectionCard>
    </form>
  );
}
