import { Capacitor } from "@capacitor/core";
import { db, Exercise, mirrorDeleteFromSQLite, mirrorToSQLite, normalizeListName, WorkoutList, WorkoutLog } from "../db";

export type SaveListMode = "create" | "update";

export interface SaveListInput {
  userId: number;
  name: string;
  exercises: Exercise[];
  mode: SaveListMode;
  activeListId?: number | null;
  overwriteExisting?: boolean;
}

export type SaveListResult =
  | {
      status: "saved";
      listId: number;
      listName: string;
      normalizedName: string;
      timestamp: number;
      overwritten: boolean;
    }
  | {
      status: "duplicate";
      existingList: WorkoutList;
    }
  | {
      status: "error";
      message: string;
    };

export const STARTER_ROUTINES: Array<{
  name: string;
  exerciseIds: number[];
}> = [
  {
    name: "5-Min Silent Desk Reset",
    exerciseIds: [40, 41, 4, 10, 18, 17],
  },
  {
    name: "Energy Boost Break",
    exerciseIds: [33, 47, 44, 50, 37],
  },
];

export interface SavedListWithStats extends WorkoutList {
  completions: number;
}

/**
 * Validates and saves a workout list strictly scoped to `userId` with
 * trimmed, case-insensitive uniqueness across that user's non-draft lists.
 *
 * Dexie transaction commits FIRST before any native SQLite mirroring runs.
 */
export async function saveUserWorkoutList(input: SaveListInput): Promise<SaveListResult> {
  const { userId, exercises, mode, activeListId = null, overwriteExisting = false } = input;

  if (!userId || userId <= 0) {
    return { status: "error", message: "Please sign in to save workout lists." };
  }

  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return { status: "error", message: "Please enter a workout list name." };
  }

  if (!exercises || exercises.length === 0) {
    return { status: "error", message: "Add at least one exercise before saving." };
  }

  const normalizedName = normalizeListName(trimmedName);
  const now = Date.now();
  const totalDuration = exercises.reduce((acc, ex) => acc + ex.duration_sec, 0);
  const exerciseCount = exercises.length;

  let savedListId: number | null = null;
  let sqliteListRow: Record<string, any> | null = null;
  let sqliteExerciseRows: Array<{ id: number; list_id: number; exercise_id: number; position: number }> = [];
  let deleteOldExercisesForListId: number | null = null;
  let duplicateList: WorkoutList | null = null;
  let overwritten = false;

  try {
    await db.transaction("rw", [db.workout_lists, db.workout_list_exercises], async () => {
      // Find any non-draft list for this user with the same trimmed case-insensitive name
      const matches = await db.workout_lists
        .where("[user_id+normalized_name]")
        .equals([userId, normalizedName])
        .toArray();
      const existingByName = matches.find((l) => !l.is_draft);

      if (mode === "update" && activeListId !== null) {
        const currentList = await db.workout_lists.get(activeListId);
        if (!currentList || currentList.user_id !== userId) {
          throw new Error("Workout list not found for this user.");
        }

        if (existingByName && existingByName.list_id !== activeListId) {
          if (!overwriteExisting) {
            duplicateList = existingByName;
            return;
          }
          // Overwrite the colliding list: remove the duplicate target's old exercises and update it in place
          const targetId = existingByName.list_id!;
          await db.workout_list_exercises.where("list_id").equals(targetId).delete();
          const updatedRow: WorkoutList = {
            ...existingByName,
            list_name: trimmedName,
            normalized_name: normalizedName,
            updated_at: now,
            is_draft: false,
            total_duration: totalDuration,
            exercise_count: exerciseCount,
          };
          await db.workout_lists.put(updatedRow);
          savedListId = targetId;
          deleteOldExercisesForListId = targetId;
          sqliteListRow = { ...updatedRow, is_draft: 0 };
          overwritten = true;
        } else {
          await db.workout_list_exercises.where("list_id").equals(activeListId).delete();
          const updatedRow: WorkoutList = {
            ...currentList,
            list_name: trimmedName,
            normalized_name: normalizedName,
            updated_at: now,
            is_draft: false,
            total_duration: totalDuration,
            exercise_count: exerciseCount,
          };
          await db.workout_lists.put(updatedRow);
          savedListId = activeListId;
          deleteOldExercisesForListId = activeListId;
          sqliteListRow = { ...updatedRow, is_draft: 0 };
        }
      } else {
        // Create mode (new list or "Save as New List")
        if (existingByName) {
          if (!overwriteExisting) {
            duplicateList = existingByName;
            return;
          }
          const targetId = existingByName.list_id!;
          await db.workout_list_exercises.where("list_id").equals(targetId).delete();
          const updatedRow: WorkoutList = {
            ...existingByName,
            list_name: trimmedName,
            normalized_name: normalizedName,
            updated_at: now,
            is_draft: false,
            total_duration: totalDuration,
            exercise_count: exerciseCount,
          };
          await db.workout_lists.put(updatedRow);
          savedListId = targetId;
          deleteOldExercisesForListId = targetId;
          sqliteListRow = { ...updatedRow, is_draft: 0 };
          overwritten = true;
        } else {
          const newListData: Omit<WorkoutList, "list_id"> = {
            user_id: userId,
            list_name: trimmedName,
            normalized_name: normalizedName,
            created_at: now,
            updated_at: now,
            is_draft: false,
            total_duration: totalDuration,
            exercise_count: exerciseCount,
          };
          const newId = (await db.workout_lists.add(newListData as WorkoutList)) as number;
          savedListId = newId;
          sqliteListRow = { list_id: newId, ...newListData, is_draft: 0 };
        }
      }

      if (savedListId !== null) {
        const rows = exercises.map((ex, position) => ({
          list_id: savedListId!,
          exercise_id: ex.exercise_id,
          position,
        }));
        for (const row of rows) {
          const newRowId = (await db.workout_list_exercises.add(row)) as number;
          sqliteExerciseRows.push({ id: newRowId, ...row });
        }
      }
    });
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Failed to save workout list.",
    };
  }

  if (duplicateList) {
    return { status: "duplicate", existingList: duplicateList };
  }

  if (savedListId === null || !sqliteListRow) {
    return { status: "error", message: "Failed to save workout list." };
  }

  // Mirror to SQLite strictly AFTER Dexie transaction has committed
  if (Capacitor.getPlatform() !== "web") {
    if (deleteOldExercisesForListId !== null) {
      await mirrorDeleteFromSQLite("workout_list_exercises", "list_id = ?", [deleteOldExercisesForListId]);
    }
    await mirrorToSQLite("workout_lists", sqliteListRow);
    if (sqliteExerciseRows.length > 0) {
      await mirrorToSQLite("workout_list_exercises", sqliteExerciseRows);
    }
  }

  return {
    status: "saved",
    listId: savedListId,
    listName: trimmedName,
    normalizedName,
    timestamp: now,
    overwritten,
  };
}

/**
 * Seeds 2 curated starter routines for a newly created user account (idempotent).
 */
export async function seedStarterRoutinesForUser(userId: number): Promise<void> {
  if (!userId || userId <= 0) return;

  const existingLists = await db.workout_lists.where("user_id").equals(userId).toArray();
  if (existingLists.some((l) => !l.is_draft)) return;

  const allExercises = await db.exercises.toArray();
  const byId = new Map<number, Exercise>();
  for (const ex of allExercises) {
    byId.set(ex.exercise_id, ex);
  }

  for (const routine of STARTER_ROUTINES) {
    const routineExercises = routine.exerciseIds
      .map((id) => byId.get(id))
      .filter((ex): ex is Exercise => Boolean(ex));

    if (routineExercises.length > 0) {
      await saveUserWorkoutList({
        userId,
        name: routine.name,
        exercises: routineExercises,
        mode: "create",
      });
    }
  }
}

/**
 * Loads strictly the signed-in user's non-draft saved lists with completion counts keyed by list_id.
 */
export async function getUserSavedListsWithStats(userId: number): Promise<SavedListWithStats[]> {
  if (!userId || userId <= 0) return [];

  const [lists, logs] = await Promise.all([
    db.workout_lists.where("user_id").equals(userId).toArray(),
    db.workout_logs.where("user_id").equals(userId).toArray(),
  ]);

  const countsByListId = new Map<number, number>();
  for (const log of logs) {
    if (typeof log.list_id === "number") {
      countsByListId.set(log.list_id, (countsByListId.get(log.list_id) || 0) + 1);
    }
  }

  return lists
    .filter((l) => !l.is_draft)
    .sort((a, b) => (b.updated_at ?? b.created_at) - (a.updated_at ?? a.created_at))
    .map((list) => ({
      ...list,
      completions: typeof list.list_id === "number" ? countsByListId.get(list.list_id) || 0 : 0,
    }));
}

/**
 * Deletes a saved workout list only if owned by `userId`.
 */
export async function deleteUserWorkoutList(userId: number, listId: number): Promise<boolean> {
  const existing = await db.workout_lists.get(listId);
  if (!existing || existing.user_id !== userId) {
    return false;
  }

  await db.transaction("rw", [db.workout_lists, db.workout_list_exercises], async () => {
    await db.workout_lists.delete(listId);
    await db.workout_list_exercises.where("list_id").equals(listId).delete();
  });

  if (Capacitor.getPlatform() !== "web") {
    await mirrorDeleteFromSQLite("workout_lists", "list_id = ? AND user_id = ?", [listId, userId]);
    await mirrorDeleteFromSQLite("workout_list_exercises", "list_id = ?", [listId]);
  }
  return true;
}

/**
 * Loads strictly the signed-in user's workout history logs, newest first.
 */
export async function getUserWorkoutLogs(userId: number): Promise<WorkoutLog[]> {
  if (!userId || userId <= 0) return [];
  const logs = await db.workout_logs.where("user_id").equals(userId).toArray();
  return logs.sort((a, b) => b.start_time - a.start_time);
}

/**
 * Deletes a workout log entry only if owned by `userId`.
 */
export async function deleteUserWorkoutLog(userId: number, logId: number): Promise<boolean> {
  const existing = await db.workout_logs.get(logId);
  if (!existing || existing.user_id !== userId) {
    return false;
  }

  await db.workout_logs.delete(logId);
  if (Capacitor.getPlatform() !== "web") {
    await mirrorDeleteFromSQLite("workout_logs", "log_id = ? AND user_id = ?", [logId, userId]);
  }
  return true;
}

/**
 * Generates a unique list name suggestion (e.g. "My List 2") for duplicate collisions.
 */
export function suggestUniqueListName(baseName: string, existingNormalizedNames: Set<string>): string {
  const trimmed = baseName.trim() || "Workout";
  let suffix = 2;
  let candidate = `${trimmed} ${suffix}`;
  while (existingNormalizedNames.has(normalizeListName(candidate))) {
    suffix++;
    candidate = `${trimmed} ${suffix}`;
  }
  return candidate;
}

/**
 * Formats seconds cleanly for UI badges (e.g. 45s, 4m 30s, 5 min).
 */
export function formatDurationCompact(totalSeconds: number): string {
  if (totalSeconds <= 0) return "0s";
  if (totalSeconds < 60) return `${Math.round(totalSeconds)}s`;
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.round(totalSeconds % 60);
  return secs > 0 ? `${mins}m ${secs}s` : `${mins} min`;
}
