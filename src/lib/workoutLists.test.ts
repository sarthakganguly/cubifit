import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeListName } from "../db";
import { INITIAL_DATA } from "../initialData";
import {
  formatDurationCompact,
  STARTER_ROUTINES,
  suggestUniqueListName,
} from "./workoutLists";

describe("workoutLists helpers & starter routines", () => {
  it("normalizes list names by trimming and lowercasing", () => {
    assert.equal(normalizeListName("  Morning Stretch  "), "morning stretch");
    assert.equal(normalizeListName("WIZARD WORKOUT (5M)"), "wizard workout (5m)");
    assert.equal(normalizeListName("   "), "");
  });

  it("suggests unique numbered names avoiding case-insensitive collisions", () => {
    const used = new Set(["desk reset", "desk reset 2"]);
    assert.equal(suggestUniqueListName("Desk Reset", used), "Desk Reset 3");
    assert.equal(suggestUniqueListName("  Desk Reset  ", used), "Desk Reset 3");
    assert.equal(suggestUniqueListName("Fresh Routine", used), "Fresh Routine 2");
  });

  it("formats durations cleanly without rounding <60s to 0 min", () => {
    assert.equal(formatDurationCompact(0), "0s");
    assert.equal(formatDurationCompact(45), "45s");
    assert.equal(formatDurationCompact(60), "1 min");
    assert.equal(formatDurationCompact(270), "4m 30s");
    assert.equal(formatDurationCompact(300), "5 min");
  });

  it("defines starter routines whose exercise IDs all exist and have unique normalized names", () => {
    const validIds = new Set(INITIAL_DATA.exercises.map((e) => e.exercise_id));
    const names = new Set<string>();

    assert.equal(STARTER_ROUTINES.length, 2);
    for (const routine of STARTER_ROUTINES) {
      const norm = normalizeListName(routine.name);
      assert.ok(!names.has(norm), `Duplicate starter routine name: ${routine.name}`);
      names.add(norm);
      assert.ok(routine.exerciseIds.length >= 3);
      for (const id of routine.exerciseIds) {
        assert.ok(validIds.has(id), `Starter routine '${routine.name}' references missing exercise_id ${id}`);
      }
    }
  });
});
