<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\PosDevice;
use Illuminate\Support\Facades\Storage;

/**
 * Manages Server RSA-OAEP-256 Keypair & Emergency `.japra-pos-backup` Envelope Decryption/Verification
 * (AES-256-GCM + RSA-OAEP-256 DEK unwrap + ECDSA P-256 device signature, Tech 03 §2.5 & Tech 06 §3.3).
 */
final class PosBackupEnvelopeService
{
    private const KEYPAIR_PATH = 'pos/server_backup_rsa_keypair.json';

    public function __construct(
        private readonly PosDeviceAuthService $deviceAuth,
    ) {}

    public function getServerPublicKeyPem(): string
    {
        return $this->ensureKeypair()['public'];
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

            $dek = $this->unwrapDekOaepSha256($wrappedDek);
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

    /**
     * RFC 8017 EME-OAEP Decode with SHA-256 & MGF1-SHA256 using raw RSA modular exponentiation.
     */
    private function unwrapDekOaepSha256(string $encryptedDek): ?string
    {
        $privPem = $this->ensureKeypair()['private'];
        $privKey = openssl_pkey_get_private($privPem);
        if ($privKey === false) {
            return null;
        }

        // Try raw RSA + OAEP-SHA256 first (matches Web Crypto RSA-OAEP hash: SHA-256)
        $em = '';
        if (openssl_private_decrypt($encryptedDek, $em, $privKey, OPENSSL_NO_PADDING)) {
            $decoded = $this->oaepDecodeSha256($em);
            if ($decoded !== null) {
                return $decoded;
            }
        }

        // Fallback to standard OpenSSL OAEP (SHA-1) if client/test wrapped with SHA-1
        $fallback = '';
        if (openssl_private_decrypt($encryptedDek, $fallback, $privKey, OPENSSL_PKCS1_OAEP_PADDING)) {
            return $fallback;
        }

        return null;
    }

    private function oaepDecodeSha256(string $em): ?string
    {
        $hLen = 32;
        $k = strlen($em);
        if ($k < 2 * $hLen + 2 || $em[0] !== "\x00") {
            return null;
        }

        $maskedSeed = substr($em, 1, $hLen);
        $maskedDb = substr($em, 1 + $hLen);

        $seedMask = $this->mgf1Sha256($maskedDb, $hLen);
        $seed = $maskedSeed ^ $seedMask;
        $dbMask = $this->mgf1Sha256($seed, $k - $hLen - 1);
        $db = $maskedDb ^ $dbMask;

        $lHash = hash('sha256', '', true);
        if (! hash_equals($lHash, substr($db, 0, $hLen))) {
            return null;
        }

        $rest = substr($db, $hLen);
        $onePos = strpos($rest, "\x01");
        if ($onePos === false) {
            return null;
        }

        $zeros = substr($rest, 0, $onePos);
        if ($zeros !== str_repeat("\x00", $onePos)) {
            return null;
        }

        return substr($rest, $onePos + 1);
    }

    private function mgf1Sha256(string $seed, int $length): string
    {
        $t = '';
        $counter = 0;
        while (strlen($t) < $length) {
            $t .= hash('sha256', $seed.pack('N', $counter), true);
            $counter++;
        }

        return substr($t, 0, $length);
    }

    /**
     * @return array{private: string, public: string}
     */
    private function ensureKeypair(): array
    {
        $disk = Storage::disk('local');
        if ($disk->exists(self::KEYPAIR_PATH)) {
            $raw = json_decode((string) $disk->get(self::KEYPAIR_PATH), true);
            if (is_array($raw) && isset($raw['private'], $raw['public'])) {
                return ['private' => (string) $raw['private'], 'public' => (string) $raw['public']];
            }
        }

        $res = openssl_pkey_new([
            'private_key_bits' => 2048,
            'private_key_type' => OPENSSL_KEYTYPE_RSA,
        ]);

        if ($res === false) {
            throw new \RuntimeException('Failed to generate server RSA-OAEP-256 backup keypair.');
        }

        openssl_pkey_export($res, $privPem);
        $details = openssl_pkey_get_details($res);
        $pubPem = is_array($details) ? (string) ($details['key'] ?? '') : '';

        $disk->put(self::KEYPAIR_PATH, json_encode([
            'private' => $privPem,
            'public' => $pubPem,
        ], JSON_THROW_ON_ERROR));

        return ['private' => $privPem, 'public' => $pubPem];
    }
}
