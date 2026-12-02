<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\PosDevice;
use Illuminate\Http\Request;

/**
 * Verifies ECDSA P-256 signatures and X-POS-DPoP proof-of-possession headers for POS devices.
 */
final class PosDeviceCryptoVerifier
{
    public function verifyDpopHeader(PosDevice $device, Request $request, string $header): bool
    {
        $decoded = json_decode((string) base64_decode($header, true), true);
        if (! is_array($decoded)) {
            $parts = explode('.', $header, 2);
            if (count($parts) === 2) {
                $decoded = ['ts' => $parts[0], 'sig' => $parts[1]];
            }
        }

        if (! is_array($decoded) || empty($decoded['ts']) || empty($decoded['sig'])) {
            return false;
        }

        $ts = (int) $decoded['ts'];
        if (abs(time() - $ts) > 300) {
            return false;
        }

        $canonical = strtoupper($request->method()).'|/'.$request->path()."|{$device->id}|{$ts}";

        return $this->verifyEcdsaSignature($device->device_public_key, $canonical, (string) $decoded['sig']);
    }

    public function verifyEcdsaSignature(string $publicKeyPemOrBase64, string $message, string $signatureBase64): bool
    {
        $pem = $this->normalizePublicKeyPem($publicKeyPemOrBase64);
        $pubKey = openssl_pkey_get_public($pem);
        if ($pubKey === false) {
            return false;
        }

        $rawSig = base64_decode($signatureBase64, true);
        if ($rawSig === false || $rawSig === '') {
            return false;
        }

        $derSig = strlen($rawSig) === 64 ? $this->p1363ToDer($rawSig) : $rawSig;

        return openssl_verify($message, $derSig, $pubKey, OPENSSL_ALGO_SHA256) === 1;
    }

    private function normalizePublicKeyPem(string $raw): string
    {
        $trimmed = trim($raw);
        if (str_contains($trimmed, 'BEGIN PUBLIC KEY')) {
            return $trimmed;
        }

        $clean = preg_replace('/\s+/', '', $trimmed) ?? $trimmed;

        return "-----BEGIN PUBLIC KEY-----\n".chunk_split($clean, 64, "\n")."-----END PUBLIC KEY-----\n";
    }

    private function p1363ToDer(string $sig64): string
    {
        $r = substr($sig64, 0, 32);
        $s = substr($sig64, 32, 32);

        $encodeInt = static function (string $bytes): string {
            $trimmed = ltrim($bytes, "\x00");
            if ($trimmed === '') {
                $trimmed = "\x00";
            }
            if ((ord($trimmed[0]) & 0x80) !== 0) {
                $trimmed = "\x00".$trimmed;
            }

            return "\x02".chr(strlen($trimmed)).$trimmed;
        };

        $seq = $encodeInt($r).$encodeInt($s);

        return "\x30".chr(strlen($seq)).$seq;
    }
}
