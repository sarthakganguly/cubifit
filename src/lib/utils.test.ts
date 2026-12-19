import { describe, it } from "node:test";
import assert from "node:assert";
import { hashPassword, cn } from "./utils.ts";

describe("utils", () => {
  it("cn merges tailwind classes properly", () => {
    const result = cn("p-4", "text-red-500", "p-2");
    assert.strictEqual(result, "text-red-500 p-2");
  });

  it("hashPassword produces consistent 64-char hex string", async () => {
    const hash1 = await hashPassword("supersecret");
    const hash2 = await hashPassword("supersecret");
    const hash3 = await hashPassword("different");

    assert.strictEqual(typeof hash1, "string");
    assert.strictEqual(hash1.length, 64);
    assert.strictEqual(hash1, hash2);
    assert.notStrictEqual(hash1, hash3);
  });
});
