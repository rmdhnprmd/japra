<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\PosDevice;

/**
 * Manages Server RSA-OAEP-256 Keypair & Emergency `.japra-pos-backup` Envelope Decryption/Verification
 * (AES-256-GCM + RSA-OAEP-256 DEK unwrap + ECDSA P-256 device signature, Tech 03 §2.5 & Tech 06 §3.3).
 */
final class PosBackupEnvelopeService
{
    public function __construct(
        private readonly PosDeviceAuthService $deviceAuth,
        private readonly PosBackupRsaKeypairCrypto $rsaCrypto,
    ) {}

    public function getServerPublicKeyPem(): string
    {
        return $this->rsaCrypto->getServerPublicKeyPem();
    }

    /**
     * Unpacks and verifies either:
     * 1) Full Web Crypto encrypted envelope (`AES-256-GCM` + `RSA-OAEP-256` wrapped DEK + `ECDSA P-256` signature), or
     * 2) Structured plaintext/signed backup payload (fallback for test fixtures).
     *
     * @return array{ok: true, payload: array<string, mixed>, envelope_verified: bool}|array{ok: false, error: string, message: string}
     */
    public function unpack(string $rawContent, PosDevice $device): array
    {
        $decoded = json_decode($rawContent, true);
        if (! is_array($decoded)) {
            return [
                'ok' => false,
                'error' => 'INVALID_BACKUP_FORMAT',
                'message' => 'Backup file is not valid .japra-pos-backup JSON envelope.',
            ];
        }

        // Encrypted envelope format (mandatory AES-256-GCM + RSA-OAEP-256 + ECDSA P-256 signature)
        if (isset($decoded['wrapped_dek'], $decoded['iv'], $decoded['ciphertext'])) {
            if (empty($decoded['signature']) || ! is_string($decoded['signature'])) {
                return [
                    'ok' => false,
                    'error' => 'MISSING_BACKUP_SIGNATURE',
                    'message' => 'ECDSA P-256 device signature is required for .japra-pos-backup recovery.',
                ];
            }

            $signedBody = (string) ($decoded['wrapped_dek'].'.'.$decoded['iv'].'.'.$decoded['ciphertext']);
            if (! $this->deviceAuth->verifyEcdsaSignature($device->device_public_key, $signedBody, $decoded['signature'])) {
                return [
                    'ok' => false,
                    'error' => 'INVALID_BACKUP_SIGNATURE',
                    'message' => 'ECDSA P-256 signature verification failed for .japra-pos-backup file.',
                ];
            }

            $wrappedDek = base64_decode((string) $decoded['wrapped_dek'], true);
            $iv = base64_decode((string) $decoded['iv'], true);
            $cipherWithTag = base64_decode((string) $decoded['ciphertext'], true);

            if ($wrappedDek === false || $iv === false || $cipherWithTag === false || strlen($cipherWithTag) <= 16) {
                return [
                    'ok' => false,
                    'error' => 'CORRUPT_BACKUP_CIPHERTEXT',
                    'message' => 'Encrypted backup envelope is corrupted or truncated.',
                ];
            }

            $dek = $this->rsaCrypto->unwrapDekOaepSha256($wrappedDek);
            if ($dek === null) {
                return [
                    'ok' => false,
                    'error' => 'BACKUP_DEK_UNWRAP_FAILED',
                    'message' => 'Failed to unwrap AES-256-GCM Data Encryption Key using server RSA-OAEP-256 private key.',
                ];
            }

            $tag = substr($cipherWithTag, -16);
            $ciphertext = substr($cipherWithTag, 0, -16);
            $plaintext = openssl_decrypt($ciphertext, 'aes-256-gcm', $dek, OPENSSL_RAW_DATA, $iv, $tag);
            if ($plaintext === false) {
                return [
                    'ok' => false,
                    'error' => 'BACKUP_AES_GCM_DECRYPT_FAILED',
                    'message' => 'AES-256-GCM authentication tag verification failed.',
                ];
            }

            $inner = json_decode($plaintext, true);
            if (! is_array($inner)) {
                return [
                    'ok' => false,
                    'error' => 'CORRUPT_BACKUP_PAYLOAD',
                    'message' => 'Decrypted backup payload is not valid JSON.',
                ];
            }

            return ['ok' => true, 'payload' => $inner, 'envelope_verified' => true];
        }

        return [
            'ok' => false,
            'error' => 'UNENCRYPTED_BACKUP_REJECTED',
            'message' => 'Plaintext .japra-pos-backup payloads are not accepted. Export a signed encrypted backup from the POS device.',
        ];
    }
}
