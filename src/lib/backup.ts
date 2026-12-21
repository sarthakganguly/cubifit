import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { db, mirrorToSQLite, normalizeListName, WorkoutList, WorkoutLog, ListExercise } from "../db";

export interface BackupPayload {
  version: number;
  exportDate: string;
  data: {
    workout_logs: Array<Partial<WorkoutLog> & { list_name: string; total_duration: number; start_time: number; end_time: number }>;
    workout_lists: Array<Partial<WorkoutList> & { list_name: string; created_at: number }>;
    workout_list_exercises: Array<ListExercise>;
  };
}

export function validateBackupPayload(payload: any): payload is BackupPayload {
  if (!payload || typeof payload !== "object") return false;
  if (typeof payload.version !== "number" || !payload.data || typeof payload.data !== "object") {
    return false;
  }
  const { workout_logs, workout_lists, workout_list_exercises } = payload.data;
  if (!Array.isArray(workout_logs) || !Array.isArray(workout_lists) || !Array.isArray(workout_list_exercises)) {
    return false;
  }
  return true;
}

/**
 * Exports strictly the signed-in user's workout lists, exercises, and logs.
 */
export async function generateBackupData(userId: number): Promise<BackupPayload> {
  const [logs, lists] = await Promise.all([
    db.workout_logs.where("user_id").equals(userId).toArray(),
    db.workout_lists.where("user_id").equals(userId).toArray(),
  ]);

  const userListIds = new Set(lists.map((l) => l.list_id).filter((id): id is number => typeof id === "number"));
  const allListExercises =
    userListIds.size > 0
      ? await db.workout_list_exercises.where("list_id").anyOf(Array.from(userListIds)).toArray()
      : [];

  return {
    version: 2,
    exportDate: new Date().toISOString(),
    data: {
      workout_logs: logs,
      workout_lists: lists,
      workout_list_exercises: allListExercises,
    },
  };
}

export async function exportBackup(userId: number): Promise<{ filename: string; path?: string; isNative: boolean }> {
  const backup = await generateBackupData(userId);
  const jsonString = JSON.stringify(backup, null, 2);
  const dateStr = new Date().toISOString().split("T")[0];
  const filename = `cubifit-backup-${dateStr}.json`;

  if (Capacitor.isNativePlatform()) {
    const writeResult = await Filesystem.writeFile({
      path: filename,
      data: jsonString,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
    });

    return {
      filename,
      path: writeResult.uri,
      isNative: true,
    };
  } else {
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    return {
      filename,
      isNative: false,
    };
  }
}

/**
 * Imports backup data strictly under `userId`, remapping IDs and keeping
 * list names unique (trimmed, case-insensitive) per user.
 *
 * CRITICAL: Native SQLite mirroring runs strictly AFTER the Dexie transaction commits.
 */
export async function importBackupData(
  jsonString: string,
  userId: number
): Promise<{ listsImported: number; exercisesImported: number; logsImported: number }> {
  let parsed: any;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error("Invalid JSON file format.");
  }

  if (!validateBackupPayload(parsed)) {
    throw new Error("Invalid backup schema. Required data arrays are missing.");
  }

  if (!userId || userId <= 0) {
    throw new Error("Please sign in to import backup data.");
  }

  const { workout_lists, workout_list_exercises, workout_logs } = parsed.data;

  const validLists = workout_lists.filter(
    (l) => l && typeof l.list_name === "string" && l.list_name.trim() !== "" && typeof l.created_at === "number"
  );

  const validLogs = workout_logs.filter(
    (log) =>
      log &&
      typeof log.list_name === "string" &&
      typeof log.start_time === "number" &&
      typeof log.total_duration === "number"
  );

  let listsCount = 0;
  let exercisesCount = 0;
  let logsCount = 0;

  const insertedLists: Array<Record<string, any>> = [];
  const insertedExercises: ListExercise[] = [];
  const insertedLogs: Array<Record<string, any>> = [];

  await db.transaction("rw", [db.workout_lists, db.workout_list_exercises, db.workout_logs], async () => {
    const existingUserLists = await db.workout_lists.where("user_id").equals(userId).toArray();
    const usedNormalizedNames = new Set<string>(
      existingUserLists.filter((l) => !l.is_draft).map((l) => normalizeListName(l.list_name))
    );

    const oldToNewListIdMap = new Map<number, number>();

    for (const list of validLists) {
      const oldId = list.list_id;
      const baseName = list.list_name.trim();
      let candidateName = baseName;
      let normalizedName = normalizeListName(candidateName);

      if (!list.is_draft && usedNormalizedNames.has(normalizedName)) {
        let suffix = 2;
        while (usedNormalizedNames.has(normalizeListName(`${baseName} (${suffix})`))) {
          suffix++;
        }
        candidateName = `${baseName} (${suffix})`;
        normalizedName = normalizeListName(candidateName);
      }

      if (!list.is_draft) {
        usedNormalizedNames.add(normalizedName);
      }

      const newListData: Omit<WorkoutList, "list_id"> = {
        user_id: userId,
        list_name: candidateName,
        normalized_name: normalizedName,
        created_at: list.created_at,
        updated_at: list.updated_at ?? list.created_at,
        is_draft: !!list.is_draft,
        total_duration: list.total_duration,
        exercise_count: list.exercise_count,
      };

      const newId = (await db.workout_lists.add(newListData as WorkoutList)) as number;
      if (typeof oldId === "number") {
        oldToNewListIdMap.set(oldId, newId);
      }

      insertedLists.push({ list_id: newId, ...newListData, is_draft: newListData.is_draft ? 1 : 0 });
      listsCount++;
    }

    const validExercises = workout_list_exercises.filter(
      (le) => le && typeof le.list_id === "number" && typeof le.exercise_id === "number" && typeof le.position === "number"
    );

    for (const ex of validExercises) {
      const remappedListId = oldToNewListIdMap.get(ex.list_id);
      if (remappedListId !== undefined) {
        const newExerciseData = {
          list_id: remappedListId,
          exercise_id: ex.exercise_id,
          position: ex.position,
        };
        const newId = (await db.workout_list_exercises.add(newExerciseData)) as number;
        insertedExercises.push({ id: newId, ...newExerciseData });
        exercisesCount++;
      }
    }

    for (const log of validLogs) {
      const remappedListId =
        typeof log.list_id === "number" ? oldToNewListIdMap.get(log.list_id) : undefined;

      const logData: Omit<WorkoutLog, "log_id"> = {
        user_id: userId,
        list_id: remappedListId,
        list_name: log.list_name,
        total_duration: log.total_duration,
        start_time: log.start_time,
        end_time: typeof log.end_time === "number" ? log.end_time : log.start_time + log.total_duration,
        pause_duration: log.pause_duration ?? 0,
        completed_exercises: log.completed_exercises,
        total_exercises: log.total_exercises,
      };
      const newLogId = (await db.workout_logs.add(logData as WorkoutLog)) as number;
      insertedLogs.push({ log_id: newLogId, ...logData });
      logsCount++;
    }
  });

  // Mirror to native SQLite strictly outside the Dexie transaction
  if (Capacitor.getPlatform() !== "web") {
    if (insertedLists.length > 0) await mirrorToSQLite("workout_lists", insertedLists);
    if (insertedExercises.length > 0) await mirrorToSQLite("workout_list_exercises", insertedExercises);
    if (insertedLogs.length > 0) await mirrorToSQLite("workout_logs", insertedLogs);
  }

  return {
    listsImported: listsCount,
    exercisesImported: exercisesCount,
    logsImported: logsCount,
  };
}
