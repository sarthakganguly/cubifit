import { describe, it } from "node:test";
import assert from "node:assert";
import { useWorkoutStore, isQueueUnsavedOrDirty } from "./store.ts";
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

const secondExercise: Exercise = {
  ...mockExercise,
  exercise_id: 102,
  name_key: "second_exercise",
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

  it("removes queue item by unique queue id", () => {
    useWorkoutStore.getState().clearQueue();
    useWorkoutStore.getState().addToQueue(mockExercise);
    const addedId = useWorkoutStore.getState().queue[0].id;

    useWorkoutStore.getState().removeFromQueue(addedId);
    assert.strictEqual(useWorkoutStore.getState().queue.length, 0);
  });

  it("removes only one duplicate instance when calling removeExerciseFromQueue", () => {
    useWorkoutStore.getState().clearQueue();
    useWorkoutStore.getState().addToQueue(mockExercise);
    useWorkoutStore.getState().addToQueue(mockExercise);
    assert.strictEqual(useWorkoutStore.getState().queue.length, 2);

    useWorkoutStore.getState().removeExerciseFromQueue(101);
    assert.strictEqual(useWorkoutStore.getState().queue.length, 1);
  });

  it("sets draft name cleanly", () => {
    useWorkoutStore.getState().setDraftName("My Test Workout");
    assert.strictEqual(useWorkoutStore.getState().draftName, "My Test Workout");
  });

  it("correctly evaluates isQueueUnsavedOrDirty for unsaved, clean saved, and modified lists", () => {
    // Empty queue is unsaved
    useWorkoutStore.getState().clearQueue();
    assert.strictEqual(isQueueUnsavedOrDirty(useWorkoutStore.getState()), true);

    // Wizard/new draft is unsaved even with exercises and a name
    useWorkoutStore.getState().startNewDraft("Wizard Workout (5m)", [mockExercise]);
    assert.strictEqual(useWorkoutStore.getState().activeListId, null);
    assert.strictEqual(isQueueUnsavedOrDirty(useWorkoutStore.getState()), true);

    // Loaded saved list starts clean (can start directly!)
    useWorkoutStore.getState().loadSavedList(7, "Desk Reset", [mockExercise, secondExercise]);
    assert.strictEqual(isQueueUnsavedOrDirty(useWorkoutStore.getState()), false);

    // Trimming/case-only name equality stays clean
    useWorkoutStore.getState().setDraftName("  desk reset  ");
    assert.strictEqual(isQueueUnsavedOrDirty(useWorkoutStore.getState()), false);

    // Renaming marks list dirty (blocks start until saved)
    useWorkoutStore.getState().setDraftName("Desk Reset v2");
    assert.strictEqual(isQueueUnsavedOrDirty(useWorkoutStore.getState()), true);

    // Restoring name clears dirty; reordering marks dirty again
    useWorkoutStore.getState().setDraftName("Desk Reset");
    assert.strictEqual(isQueueUnsavedOrDirty(useWorkoutStore.getState()), false);

    const [first, second] = useWorkoutStore.getState().queue;
    useWorkoutStore.getState().reorderQueue([second, first]);
    assert.strictEqual(isQueueUnsavedOrDirty(useWorkoutStore.getState()), true);

    // Marking saved resets dirty state cleanly
    useWorkoutStore.getState().markListSaved(7, "Desk Reset", [secondExercise, mockExercise]);
    assert.strictEqual(isQueueUnsavedOrDirty(useWorkoutStore.getState()), false);
  });
});
