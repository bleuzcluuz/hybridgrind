/**
 * WebPush / VAPID ECDH Key Utilities
 * 
 * Handles P-256 ECDH key generation, import, and validation for WebPush.
 * Fixes "Failed to import raw EC key data" by ensuring proper key formats.
 */

// WebPush standard: P-256 curve
const P256_CURVE = "P-256";
const ECDH_USAGE = ["deriveKey", "deriveBits"];

/**
 * Convert ArrayBuffer to base64url string (no padding, URL-safe)
 */
export function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

/**
 * Convert base64url string to ArrayBuffer
 */
export function base64UrlToArrayBuffer(base64url: string): ArrayBuffer {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Check if a string is valid base64url
 */
export function isValidBase64Url(str: string): boolean {
  try {
    base64UrlToArrayBuffer(str);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate and detect key format
 */
export interface KeyValidationResult {
  isValid: boolean;
  format: "raw-private" | "raw-public" | "jwk" | "unknown";
  message: string;
  keyData?: CryptoKey;
}

/**
 * Validate a p256dh/auth key pair
 */
export async function validateWebPushKeys(p256dh: string, auth: string): Promise<{
  p256dh: KeyValidationResult;
  auth: KeyValidationResult;
}> {
  // Validate auth (should be 16 bytes = 22 chars base64url)
  const authResult: KeyValidationResult = {
    isValid: false,
    format: "unknown",
    message: "",
  };
  
  if (!auth || !isValidBase64Url(auth)) {
    authResult.message = "Auth must be valid base64url";
  } else {
    const authBuf = base64UrlToArrayBuffer(auth);
    if (authBuf.byteLength === 16) {
      authResult.isValid = true;
      authResult.format = "raw-private";
      authResult.message = "Valid 16-byte auth secret";
    } else {
      authResult.message = `Auth must be 16 bytes (got ${authBuf.byteLength})`;
    }
  }

  // Validate p256dh (can be 32-byte private, 65-byte public, or JWK)
  const p256dhResult: KeyValidationResult = {
    isValid: false,
    format: "unknown",
    message: "",
  };

  if (!p256dh || !isValidBase64Url(p256dh)) {
    p256dhResult.message = "p256dh must be valid base64url";
    return { p256dh: p256dhResult, auth: authResult };
  }

  const p256dhBuf = base64UrlToArrayBuffer(p256dh);
  
  // Check for 65-byte uncompressed public key (starts with 0x04)
  if (p256dhBuf.byteLength === 65) {
    const firstByte = new Uint8Array(p256dhBuf)[0];
    if (firstByte === 0x04) {
      p256dhResult.isValid = true;
      p256dhResult.format = "raw-public";
      p256dhResult.message = "Valid 65-byte uncompressed P-256 public key";
      // Try to import it to verify
      try {
        const key = await crypto.subtle.importKey(
          "raw",
          p256dhBuf,
          { name: "ECDH", namedCurve: P256_CURVE },
          false,
          []
        );
        p256dhResult.keyData = key;
      } catch (e) {
        p256dhResult.isValid = false;
        p256dhResult.message = `Invalid public key: ${e}`;
      }
      return { p256dh: p256dhResult, auth: authResult };
    }
  }

  // Check for 32-byte private key (raw format - NOT recommended for import)
  if (p256dhBuf.byteLength === 32) {
    p256dhResult.format = "raw-private";
    p256dhResult.message = "32-byte raw private key (use JWK format for import)";
    // Note: raw private key import will fail in WebCrypto - must use JWK
    return { p256dh: p256dhResult, auth: authResult };
  }

  // Could be JWK format (base64url encoded JSON)
  try {
    const jwkStr = new TextDecoder().decode(p256dhBuf);
    const jwk = JSON.parse(jwkStr);
    if (jwk.kty === "EC" && jwk.crv === "P-256" && jwk.d) {
      p256dhResult.isValid = true;
      p256dhResult.format = "jwk";
      p256dhResult.message = "Valid JWK private key";
      const key = await crypto.subtle.importKey(
        "jwk",
        jwk,
        { name: "ECDH", namedCurve: P256_CURVE },
        true,
        ECDH_USAGE
      );
      p256dhResult.keyData = key;
      return { p256dh: p256dhResult, auth: authResult };
    }
  } catch {
    // Not a valid JWK
  }

  p256dhResult.message = `Invalid p256dh: ${p256dhBuf.byteLength} bytes (expected 32-byte private, 65-byte public, or JWK)`;
  return { p256dh: p256dhResult, auth: authResult };
}

/**
 * Generate a new WebPush ECDH key pair
 * Returns both JWK private key (for storage/import) and raw public key (for p256dh)
 */
export async function generateWebPushKeyPair(): Promise<{
  privateKeyJwk: JsonWebKey;
  publicKeyRaw: string; // base64url 65-byte uncompressed
  authSecret: string; // base64url 16-byte
}> {
  // Generate ECDH key pair
  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: P256_CURVE },
    true, // extractable
    ECDH_USAGE
  );

  // Export private key as JWK (for proper import later)
  const privateKeyJwk = await crypto.subtle.exportKey("jwk", keyPair.privateKey);
  
  // Export public key as raw uncompressed (65 bytes, starts with 0x04)
  const publicKeyRaw = await crypto.subtle.exportKey("raw", keyPair.publicKey);
  
  // Generate 16-byte auth secret
  const authBytes = crypto.getRandomValues(new Uint8Array(16));

  return {
    privateKeyJwk,
    publicKeyRaw: arrayBufferToBase64Url(publicKeyRaw),
    authSecret: arrayBufferToBase64Url(authBytes.buffer),
  };
}

/**
 * Import a private key from JWK format
 */
export async function importPrivateKeyFromJwk(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDH", namedCurve: P256_CURVE },
    true,
    ECDH_USAGE
  );
}

/**
 * Import a public key from raw uncompressed format (65 bytes, 0x04 prefix)
 */
export async function importPublicKeyFromRaw(raw: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    raw,
    { name: "ECDH", namedCurve: P256_CURVE },
    false,
    []
  );
}

/**
 * Derive shared secret using ECDH
 */
export async function deriveSharedSecret(
  privateKey: CryptoKey,
  peerPublicKey: CryptoKey
): Promise<ArrayBuffer> {
  return crypto.subtle.deriveBits(
    { name: "ECDH", namedCurve: P256_CURVE, public: peerPublicKey },
    privateKey,
    256 // bits
  );
}

/**
 * HKDF-SHA256 key derivation (simplified for WebPush)
 * This matches the WebPush spec for deriving encryption keys from shared secret
 */
export async function hkdfSha256(
  secret: ArrayBuffer,
  salt: ArrayBuffer,
  info: ArrayBuffer,
  length: number
): Promise<ArrayBuffer> {
  // Import secret as key material
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    secret,
    { name: "HKDF" },
    false,
    ["deriveBits"]
  );

  return crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt,
      info,
    },
    keyMaterial,
    length * 8
  );
}