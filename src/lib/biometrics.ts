import { NativeBiometric } from "@capgo/capacitor-native-biometric";
import { Capacitor } from "@capacitor/core";
import { db } from "../db";
import { hashPassword } from "./utils";

const BIOMETRIC_SERVER = "cubifit.local";
const BIOMETRIC_USER_KEY = "cubifit_biometric_user";

/**
 * Checks if biometric authentication is available and enrolled on the device.
 * Returns true if available, false otherwise.
 */
export async function isBiometricAvailable(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    // For web / dev environment, we simulate that biometrics are available
    // if a user has previously enabled it.
    return true;
  }

  try {
    const result = await NativeBiometric.isAvailable();
    return !!result.isAvailable;
  } catch (err) {
    console.error("Biometric availability check failed:", err);
    return false;
  }
}

/**
 * Verifies the user's password and enables biometric login.
 * On native, saves credentials to the secure Keychain/Keystore.
 */
export async function enableBiometric(username: string, password: string): Promise<boolean> {
  // 1. Verify password against the database
  const userRecord = await db.users.where("username").equals(username).first();
  if (!userRecord) {
    throw new Error("User not found");
  }

  const hashedInput = await hashPassword(password);
  if (userRecord.password !== hashedInput) {
    throw new Error("Invalid password");
  }

  // 2. Save credentials
  if (Capacitor.isNativePlatform()) {
    try {
      await NativeBiometric.setCredentials({
        username,
        password,
        server: BIOMETRIC_SERVER,
      });
    } catch (err) {
      console.error("Failed to set native biometric credentials:", err);
      throw new Error("Failed to configure secure biometric storage.");
    }
  }

  // 3. Save reference in localStorage to flag that biometrics are enabled on this device
  localStorage.setItem(BIOMETRIC_USER_KEY, username);
  return true;
}

/**
 * Disables biometric login for the current device.
 */
export async function disableBiometric(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await NativeBiometric.deleteCredentials({
        server: BIOMETRIC_SERVER,
      });
    } catch (err) {
      console.error("Failed to delete native biometric credentials:", err);
    }
  }

  localStorage.removeItem(BIOMETRIC_USER_KEY);
}

/**
 * Gets the username of the user who has enabled biometrics on this device.
 */
export function getBiometricEnabledUser(): string | null {
  return localStorage.getItem(BIOMETRIC_USER_KEY);
}

/**
 * Performs biometric authentication.
 * On native: verifies identity and retrieves credentials from secure storage.
 * On web: simulates biometric authentication.
 * 
 * @returns The verified username and password, or null if cancelled/failed.
 */
export async function authenticateBiometric(): Promise<{ username: string; password?: string } | null> {
  const storedUser = getBiometricEnabledUser();
  if (!storedUser) return null;

  if (Capacitor.isNativePlatform()) {
    try {
      // 1. Prompt native biometric verification
      await NativeBiometric.verifyIdentity({
        reason: "Log in securely to your Cubifit account",
        title: "Biometric Sign In",
        subtitle: "Authenticate using FaceID or Fingerprint",
        description: "Please authenticate to sign in.",
      });

      // 2. Fetch the credentials securely
      const credentials = await NativeBiometric.getCredentials({
        server: BIOMETRIC_SERVER,
      });

      if (credentials && credentials.username === storedUser) {
        return {
          username: credentials.username,
          password: credentials.password,
        };
      }
      return null;
    } catch (err) {
      console.error("Native biometric authentication failed:", err);
      return null;
    }
  } else {
    // Web Simulation: Wait 1 second to simulate biometric prompt
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return { username: storedUser };
  }
}
