import { useState, useEffect } from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Capacitor } from "@capacitor/core";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const LEGACY_APP_SALT = "cubifit_salt_v1_";
const PBKDF2_ITERATIONS = 100000;

function bufferToHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBuffer(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * Derives a PBKDF2-SHA-256 hash using the Web Crypto API.
 * Format: `pbkdf2$<iterations>$<saltHex>$<hashHex>`
 */
export async function hashCredential(secret: string, saltHex?: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Web Crypto API is required for secure credential operations.");
  }

  const saltBytes = saltHex ? hexToBuffer(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const activeSaltHex = saltHex || bufferToHex(saltBytes);

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );

  const hashHex = bufferToHex(derivedBits);
  return `pbkdf2$${iterations}$${activeSaltHex}$${hashHex}`;
}

/**
 * Computes legacy SHA-256 hash for backward compatibility.
 */
async function legacySha256(secret: string): Promise<string> {
  const salted = LEGACY_APP_SALT + secret;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const msgBuffer = new TextEncoder().encode(salted);
    const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
    return bufferToHex(hashBuffer);
  }
  let hash = 0;
  for (let i = 0; i < salted.length; i++) {
    hash = salted.charCodeAt(i) + (hash << 6) + (hash << 16) - hash;
  }
  return "dev-" + (hash >>> 0).toString(16);
}

/**
 * Verifies any stored credential (password or passkey), supporting modern PBKDF2 and legacy hashes.
 */
export async function verifyCredential(input: string, storedHash: string): Promise<boolean> {
  if (!storedHash || typeof storedHash !== "string") return false;

  // 1. Modern PBKDF2 salted hash
  if (storedHash.startsWith("pbkdf2$")) {
    const parts = storedHash.split("$");
    if (parts.length !== 4) return false;
    const iterations = parseInt(parts[1], 10);
    const saltHex = parts[2];
    const expectedHashHex = parts[3];

    const computed = await hashCredential(input, saltHex, iterations);
    const computedParts = computed.split("$");
    return computedParts[3] === expectedHashHex;
  }

  // 2. Legacy SHA-256 (64 hex characters)
  if (storedHash.length === 64 && /^[0-9a-fA-F]+$/.test(storedHash)) {
    const computedLegacy = await legacySha256(input);
    return computedLegacy === storedHash;
  }

  // 3. Legacy development fallback hash
  if (storedHash.startsWith("dev-")) {
    const computedDev = await legacySha256(input);
    return computedDev === storedHash;
  }

  return false;
}

/**
 * Hashes a user password using PBKDF2-SHA-256 with a unique 16-byte salt.
 */
export async function hashPassword(password: string): Promise<string> {
  return hashCredential(password);
}

/**
 * Verifies an entered password against a stored hash (PBKDF2 or legacy SHA-256).
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return verifyCredential(password, storedHash);
}

/**
 * Hashes a 16-character recovery passkey with case normalization.
 */
export async function hashPasskey(passkey: string): Promise<string> {
  const normalized = passkey.trim().toUpperCase();
  return hashCredential(normalized);
}

/**
 * Verifies a 16-character recovery passkey, supporting both hashed and legacy unhashed keys.
 */
export async function verifyPasskey(passkey: string, storedPasskey: string): Promise<boolean> {
  if (!storedPasskey || typeof storedPasskey !== "string") return false;
  const normalizedInput = passkey.trim().toUpperCase();

  if (storedPasskey.startsWith("pbkdf2$")) {
    return verifyCredential(normalizedInput, storedPasskey);
  }

  // Legacy fallback: previously stored as plain 16-character alphanumeric string
  return normalizedInput === storedPasskey.trim().toUpperCase();
}

// Memory-safe hook for rendering Blobs/Files in IndexedDB
export function useMediaUrl(media: string | Blob | undefined | null): string | undefined {
  const [url, setUrl] = useState<string | undefined>(
    typeof media === 'string' ? media : undefined
  );

  useEffect(() => {
    if (media instanceof Blob) {
      const objectUrl = URL.createObjectURL(media);
      setUrl(objectUrl);
      // Clean up the URL to prevent memory leaks when component unmounts
      return () => URL.revokeObjectURL(objectUrl);
    } else if (typeof media === 'string') {
      if (media.startsWith("file://")) {
        setUrl(Capacitor.convertFileSrc(media));
      } else {
        // Preserve your cache-busting logic for remote images
        const parsedUrl = media.trim() !== "" 
          ? (media.startsWith('data:') ? media : `${media}?v=3`) 
          : undefined;
        setUrl(parsedUrl);
      }
    } else {
      setUrl(undefined);
    }
  }, [media]);

  return url;
}