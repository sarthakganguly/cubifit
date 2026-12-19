import { useState, useEffect } from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Capacitor } from "@capacitor/core";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const APP_SALT = "cubifit_salt_v1_";

// Native password hashing (salted SHA-256) with fallback for non-secure contexts
export async function hashPassword(password: string): Promise<string> {
  const saltedPassword = APP_SALT + password;

  // 1. Check if we have the Web Crypto API (supported in all modern browsers, Capacitor, and Node)
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const msgBuffer = new TextEncoder().encode(saltedPassword);
    const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  // 2. Fallback for environments where Web Crypto is disabled
  console.warn(
    "Security Warning: Web Crypto API is unavailable in this environment. Falling back to development hash."
  );

  let hash = 0;
  for (let i = 0; i < saltedPassword.length; i++) {
    hash = saltedPassword.charCodeAt(i) + (hash << 6) + (hash << 16) - hash;
  }
  return "dev-" + (hash >>> 0).toString(16);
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