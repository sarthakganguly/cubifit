import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { db, mirrorToSQLite, WorkoutList, ListExercise } from "../db";

export interface BackupPayload {
  version: number;
  exportDate: string;
  data: {
    workout_logs: Array<{
      log_id?: number;
      list_name: string;
      total_duration: number;
      start_time: number;
      end_time: number;
      pause_duration?: number;
    }>;
    workout_lists: Array<WorkoutList>;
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

export async function generateBackupData(): Promise<BackupPayload> {
  const [logs, lists, listExercises] = await Promise.all([
    db.workout_logs.toArray(),
    db.workout_lists.toArray(),
    db.workout_list_exercises.toArray(),
  ]);

  return {
    version: 1,
    exportDate: new Date().toISOString(),
    data: {
      workout_logs: logs,
      workout_lists: lists,
      workout_list_exercises: listExercises,
    },
  };
}

export async function exportBackup(): Promise<{ filename: string; path?: string; isNative: boolean }> {
  const backup = await generateBackupData();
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

export async function importBackupData(
  jsonString: string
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

  const { workout_lists, workout_list_exercises, workout_logs } = parsed.data;

  // Sanitize valid lists
  const validLists = workout_lists.filter(
    (l) => l && typeof l.list_name === "string" && typeof l.created_at === "number"
  );

  // Sanitize valid logs
  const validLogs = workout_logs.filter(
    (log) => log && typeof log.list_name === "string" && typeof log.start_time === "number" && typeof log.total_duration === "number"
  );

  let listsCount = 0;
  let exercisesCount = 0;
  let logsCount = 0;

  const isNative = Capacitor.getPlatform() !== "web";

  await db.transaction("rw", [db.workout_lists, db.workout_list_exercises, db.workout_logs], async () => {
    // 1. Remap workout lists
    const oldToNewListIdMap = new Map<number, number>();

    for (const list of validLists) {
      const oldId = list.list_id;
      const newListData = {
        list_name: list.list_name,
        created_at: list.created_at,
        is_draft: !!list.is_draft,
        total_duration: list.total_duration,
        exercise_count: list.exercise_count,
      };

      const newId = (await db.workout_lists.add(newListData)) as number;
      if (typeof oldId === "number") {
        oldToNewListIdMap.set(oldId, newId);
      }

      if (isNative) {
        await mirrorToSQLite("workout_lists", { list_id: newId, ...newListData });
      }
      listsCount++;
    }

    // 2. Remap workout list exercises using the new list IDs
    const validExercises = workout_list_exercises.filter(
      (le) => le && typeof le.list_id === "number" && typeof le.exercise_id === "number" && typeof le.position === "number"
    );

    const remappedExercises: ListExercise[] = [];
    for (const ex of validExercises) {
      const remappedListId = oldToNewListIdMap.get(ex.list_id);
      if (remappedListId !== undefined) {
        const newExerciseData = {
          list_id: remappedListId,
          exercise_id: ex.exercise_id,
          position: ex.position,
        };
        const newId = (await db.workout_list_exercises.add(newExerciseData)) as number;
        remappedExercises.push({ id: newId, ...newExerciseData });
        exercisesCount++;
      }
    }

    if (isNative && remappedExercises.length > 0) {
      await mirrorToSQLite("workout_list_exercises", remappedExercises);
    }

    // 3. Import workout logs (strip old auto-increment log_id)
    const insertedLogs: any[] = [];
    for (const log of validLogs) {
      const logData = {
        list_name: log.list_name,
        total_duration: log.total_duration,
        start_time: log.start_time,
        end_time: log.end_time,
        pause_duration: log.pause_duration ?? 0,
      };
      const newLogId = (await db.workout_logs.add(logData)) as number;
      insertedLogs.push({ log_id: newLogId, ...logData });
      logsCount++;
    }

    if (isNative && insertedLogs.length > 0) {
      await mirrorToSQLite("workout_logs", insertedLogs);
    }
  });

  return {
    listsImported: listsCount,
    exercisesImported: exercisesCount,
    logsImported: logsCount,
  };
}
