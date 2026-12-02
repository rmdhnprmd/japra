<?php

declare(strict_types=1);

namespace App\Services\Pos;

use Illuminate\Support\Facades\Storage;

/**
 * Manages the server RSA-OAEP-256 keypair and unwraps AES-256-GCM Data Encryption Keys
 * for `.japra-pos-backup` emergency recovery envelopes.
 */
final class PosBackupRsaKeypairCrypto
{
    private const KEYPAIR_PATH = 'pos/server_backup_rsa_keypair.json';

    public function getServerPublicKeyPem(): string
    {
        return $this->ensureKeypair()['public'];
    }

    /**
     * RFC 8017 EME-OAEP Decode with SHA-256 & MGF1-SHA256 using raw RSA modular exponentiation.
     */
    public function unwrapDekOaepSha256(string $encryptedDek): ?string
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
