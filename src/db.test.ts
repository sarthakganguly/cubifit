import { describe, it } from "node:test";
import assert from "node:assert";
import { isClockTampered, verifyAndRecordActiveTimestamp } from "./db.ts";

describe("db clock anti-tamper logic", () => {
  it("isClockTampered returns false when lastActive is null/undefined or time moves forward", () => {
    assert.strictEqual(isClockTampered(1000000, undefined), false);
    assert.strictEqual(isClockTampered(1000000, null), false);
    assert.strictEqual(isClockTampered(2000000, 1000000), false);
  });

  it("isClockTampered returns false for minor backward jumps under 2 minutes", () => {
    const lastActive = 5000000;
    // 30 seconds back
    assert.strictEqual(isClockTampered(lastActive - 30000, lastActive), false);
    // 119 seconds back (within 120s tolerance)
    assert.strictEqual(isClockTampered(lastActive - 119000, lastActive), false);
  });

  it("isClockTampered returns true for backward jumps over 2 minutes", () => {
    const lastActive = 5000000;
    // 121 seconds back
    assert.strictEqual(isClockTampered(lastActive - 121000, lastActive), true);
    // 10 minutes back
    assert.strictEqual(isClockTampered(lastActive - 600000, lastActive), true);
  });

  it("verifyAndRecordActiveTimestamp updates mock storage and detects tampering", async () => {
    const mockStorage = new Map<string, any>();
    const storageAdapter = {
      get: async (key: string) => mockStorage.get(key),
      put: async (entry: { key: string; value: any }) => {
        mockStorage.set(entry.key, entry);
      },
    };

    // First recording
    const t1 = 10000000;
    const ok1 = await verifyAndRecordActiveTimestamp(t1, storageAdapter);
    assert.strictEqual(ok1, true);
    assert.strictEqual(mockStorage.get("last_active_timestamp")?.value, t1);

    // Normal forward progression
    const t2 = 10060000;
    const ok2 = await verifyAndRecordActiveTimestamp(t2, storageAdapter);
    assert.strictEqual(ok2, true);
    assert.strictEqual(mockStorage.get("last_active_timestamp")?.value, t2);

    // Tampered backward jump: 10 minutes prior
    const tTampered = t2 - 600000;
    const okTampered = await verifyAndRecordActiveTimestamp(tTampered, storageAdapter);
    assert.strictEqual(okTampered, false);
    // Timestamp should NOT have been updated to the tampered backward time
    assert.strictEqual(mockStorage.get("last_active_timestamp")?.value, t2);
  });
});
