import { describe, it } from "node:test";
import assert from "node:assert";
import { checkTrialExpired, ENABLE_TRIAL_LOCKOUT } from "./App.tsx";

describe("trial expiration policy", () => {
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  const now = 100000000;

  it("ENABLE_TRIAL_LOCKOUT is false for v1.0 release", () => {
    assert.strictEqual(ENABLE_TRIAL_LOCKOUT, false);
  });

  it("never locks out when ENABLE_TRIAL_LOCKOUT is false (v1.0 default)", () => {
    const expiredUser = {
      isPremium: false,
      trialStartDate: now - 30 * ONE_DAY_MS, // 30 days old
    };

    // Even if 30 days old or clock is tampered, v1.0 does not lock out
    assert.strictEqual(checkTrialExpired(expiredUser, false, now, false), false);
    assert.strictEqual(checkTrialExpired(expiredUser, true, now, false), false);
  });

  it("evaluates trial correctly when enableLockout is true (v1.1 policy)", () => {
    const activeUser = {
      isPremium: false,
      trialStartDate: now - 2 * ONE_DAY_MS, // 2 days old
    };
    const expiredUser = {
      isPremium: false,
      trialStartDate: now - 8 * ONE_DAY_MS, // 8 days old
    };
    const premiumUser = {
      isPremium: true,
      trialStartDate: now - 30 * ONE_DAY_MS,
    };

    // Active trial: not expired
    assert.strictEqual(checkTrialExpired(activeUser, false, now, true), false);

    // Active trial with clock tampering: expired/locked
    assert.strictEqual(checkTrialExpired(activeUser, true, now, true), true);

    // Expired trial: locked
    assert.strictEqual(checkTrialExpired(expiredUser, false, now, true), true);

    // Premium user: never locked even after 30 days
    assert.strictEqual(checkTrialExpired(premiumUser, false, now, true), false);
    assert.strictEqual(checkTrialExpired(premiumUser, true, now, true), false);
  });
});
