import Dexie, { Table } from "dexie";
import { INITIAL_DATA } from "./initialData";
import { sqliteService } from "./lib/sqlite";
import { Capacitor } from "@capacitor/core";
import { deleteMediaFile } from "./lib/filesystem";

export interface Exercise {
  exercise_id: number;
  name_key: string;
  description_key: string;
  duration_sec: number;
  objective_id: number;
  difficulty: string;
  intensity: string;
  noise_level: string;
  sweat_factor: string;
  is_clothing_safe: boolean;
  posture_benefit: string;
  injury_risk: string;
  discreetness: string;
  time_to_start: string;
  energy_type: string;
  tools: string;
  video_link: string | Blob;
  image_url: string | Blob;
}

export interface WorkoutList {
  list_id?: number;
  user_id: number;
  list_name: string;
  normalized_name: string;
  created_at: number;
  updated_at?: number;
  is_draft: boolean;
  total_duration?: number;
  exercise_count?: number;
}

export interface WorkoutLog {
  log_id?: number;
  user_id: number;
  list_id?: number;
  list_name: string;
  total_duration: number;
  start_time: number;
  end_time: number;
  pause_duration: number;
  completed_exercises?: number;
  total_exercises?: number;
}

export function normalizeListName(name: string): string {
  return name.trim().toLowerCase();
}

export interface ListExercise {
  id?: number;
  list_id: number;
  exercise_id: number;
  position: number;
}

export class MyDatabase extends Dexie {
  exercises!: Table<Exercise>;
  muscles!: Table<{ muscle_id: number; name_key: string }>;
  objectives!: Table<{ objective_id: number; name_key: string }>;
  tags!: Table<{ tag_id: number; name_key: string }>;
  exercise_muscles!: Table<{ exercise_id: number; muscle_id: number }>;
  exercise_tags!: Table<{ exercise_id: number; tag_id: number }>;
  workout_lists!: Table<WorkoutList>;
  workout_list_exercises!: Table<ListExercise>;
  users!: Table<{
    id?: number;
    username: string;
    password: string;
    passkey: string;
    created_at: number;
    is_premium: boolean;
    license_key?: string;
  }>;
  workout_logs!: Table<WorkoutLog>;
  metadata!: Table<{
    key: string;
    value: any;
  }, string>;

  constructor() {
    super("ExerciseLibDB");
    
    // Version 1-3: Legacy Setup
    this.version(3).stores({
      exercises: "++exercise_id, difficulty, intensity, energy_type, tools, objective_id",
      muscles: "++muscle_id, &name_key",
      objectives: "++objective_id, &name_key",
      tags: "++tag_id, &name_key",
      exercise_muscles: "[exercise_id+muscle_id], exercise_id, muscle_id",
      exercise_tags: "[exercise_id+tag_id], exercise_id, tag_id",
      workout_lists: "++list_id, is_draft, created_at",
      workout_list_exercises: "++id, list_id, exercise_id, position",
      workout_logs: "++log_id, start_time",
      users: "++id, &username, passkey",
    });

    // Version 4: Add Metadata table to track "Data Version" independently of Schema Version
    this.version(4).stores({
      metadata: "key" 
    });

    // Version 5: Strict per-user ownership & unique normalized list names.
    // Pre-migration unowned lists and logs are intentionally discarded per product decision.
    this.version(5)
      .stores({
        workout_lists: "++list_id, user_id, [user_id+normalized_name], is_draft, created_at",
        workout_logs: "++log_id, user_id, list_id, start_time",
      })
      .upgrade(async (tx) => {
        await tx.table("workout_lists").clear();
        await tx.table("workout_list_exercises").clear();
        await tx.table("workout_logs").clear();
        await tx.table("metadata").put({ key: "sqlite_needs_v5_purge", value: 1 });
      });
  }
}

export const db = new MyDatabase();
/**
 * PHASE 2: SQLite SYNC LOGIC
 * This ensures data is saved to native SQLite to prevent iOS/Android storage eviction.
 */
export async function mirrorToSQLite(tableName: string, data: any | any[]) {
  if (Capacitor.getPlatform() === "web") return;

  try {
    const sqlite = sqliteService.getDatabase();
    const items = Array.isArray(data) ? data : [data];
    if (items.length === 0) return;

    const statements = items.map((item) => {
      const keys = Object.keys(item);
      const placeholders = keys.map(() => "?").join(", ");
      const columns = keys.join(", ");

      // Clean up values: convert booleans to 1/0 and handle Blobs
      const values = keys.map((k) => {
        const val = item[k];
        if (typeof val === "boolean") return val ? 1 : 0;
        if (val instanceof Blob) return "[BLOB]";
        return val ?? null;
      });

      return {
        statement: `INSERT OR REPLACE INTO ${tableName} (${columns}) VALUES (${placeholders})`,
        values,
      };
    });

    await sqlite.executeSet(statements, true);
    await sqliteService.saveWebStore();
  } catch (e) {
    console.error(`SQLite mirror failed for table ${tableName}`, e);
  }
}

export async function mirrorDeleteFromSQLite(tableName: string, whereClause: string, values: any[] = []) {
  if (Capacitor.getPlatform() === "web") return;

  try {
    const sqlite = sqliteService.getDatabase();
    await sqlite.run(`DELETE FROM ${tableName} WHERE ${whereClause}`, values);
    await sqliteService.saveWebStore();
  } catch (e) {
    console.error(`SQLite delete failed for table ${tableName}`, e);
  }
}

export async function syncToSQLite() {
  // Sync all primary tables using the centralized mirroring utility
  const exercises = await db.exercises.toArray();
  await mirrorToSQLite("exercises", exercises);

  const users = await db.users.toArray();
  await mirrorToSQLite("users", users);

  const lists = await db.workout_lists.toArray();
  await mirrorToSQLite("workout_lists", lists);

  const listExercises = await db.workout_list_exercises.toArray();
  await mirrorToSQLite("workout_list_exercises", listExercises);

  const logs = await db.workout_logs.toArray();
  await mirrorToSQLite("workout_logs", logs);

  const muscles = await db.muscles.toArray();
  await mirrorToSQLite("muscles", muscles);

  const objectives = await db.objectives.toArray();
  await mirrorToSQLite("objectives", objectives);

  const tags = await db.tags.toArray();
  await mirrorToSQLite("tags", tags);

  const exMuscles = await db.exercise_muscles.toArray();
  await mirrorToSQLite("exercise_muscles", exMuscles);

  const exTags = await db.exercise_tags.toArray();
  await mirrorToSQLite("exercise_tags", exTags);

  const meta = await db.metadata.toArray();
  await mirrorToSQLite("metadata", meta);
}

/**
 * PHASE 2: SQLite RESTORE LOGIC
 */
export async function restoreFromSQLite() {
  const sqlite = sqliteService.getDatabase();
  
  // 1. Restore Exercises
  const resEx = await sqlite.query("SELECT * FROM exercises");
  if (resEx.values) {
    await db.exercises.bulkPut(resEx.values.map(ex => ({
      ...ex,
      is_clothing_safe: !!ex.is_clothing_safe
    })));
  }

  // 2. Restore Users
  const resUsers = await sqlite.query("SELECT * FROM users");
  if (resUsers.values) {
    await db.users.bulkPut(resUsers.values.map(u => ({
      ...u,
      is_premium: !!u.is_premium
    })));
  }

  // 3. Restore Lists
  const resLists = await sqlite.query("SELECT * FROM workout_lists");
  if (resLists.values) {
    await db.workout_lists.bulkPut(resLists.values.map(l => ({
      ...l,
      is_draft: !!l.is_draft
    })));
  }

  // 3b. Restore List Exercises
  const resListEx = await sqlite.query("SELECT * FROM workout_list_exercises");
  if (resListEx.values) {
    await db.workout_list_exercises.bulkPut(resListEx.values);
  }

  // 4. Restore Logs
  const resLogs = await sqlite.query("SELECT * FROM workout_logs");
  if (resLogs.values) {
    await db.workout_logs.bulkPut(resLogs.values);
  }

  // 5. Restore static mappings
  const resMuscles = await sqlite.query("SELECT * FROM muscles");
  if (resMuscles.values) await db.muscles.bulkPut(resMuscles.values);
  
  const resObjectives = await sqlite.query("SELECT * FROM objectives");
  if (resObjectives.values) await db.objectives.bulkPut(resObjectives.values);

  const resTags = await sqlite.query("SELECT * FROM tags");
  if (resTags.values) await db.tags.bulkPut(resTags.values);

  const resEM = await sqlite.query("SELECT * FROM exercise_muscles");
  if (resEM.values) await db.exercise_muscles.bulkPut(resEM.values);

  const resET = await sqlite.query("SELECT * FROM exercise_tags");
  if (resET.values) await db.exercise_tags.bulkPut(resET.values);

  // 6. Restore Metadata to prevent re-sync & preserve timestamps
  const resMeta = await sqlite.query("SELECT * FROM metadata");
  if (resMeta.values && resMeta.values.length > 0) {
    for (const item of resMeta.values) {
      const hasNumericString =
        item.value !== "" &&
        item.value !== null &&
        item.value !== undefined &&
        !isNaN(Number(item.value));
      const parsedValue = hasNumericString ? Number(item.value) : item.value;
      await db.metadata.put({ key: item.key, value: parsedValue });
    }
  }
}

/**
 * PRODUCTION-GRADE INITIALIZATION
 * 1. Checks if the app data (exercises) is out of sync with the code.
 * 2. Uses "Put" instead of "Add" to update existing exercises (fixing typos).
 * 3. Protects user-customized media (don't overwrite Blobs with default strings).
 */
export async function initializeDatabase() {
  const isWeb = Capacitor.getPlatform() === "web";

  // 1. Initialize SQLite ONLY on native platforms to avoid browser WASM bugs
  // Eviction Detection & Restoration happens BEFORE checking data_pack_version
  if (!isWeb) {
    try {
      await sqliteService.initialize();
      const exerciseCount = await db.exercises.count();
      if (exerciseCount === 0) {
        const sqlite = sqliteService.getDatabase();
        const resEx = await sqlite.query("SELECT exercise_id FROM exercises LIMIT 1");
        if (resEx.values && resEx.values.length > 0) {
          console.warn("IndexedDB was cleared. Restoring from native SQLite backup...");
          await restoreFromSQLite();
        }
      }
    } catch (e) {
      console.warn("SQLite Native Init / Restore failed, falling back to IndexedDB only", e);
    }
  }

  // 1b. Ensure native SQLite purges legacy pre-v5 rows if IndexedDB upgraded
  if (!isWeb) {
    const needsPurge = await db.metadata.get("sqlite_needs_v5_purge");
    if (needsPurge) {
      try {
        const sqlite = sqliteService.getDatabase();
        await sqlite.run("DELETE FROM workout_lists");
        await sqlite.run("DELETE FROM workout_list_exercises");
        await sqlite.run("DELETE FROM workout_logs");
        await db.metadata.delete("sqlite_needs_v5_purge");
      } catch (e) {
        console.warn("SQLite v5 purge warning", e);
      }
    }
  }

  const DATA_VERSION = 1;
  const meta = await db.metadata.get("data_pack_version");

  if (!meta || meta.value < DATA_VERSION) {
    console.log("Database Sync: Updating exercise library to version", DATA_VERSION);
    
    await db.transaction("rw", [
      db.exercises, db.muscles, db.objectives, db.tags, 
      db.exercise_muscles, db.exercise_tags, db.metadata
    ], async () => {
      
      // 1. Sync Static Tables (Muscles, Objectives, Tags)
      await db.muscles.bulkPut(INITIAL_DATA.muscles);
      await db.objectives.bulkPut(INITIAL_DATA.objectives);
      await db.tags.bulkPut(INITIAL_DATA.tags);
      await db.exercise_muscles.bulkPut(INITIAL_DATA.exercise_muscles);
      await db.exercise_tags.bulkPut(INITIAL_DATA.exercise_tags);

      // 2. Smart Sync Exercises
      for (const exercise of INITIAL_DATA.exercises) {
        const existing = await db.exercises.get(exercise.exercise_id);
        
        if (existing) {
          const updateData = { ...exercise };
          // Protect custom uploaded images (both Blobs on Web and native file URLs on Mobile)
          const isCustomImage = existing.image_url instanceof Blob || 
            (typeof existing.image_url === "string" && existing.image_url !== "" && !existing.image_url.startsWith("/images/"));
          
          // Protect custom uploaded videos (both Blobs on Web and native file URLs on Mobile)
          const isCustomVideo = existing.video_link instanceof Blob || 
            (typeof existing.video_link === "string" && existing.video_link !== "");

          if (isCustomImage) delete (updateData as any).image_url;
          if (isCustomVideo) delete (updateData as any).video_link;
          
          await db.exercises.update(exercise.exercise_id, updateData);
        } else {
          await db.exercises.add(exercise);
        }
      }

      // 3. Mark sync as complete
      await db.metadata.put({ key: "data_pack_version", value: DATA_VERSION });
    });
    
    // 4. Perform Phase 2 Sync to SQLite only if it's available
    if (!isWeb) {
      await syncToSQLite().catch(e => console.error("Background SQLite sync failed", e));
    }
    
    console.log("Database Sync: Complete");
  }
}

export function isClockTampered(currentTime: number, lastActiveTime: number | null | undefined): boolean {
  if (typeof lastActiveTime === "number") {
    // Detect backwards clock jump (more than 2 minutes)
    if (currentTime < lastActiveTime - 120000) {
      return true;
    }
  }
  return false;
}

export async function verifyAndRecordActiveTimestamp(
  currentTime?: number,
  storageOverride?: { get: (key: string) => Promise<{ key: string; value: any } | undefined>; put: (entry: { key: string; value: any }) => Promise<any> }
): Promise<boolean> {
  const now = currentTime ?? Date.now();
  const store = storageOverride ?? db.metadata;
  try {
    const entry = await store.get("last_active_timestamp");
    const lastActive = entry && typeof entry.value === "number" ? entry.value : undefined;
    if (isClockTampered(now, lastActive)) {
      return false;
    }
    await store.put({ key: "last_active_timestamp", value: now });
    if (!storageOverride && Capacitor.getPlatform() !== "web") {
      await mirrorToSQLite("metadata", { key: "last_active_timestamp", value: now });
    }
    return true;
  } catch (e) {
    return true;
  }
}

export async function flushDatabase() {
  // 0. Clean up native media files to avoid orphaned storage
  if (Capacitor.isNativePlatform()) {
    try {
      const allExercises = await db.exercises.toArray();
      for (const ex of allExercises) {
        if (typeof ex.image_url === "string" && ex.image_url.startsWith("file://")) {
          await deleteMediaFile(ex.image_url);
        }
        if (typeof ex.video_link === "string" && ex.video_link.startsWith("file://")) {
          await deleteMediaFile(ex.video_link);
        }
      }
    } catch (e) {
      console.warn("Failed to clean up physical media files on flush", e);
    }
  }

  // 1. Clear IndexedDB tables and timestamp metadata
  await db.transaction("rw", [db.users, db.workout_lists, db.workout_list_exercises, db.workout_logs, db.metadata], async () => {
    await db.users.clear();
    await db.workout_lists.clear();
    await db.workout_list_exercises.clear();
    await db.workout_logs.clear();
    await db.metadata.delete("last_active_timestamp");
  });

  // 2. Clear SQLite tables (only on native)
  if (Capacitor.getPlatform() !== "web") {
    try {
      const sqlite = sqliteService.getDatabase();
      await sqlite.run("DELETE FROM users");
      await sqlite.run("DELETE FROM workout_lists");
      await sqlite.run("DELETE FROM workout_list_exercises");
      await sqlite.run("DELETE FROM workout_logs");
      await sqlite.run("DELETE FROM metadata WHERE key = 'last_active_timestamp'");
      await sqliteService.saveWebStore();
    } catch (e) {
      console.error("Failed to flush SQLite tables", e);
    }
  }

  // 3. Clear auth, biometric & queue localStorage artifacts
  if (typeof window !== "undefined") {
    localStorage.removeItem("cubifit-auth-storage");
    localStorage.removeItem("cubifit-workout-storage");
    localStorage.removeItem("cubifit_biometric_user");
  }
}