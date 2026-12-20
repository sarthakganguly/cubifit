import { describe, it } from "node:test";
import assert from "node:assert";
import {
  cn,
  hashCredential,
  verifyCredential,
  hashPassword,
  verifyPassword,
  hashPasskey,
  verifyPasskey,
} from "./utils.ts";

describe("utils", () => {
  it("cn merges tailwind classes properly", () => {
    const result = cn("p-4", "text-red-500", "p-2");
    assert.strictEqual(result, "text-red-500 p-2");
  });

  describe("password & credential hashing (PBKDF2)", () => {
    it("hashPassword produces salted pbkdf2 format string", async () => {
      const hash1 = await hashPassword("supersecret");
      const hash2 = await hashPassword("supersecret");

      assert.strictEqual(typeof hash1, "string");
      assert.strictEqual(hash1.startsWith("pbkdf2$100000$"), true);
      // Different random salts produce different outputs
      assert.notStrictEqual(hash1, hash2);

      // But both verify correctly
      assert.strictEqual(await verifyPassword("supersecret", hash1), true);
      assert.strictEqual(await verifyPassword("supersecret", hash2), true);
      assert.strictEqual(await verifyPassword("wrongpassword", hash1), false);
    });

    it("verifies legacy 64-char hex SHA-256 password hash", async () => {
      // Legacy SHA-256 with "cubifit_salt_v1_"
      // "cubifit_salt_v1_supersecret"
      const encoder = new TextEncoder();
      const buf = await crypto.subtle.digest("SHA-256", encoder.encode("cubifit_salt_v1_supersecret"));
      const legacyHash = Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      assert.strictEqual(legacyHash.length, 64);
      assert.strictEqual(await verifyPassword("supersecret", legacyHash), true);
      assert.strictEqual(await verifyPassword("different", legacyHash), false);
    });
  });

  describe("passkey hashing & verification", () => {
    it("hashPasskey hashes normalized passkeys and verifies case-insensitively", async () => {
      const rawKey = "ABCD-1234-EFGH-5678";
      const hashedKey = await hashPasskey(rawKey);

      assert.strictEqual(hashedKey.startsWith("pbkdf2$"), true);
      // Verifies regardless of lowercase / extra whitespace
      assert.strictEqual(await verifyPasskey("abcd-1234-efgh-5678", hashedKey), true);
      assert.strictEqual(await verifyPasskey("  ABCD-1234-EFGH-5678  ", hashedKey), true);
      assert.strictEqual(await verifyPasskey("WRONG-KEY", hashedKey), false);
    });

    it("verifies legacy unhashed plaintext passkeys", async () => {
      const legacyPlaintextPasskey = "XYZ9876543210ABC";
      assert.strictEqual(await verifyPasskey("xyz9876543210abc", legacyPlaintextPasskey), true);
      assert.strictEqual(await verifyPasskey("  XYZ9876543210ABC  ", legacyPlaintextPasskey), true);
      assert.strictEqual(await verifyPasskey("DIFFERENTPASSKEY", legacyPlaintextPasskey), false);
    });
  });
});
