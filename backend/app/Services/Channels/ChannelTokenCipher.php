<?php

declare(strict_types=1);

namespace App\Services\Channels;

use RuntimeException;

/**
 * Envelope AES-256-GCM cipher for OAuth2 marketplace tokens stored in sales_channel_connections.encrypted_tokens (BYTEA).
 */
final class ChannelTokenCipher
{
    private const CIPHER = 'aes-256-gcm';

    /**
     * @param  array<string, mixed>  $tokens
     */
    public function encrypt(array $tokens): string
    {
        $key = $this->deriveKey();
        $iv = random_bytes(12);
        $tag = '';
        $plaintext = json_encode($tokens, JSON_THROW_ON_ERROR);
        $ciphertext = openssl_encrypt($plaintext, self::CIPHER, $key, OPENSSL_RAW_DATA, $iv, $tag);

        if ($ciphertext === false) {
            throw new RuntimeException('Failed to encrypt sales channel OAuth2 tokens.');
        }

        return base64_encode($iv.$tag.$ciphertext);
    }

    /**
     * @return array<string, mixed>
     */
    public function decrypt(mixed $stored): array
    {
        if (is_resource($stored)) {
            $stored = stream_get_contents($stored);
        }

        $encoded = (string) $stored;
        if (str_starts_with($encoded, '\\x')) {
            $hexDecoded = hex2bin(substr($encoded, 2));
            $encoded = $hexDecoded !== false ? $hexDecoded : $encoded;
        }

        $raw = base64_decode($encoded, true);
        if ($raw === false || strlen($raw) <= 28) {
            throw new RuntimeException('Corrupted encrypted sales channel token payload.');
        }

        $iv = substr($raw, 0, 12);
        $tag = substr($raw, 12, 16);
        $ciphertext = substr($raw, 28);
        $plaintext = openssl_decrypt($ciphertext, self::CIPHER, $this->deriveKey(), OPENSSL_RAW_DATA, $iv, $tag);

        if ($plaintext === false) {
            throw new RuntimeException('Failed to decrypt sales channel OAuth2 tokens.');
        }

        /** @var array<string, mixed> $decoded */
        $decoded = json_decode($plaintext, true, 512, JSON_THROW_ON_ERROR);

        return $decoded;
    }

    private function deriveKey(): string
    {
        $appKey = trim((string) config('app.key', ''));
        if ($appKey === '') {
            throw new RuntimeException('Application encryption key (APP_KEY) is not configured for sales channel tokens.');
        }

        return hash('sha256', 'japra-sales-channel-kms-v1:'.$appKey, true);
    }
}
