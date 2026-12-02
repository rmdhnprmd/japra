"use client";

import type { PosDeviceDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpFileTrigger } from "@/components/erp/shared/forms/ErpFileTrigger";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface PosBackupImportFormProps {
  devices: PosDeviceDto[];
  submitting: boolean;
  onImportBackup: (payload: {
    device_id: string;
    backup_content: string;
    notes?: string;
  }) => Promise<boolean>;
}

export function PosBackupImportForm({
  devices,
  submitting,
  onImportBackup,
}: PosBackupImportFormProps) {
  const [deviceId, setDeviceId] = useState(devices[0]?.id ?? "");
  const [backupContent, setBackupContent] = useState("");
  const [notes, setNotes] = useState("");

  async function handleFileSelect(file: File) {
    setBackupContent(await file.text());
  }

  async function handleImportSubmit(e: FormEvent) {
    e.preventDefault();
    const targetDevice = deviceId || devices[0]?.id || "";
    if (!targetDevice || !backupContent.trim()) return;
    const ok = await onImportBackup({
      device_id: targetDevice,
      backup_content: backupContent.trim(),
      notes: notes.trim() || undefined,
    });
    if (ok) {
      setBackupContent("");
      setNotes("");
    }
  }

  return (
    <form onSubmit={handleImportSubmit}>
      <ErpFormSectionCard
        title="Import Emergency Recovery File (.japra-pos-backup)"
        description="Decrypt AES-256-GCM + RSA-OAEP envelopes and verify device ECDSA P-256 signatures (remains accessible during Hard Suspension)."
        headerBorder={false}
        actions={
          <ErpFileTrigger
            accept=".japra-pos-backup,.json"
            label="Choose .japra-pos-backup File"
            disabled={submitting}
            onFileSelect={handleFileSelect}
          />
        }
      >
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <ErpFormField htmlFor="pos-backup-device" label="Target POS Device" required>
              <ErpSelect
                id="pos-backup-device"
                required
                value={deviceId || devices[0]?.id || ""}
                onChange={(e) => setDeviceId(e.target.value)}
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.device_name} ({d.branch_code ?? d.branch_name}) · {formatEnumLabel(d.status)}
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
            <ErpFormField htmlFor="pos-backup-notes" label="Recovery Import Notes">
              <ErpInput
                id="pos-backup-notes"
                placeholder="Optional recovery notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </ErpFormField>
          </div>

          <ErpFormField htmlFor="pos-backup-envelope" label="Encrypted Backup JSON Envelope" required>
            <ErpTextarea
              id="pos-backup-envelope"
              rows={4}
              required
              placeholder="Paste encrypted .japra-pos-backup JSON envelope here..."
              value={backupContent}
              onChange={(e) => setBackupContent(e.target.value)}
              className="font-mono text-[11px]"
            />
          </ErpFormField>

          <ErpButton type="submit" disabled={submitting || !backupContent.trim()}>
            Decrypt &amp; Import to Quarantine
          </ErpButton>
        </div>
      </ErpFormSectionCard>
    </form>
  );
}