<?php

declare(strict_types=1);

namespace App\Services\Pdf;

/**
 * Pure-PHP ISO 32000-1 §7.6 PDF Standard Security Handler (V=2, R=3, RC4-128).
 * Encrypts stream payloads without external CLI dependencies (`qpdf`/`pdftk`),
 * avoiding OpenSSL legacy provider issues in PHP 8.4+.
 */
final class PdfEncryptionHelper
{
    private const PADDING = "\x28\xBF\x4E\x5E\x4E\x75\x8A\x41\x64\x00\x4E\x56\xFF\xFA\x01\x08\x2E\x2E\x00\xB6\xD0\x68\x3E\x80\x2F\x0C\xA9\xFE\x64\x53\x69\x7A";

    /**
     * Derives PDF R=3 encryption parameters (/O, /U, /P, /ID) and the 16-byte file key.
     *
     * @return array{
     *   file_id: string,
     *   file_id_hex: string,
     *   encryption_key: string,
     *   o_hex: string,
     *   u_hex: string,
     *   permissions: int
     * }
     */
    public static function deriveParameters(string $userPassword, ?string $ownerPassword = null, ?string $fileId = null): array
    {
        $resolvedFileId = $fileId !== null && strlen($fileId) === 16 ? $fileId : random_bytes(16);
        $resolvedOwner = ($ownerPassword !== null && $ownerPassword !== '')
            ? $ownerPassword
            : ($userPassword.'_JAPRA_OWNER');
        $permissions = -4; // Print/read permitted for authenticated user; structure locked

        $paddedOwner = self::padPassword($resolvedOwner);
        $ownerHash = hash('md5', $paddedOwner, true);
        for ($i = 0; $i < 50; $i++) {
            $ownerHash = hash('md5', $ownerHash, true);
        }
        $ownerRc4Key = substr($ownerHash, 0, 16);

        $paddedUser = self::padPassword($userPassword);
        $ownerValue = self::rc4($ownerRc4Key, $paddedUser);
        for ($i = 1; $i <= 19; $i++) {
            $ownerValue = self::rc4(self::xorKey($ownerRc4Key, $i), $ownerValue);
        }

        $encryptionKey = self::computeFileEncryptionKey($paddedUser, $ownerValue, $permissions, $resolvedFileId);

        $userHash = hash('md5', self::PADDING.$resolvedFileId, true);
        $userEnc = self::rc4($encryptionKey, $userHash);
        for ($i = 1; $i <= 19; $i++) {
            $userEnc = self::rc4(self::xorKey($encryptionKey, $i), $userEnc);
        }
        $userValue = $userEnc.str_repeat("\x00", 16);

        return [
            'file_id' => $resolvedFileId,
            'file_id_hex' => bin2hex($resolvedFileId),
            'encryption_key' => $encryptionKey,
            'o_hex' => bin2hex($ownerValue),
            'u_hex' => bin2hex($userValue),
            'permissions' => $permissions,
        ];
    }

    public static function buildEncryptDictionary(string $oHex, string $uHex, int $permissions): string
    {
        return sprintf(
            '<< /Filter /Standard /V 2 /R 3 /Length 128 /P %d /O <%s> /U <%s> >>',
            $permissions,
            $oHex,
            $uHex,
        );
    }

    public static function cryptObjectData(int $objectId, string $encryptionKey, string $data): string
    {
        $objBytes = substr(pack('V', $objectId), 0, 3);
        $genBytes = "\x00\x00";
        $objectKey = substr(hash('md5', $encryptionKey.$objBytes.$genBytes, true), 0, 16);

        return self::rc4($objectKey, $data);
    }

    /**
     * Verifies a user password against raw PDF encryption parameters (/O, /U, /P, /ID)
     * and returns the derived file key if valid (or null if incorrect).
     */
    public static function verifyUserPassword(
        string $candidatePassword,
        string $oHex,
        string $uHex,
        int $permissions,
        string $fileIdHex,
    ): ?string {
        $ownerValue = @hex2bin($oHex);
        $userValue = @hex2bin($uHex);
        $fileId = @hex2bin($fileIdHex);
        if (! is_string($ownerValue) || ! is_string($userValue) || ! is_string($fileId) || strlen($fileId) !== 16) {
            return null;
        }

        $encryptionKey = self::computeFileEncryptionKey(
            self::padPassword($candidatePassword),
            $ownerValue,
            $permissions,
            $fileId,
        );

        $expectedHash = hash('md5', self::PADDING.$fileId, true);
        $uEnc = self::rc4($encryptionKey, $expectedHash);
        for ($i = 1; $i <= 19; $i++) {
            $uEnc = self::rc4(self::xorKey($encryptionKey, $i), $uEnc);
        }

        return hash_equals(substr($userValue, 0, 16), $uEnc) ? $encryptionKey : null;
    }

    private static function computeFileEncryptionKey(
        string $paddedUser,
        string $ownerValue,
        int $permissions,
        string $fileId,
    ): string {
        $pBytes = pack('V', $permissions & 0xFFFFFFFF);
        $digest = hash('md5', $paddedUser.$ownerValue.$pBytes.$fileId, true);
        for ($i = 0; $i < 50; $i++) {
            $digest = hash('md5', substr($digest, 0, 16), true);
        }

        return substr($digest, 0, 16);
    }

    private static function padPassword(string $password): string
    {
        return substr($password.self::PADDING, 0, 32);
    }

    private static function xorKey(string $key, int $salt): string
    {
        $len = strlen($key);
        $out = '';
        for ($i = 0; $i < $len; $i++) {
            $out .= chr(ord($key[$i]) ^ $salt);
        }

        return $out;
    }

    private static function rc4(string $key, string $data): string
    {
        $keyLen = strlen($key);
        if ($keyLen === 0) {
            return $data;
        }

        $s = range(0, 255);
        $j = 0;
        for ($i = 0; $i < 256; $i++) {
            $j = ($j + $s[$i] + ord($key[$i % $keyLen])) & 0xFF;
            [$s[$i], $s[$j]] = [$s[$j], $s[$i]];
        }

        $i = 0;
        $j = 0;
        $out = '';
        $dataLen = strlen($data);
        for ($k = 0; $k < $dataLen; $k++) {
            $i = ($i + 1) & 0xFF;
            $j = ($j + $s[$i]) & 0xFF;
            [$s[$i], $s[$j]] = [$s[$j], $s[$i]];
            $out .= chr(ord($data[$k]) ^ $s[($s[$i] + $s[$j]) & 0xFF]);
        }

        return $out;
    }
}
