"use client";

interface MemberCredentialFieldsProps {
  credentialMethod: "EMAIL" | "DIRECT_STAFF_ID";
  directStaffIdEligible: boolean;
  requiresPosPin: boolean;
  email: string;
  staffId: string;
  password: string;
  posPin: string;
  onCredentialMethodChange: (method: "EMAIL" | "DIRECT_STAFF_ID") => void;
  onEmailChange: (value: string) => void;
  onStaffIdChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onPosPinChange: (value: string) => void;
}

export function MemberCredentialFields({
  credentialMethod,
  directStaffIdEligible,
  requiresPosPin,
  email,
  staffId,
  password,
  posPin,
  onCredentialMethodChange,
  onEmailChange,
  onStaffIdChange,
  onPasswordChange,
  onPosPinChange,
}: MemberCredentialFieldsProps) {
  return (
    <div className="space-y-3 rounded-xl border border-line bg-bg/50 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[11px] font-medium text-muted">4. Credential Method:</span>
        <label className="inline-flex items-center gap-1.5 text-xs text-ink">
          <input
            type="radio"
            name="cred_method"
            checked={credentialMethod === "EMAIL"}
            onChange={() => onCredentialMethodChange("EMAIL")}
          />
          <span>Work Email</span>
        </label>
        <label
          className={`inline-flex items-center gap-1.5 text-xs ${
            directStaffIdEligible ? "text-ink" : "opacity-45"
          }`}
        >
          <input
            type="radio"
            name="cred_method"
            disabled={!directStaffIdEligible}
            checked={credentialMethod === "DIRECT_STAFF_ID"}
            onChange={() => onCredentialMethodChange("DIRECT_STAFF_ID")}
          />
          <span>Direct Staff ID (Cashier &amp; Warehouse Staff Only)</span>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {credentialMethod === "EMAIL" ? (
          <div>
            <label className="mb-1 block text-[11px] text-muted">Work Email (Globally Unique)</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              placeholder="staff@company.co.id"
              className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            />
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-[11px] text-muted">Staff ID (Unique per Tenant)</label>
            <input
              type="text"
              required
              value={staffId}
              onChange={(e) => onStaffIdChange(e.target.value)}
              placeholder="KSR-01"
              className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
            />
          </div>
        )}
        <div>
          <label className="mb-1 block text-[11px] text-muted">
            Initial Password (min. 8 alphanumeric characters)
          </label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            placeholder="Staff1234"
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>
        {requiresPosPin ? (
          <div>
            <label className="mb-1 block text-[11px] text-muted">6-Digit POS PIN</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={posPin}
              onChange={(e) => onPosPinChange(e.target.value.replace(/\D/g, ""))}
              placeholder="482910"
              className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
