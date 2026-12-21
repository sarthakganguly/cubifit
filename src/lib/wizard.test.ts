import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Exercise } from "../db";
import { INITIAL_DATA } from "../initialData";
import { filterExercises, buildRoutinePool } from "./wizard";

const makeExercise = (overrides: Partial<Exercise>): Exercise => ({
  exercise_id: 1,
  name_key: "test_exercise",
  description_key: "test_desc",
  duration_sec: 60,
  objective_id: 1,
  difficulty: "Easy",
  intensity: "Low",
  noise_level: "Silent",
  sweat_factor: "None",
  is_clothing_safe: true,
  posture_benefit: "Good",
  injury_risk: "Low",
  discreetness: "High",
  time_to_start: "Instant",
  energy_type: "Neutral",
  tools: "None",
  video_link: "",
  image_url: "",
  ...overrides,
});

describe("wizard exercise filtering & routine pool", () => {
  const sampleExercises: Exercise[] = [
    makeExercise({ exercise_id: 1, name_key: "Wall Standing Marches", tools: "Wall", energy_type: "Neutral" }),
    makeExercise({ exercise_id: 2, name_key: "Seated Leg Raises", tools: "Chair", energy_type: "Neutral" }),
    makeExercise({ exercise_id: 3, name_key: "Seated Spine Twists", tools: "Chair", energy_type: "Neutral" }),
    makeExercise({ exercise_id: 4, name_key: "Seated Glute Squeezes", tools: "Chair", energy_type: "Neutral" }),
    makeExercise({ exercise_id: 5, name_key: "Wall Chest Opener", tools: "Wall", energy_type: "Relaxing" }),
    makeExercise({ exercise_id: 6, name_key: "Freehand Neck Rolls", tools: "None", energy_type: "Relaxing" }),
  ];

  it("never injects Chair exercises when only Wall is selected (1-match case)", () => {
    const options = {
      silent: true,
      energy: "Neutral",
      noSweat: true,
      tools: ["Wall"],
    };

    const strictMatches = filterExercises(sampleExercises, options);
    assert.equal(strictMatches.length, 1);
    assert.equal(strictMatches[0].name_key, "Wall Standing Marches");

    const pool = buildRoutinePool(sampleExercises, options);
    assert.ok(pool.length >= 1);
    for (const ex of pool) {
      assert.equal(ex.tools, "Wall", `Expected only Wall exercises, got '${ex.tools}' (${ex.name_key})`);
    }
    assert.ok(!pool.some((ex) => ex.tools === "Chair"));
  });

  it("never injects Chair exercises when only Freehand and Wall are selected", () => {
    const options = {
      silent: true,
      energy: "Neutral",
      noSweat: true,
      tools: ["Freehand", "Wall"],
    };

    const pool = buildRoutinePool(sampleExercises, options);
    assert.ok(pool.length >= 1);
    for (const ex of pool) {
      assert.ok(
        ex.tools === "None" || ex.tools === "Wall",
        `Expected Freehand ('None') or Wall, but got '${ex.tools}' (${ex.name_key})`,
      );
    }
    assert.ok(!pool.some((ex) => ex.tools === "Chair"));
  });

  it("relaxes energy before dropping silent/noSweat in 0-match fallback", () => {
    const options = {
      silent: true,
      energy: "Energizing",
      noSweat: true,
      tools: ["Wall"],
    };

    const pool = buildRoutinePool(sampleExercises, options);
    assert.ok(pool.length >= 1);
    for (const ex of pool) {
      assert.equal(ex.tools, "Wall");
      assert.ok(["Silent", "Low"].includes(ex.noise_level));
      assert.ok(["None", "Low"].includes(ex.sweat_factor));
    }
  });

  it("respects tools, silent, and noSweat across all 180 combinations of INITIAL_DATA", () => {
    const allTools = ["Chair", "Desk", "Wall", "Freehand"];
    const energies = ["Neutral", "Energizing", "Relaxing"];

    for (let mask = 1; mask < 1 << allTools.length; mask++) {
      const tools = allTools.filter((_, i) => mask & (1 << i));
      const allowedTools = tools.map((t) => (t === "Freehand" ? "None" : t));

      for (const silent of [true, false]) {
        for (const energy of energies) {
          for (const noSweat of [true, false]) {
            const pool = buildRoutinePool(INITIAL_DATA.exercises, { silent, energy, noSweat, tools });
            assert.ok(pool.length > 0);
            for (const ex of pool) {
              assert.ok(allowedTools.includes(ex.tools));
              if (silent) {
                assert.ok(["High", "Moderate"].includes(ex.discreetness));
                assert.ok(["Silent", "Low"].includes(ex.noise_level));
              }
              if (noSweat) {
                assert.ok(["None", "Low"].includes(ex.sweat_factor));
              }
            }
          }
        }
      }
    }
  });
});
