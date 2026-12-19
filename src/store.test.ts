import { describe, it } from "node:test";
import assert from "node:assert";
import { useWorkoutStore } from "./store.ts";
import { Exercise } from "./db.ts";

const mockExercise: Exercise = {
  exercise_id: 101,
  name_key: "test_exercise",
  description_key: "test_desc",
  duration_sec: 45,
  objective_id: 1,
  difficulty: "Easy",
  intensity: "Low",
  noise_level: "Silent",
  sweat_factor: "None",
  is_clothing_safe: true,
  posture_benefit: "High",
  injury_risk: "Low",
  discreetness: "High",
  time_to_start: "None",
  energy_type: "Neutral",
  tools: "None",
  video_link: "",
  image_url: "/images/1.jpg",
};

describe("useWorkoutStore", () => {
  it("adds and clears items from queue", () => {
    useWorkoutStore.getState().clearQueue();
    assert.strictEqual(useWorkoutStore.getState().queue.length, 0);

    useWorkoutStore.getState().addToQueue(mockExercise);
    assert.strictEqual(useWorkoutStore.getState().queue.length, 1);
    assert.strictEqual(useWorkoutStore.getState().queue[0].exercise.exercise_id, 101);

    useWorkoutStore.getState().clearQueue();
    assert.strictEqual(useWorkoutStore.getState().queue.length, 0);
  });

  it("removes exercise by id", () => {
    useWorkoutStore.getState().clearQueue();
    useWorkoutStore.getState().addToQueue(mockExercise);
    const addedId = useWorkoutStore.getState().queue[0].id;

    useWorkoutStore.getState().removeFromQueue(addedId);
    assert.strictEqual(useWorkoutStore.getState().queue.length, 0);
  });

  it("sets and persists draft name", () => {
    useWorkoutStore.getState().setDraftName("My Test Workout");
    assert.strictEqual(useWorkoutStore.getState().draftName, "My Test Workout");
  });
});
