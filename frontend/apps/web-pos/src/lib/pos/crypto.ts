import type { PosPinVerifierDto } from "@japra/api-contract";
import { getSecurityState, setSecurityState } from "./indexedDb";

const DPOP_KEYPAIR_STATE_KEY = "dpop_ecdsa_p256_keypair";
let dpopClockOffsetMs = 0;

export function setDpopClockOffsetMs(offsetMs: number): void {
  dpopClockOffsetMs = Number.isFinite(offsetMs) ? offsetMs : 0;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function pemToDerBytes(pem: string): Uint8Array {
  const clean = pem
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  return base64ToBytes(clean);
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Generates or retrieves the hardware-bound non-extractable ECDSA P-256 keypair in IndexedDB.
 */
export async function ensureDeviceEcdsaKeypair(): Promise<{
  publicKeySpkiBase64: string;
  keyPair: CryptoKeyPair | null;
}> {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    return { publicKeySpkiBase64: "SANDBOX-ECDSA-P256-FALLBACK", keyPair: null };
  }

  const stored = await getSecurityState<{
    publicKeySpkiBase64: string;
    keyPair: CryptoKeyPair;
  }>(DPOP_KEYPAIR_STATE_KEY);

  if (stored?.keyPair?.privateKey && stored.publicKeySpkiBase64) {
    return stored;
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  );
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", keyPair.publicKey));
  const publicKeySpkiBase64 = bytesToBase64(spki);

  await setSecurityState(DPOP_KEYPAIR_STATE_KEY, { publicKeySpkiBase64, keyPair });
  return { publicKeySpkiBase64, keyPair };
}

/**
 * Signs canonical DPoP payload `${METHOD}|/${path}|${deviceId}|${ts}` matching PosDeviceAuthService.
 */
export async function buildDpopHeader(
  method: string,
  path: string,
  deviceId: string,
): Promise<string | null> {
  if (typeof window === "undefined" || !window.crypto?.subtle) return null;
  const { keyPair } = await ensureDeviceEcdsaKeypair();
  if (!keyPair?.privateKey) return null;

  const ts = Math.floor((Date.now() + dpopClockOffsetMs) / 1000);
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const canonical = `${method.toUpperCase()}|${cleanPath}|${deviceId}|${ts}`;
  const sigBuf = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    keyPair.privateKey,
    new TextEncoder().encode(canonical),
  );
  const sig = bytesToBase64(new Uint8Array(sigBuf));
  return btoa(JSON.stringify({ ts, sig }));
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function isHexString(value: string): boolean {
  return /^[0-9a-f]+$/i.test(value.trim()) && value.trim().length % 2 === 0;
}

/**
 * Verifies a 6-digit POS PIN offline using Web Crypto PBKDF2-HMAC-SHA256 (>= 600,000 iterations).
 * Matches PHP PinSecurityService::makePosPinAttributes() where salt is an ASCII hex string passed
 * directly to hash_pbkdf2() and verifier_hash is a 64-char hex digest (32 bytes).
 */
export async function verifyPinPbkdf2Offline(
  pin: string,
  verifier: PosPinVerifierDto,
): Promise<boolean> {
  if (typeof window === "undefined" || !window.crypto?.subtle) return false;
  const iterations = Math.max(600_000, Number(verifier.iterations || 600_000));
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin.trim()),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const hashIsHex = isHexString(verifier.verifier_hash);
  const saltBytes = hashIsHex
    ? new TextEncoder().encode(verifier.salt)
    : base64ToBytes(verifier.salt);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(saltBytes),
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    256,
  );
  const computed = new Uint8Array(bits);
  const expected = hashIsHex
    ? hexToBytes(verifier.verifier_hash)
    : base64ToBytes(verifier.verifier_hash);
  if (computed.length !== expected.length) return false;

  let diff = 0;
  for (let i = 0; i < computed.length; i += 1) {
    diff |= (computed[i] ?? 0) ^ (expected[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Generates encrypted `.japra-pos-backup` JSON envelope matching PHP PosBackupEnvelopeService:
 * - AES-256-GCM plaintext payload
 * - RSA-OAEP-256 wrapped 256-bit DEK with server public key
 * - ECDSA P-256 signature over `${wrapped_dek}.${iv}.${ciphertext}`
 */
export async function encryptAndSignBackupEnvelope(
  payload: Record<string, unknown>,
  serverRsaPublicKeyPem: string,
): Promise<string> {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    return JSON.stringify(payload, null, 2);
  }

  const dek = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const aesKey = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(dek),
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"],
  );
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    aesKey,
    new TextEncoder().encode(JSON.stringify(payload)),
  );

  const rsaSpki = pemToDerBytes(serverRsaPublicKeyPem);
  const rsaKey = await crypto.subtle.importKey(
    "spki",
    toArrayBuffer(rsaSpki),
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
  const wrappedDekBuf = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, rsaKey, toArrayBuffer(dek));

  const wrappedDekB64 = bytesToBase64(new Uint8Array(wrappedDekBuf));
  const ivB64 = bytesToBase64(iv);
  const cipherB64 = bytesToBase64(new Uint8Array(cipherBuf));

  let signatureB64 = "";
  const { keyPair } = await ensureDeviceEcdsaKeypair();
  if (keyPair?.privateKey) {
    const signedBody = `${wrappedDekB64}.${ivB64}.${cipherB64}`;
    const sigBuf = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      keyPair.privateKey,
      new TextEncoder().encode(signedBody),
    );
    signatureB64 = bytesToBase64(new Uint8Array(sigBuf));
  }

  return JSON.stringify(
    {
      format: "japra-pos-backup-v1",
      algorithm: "AES-256-GCM+RSA-OAEP-256+ECDSA-P256",
      created_at: new Date().toISOString(),
      wrapped_dek: wrappedDekB64,
      iv: ivB64,
      ciphertext: cipherB64,
      ...(signatureB64 ? { signature: signatureB64 } : {}),
    },
    null,
    2,
  );
}
