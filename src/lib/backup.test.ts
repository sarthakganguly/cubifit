import { describe, it } from "node:test";
import assert from "node:assert";
import { validateBackupPayload } from "./backup.ts";

describe("backup validation", () => {
  it("validates correct backup payload schema", () => {
    const valid = {
      version: 1,
      exportDate: "2026-12-20T12:00:00.000Z",
      data: {
        workout_logs: [
          { list_name: "Quick Routine", total_duration: 300000, start_time: 1000000, end_time: 1300000 },
        ],
        workout_lists: [
          { list_id: 1, list_name: "Morning Desk", created_at: 1000000, is_draft: false, total_duration: 300 },
        ],
        workout_list_exercises: [
          { id: 1, list_id: 1, exercise_id: 2, position: 0 },
        ],
      },
    };

    assert.strictEqual(validateBackupPayload(valid), true);
  });

  it("rejects null or non-object payloads", () => {
    assert.strictEqual(validateBackupPayload(null), false);
    assert.strictEqual(validateBackupPayload(undefined), false);
    assert.strictEqual(validateBackupPayload("not an object"), false);
  });

  it("rejects payloads missing required fields or arrays", () => {
    assert.strictEqual(validateBackupPayload({ version: 1 }), false);
    assert.strictEqual(validateBackupPayload({ version: "1", data: {} }), false);
    assert.strictEqual(
      validateBackupPayload({
        version: 1,
        data: {
          workout_logs: "not an array",
          workout_lists: [],
          workout_list_exercises: [],
        },
      }),
      false
    );
  });
});
