import { Capacitor } from "@capacitor/core";
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from "@capacitor-community/sqlite";

class SQLiteService {
  private sqlite: SQLiteConnection = new SQLiteConnection(CapacitorSQLite);
  private db: SQLiteDBConnection | null = null;
  private dbName: string = "cubifit_db";

  async initialize() {
    if (Capacitor.getPlatform() === "web") {
      return;
    }

    this.db = await this.sqlite.createConnection(
      this.dbName,
      false, // encrypted
      "no-encryption",
      1, // version
      false // readonly
    );

    await this.db.open();
    await this.runMigrations();
  }

  private async runMigrations() {
    if (!this.db) return;

    // Define the schema using a single transaction/execute string
    const schema = `
      CREATE TABLE IF NOT EXISTS metadata (
        key TEXT PRIMARY KEY,
        value TEXT
      );
      CREATE TABLE IF NOT EXISTS exercises (
        exercise_id INTEGER PRIMARY KEY,
        name_key TEXT,
        description_key TEXT,
        duration_sec INTEGER,
        objective_id INTEGER,
        difficulty TEXT,
        intensity TEXT,
        noise_level TEXT,
        sweat_factor TEXT,
        is_clothing_safe BOOLEAN,
        posture_benefit TEXT,
        injury_risk TEXT,
        discreetness TEXT,
        time_to_start TEXT,
        energy_type TEXT,
        tools TEXT,
        video_link TEXT,
        image_url TEXT
      );
      CREATE TABLE IF NOT EXISTS muscles (
        muscle_id INTEGER PRIMARY KEY,
        name_key TEXT UNIQUE
      );
      CREATE TABLE IF NOT EXISTS objectives (
        objective_id INTEGER PRIMARY KEY,
        name_key TEXT UNIQUE
      );
      CREATE TABLE IF NOT EXISTS tags (
        tag_id INTEGER PRIMARY KEY,
        name_key TEXT UNIQUE
      );
      CREATE TABLE IF NOT EXISTS exercise_muscles (
        exercise_id INTEGER,
        muscle_id INTEGER,
        PRIMARY KEY (exercise_id, muscle_id)
      );
      CREATE TABLE IF NOT EXISTS exercise_tags (
        exercise_id INTEGER,
        tag_id INTEGER,
        PRIMARY KEY (exercise_id, tag_id)
      );
      CREATE TABLE IF NOT EXISTS workout_lists (
        list_id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        list_name TEXT NOT NULL,
        normalized_name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER,
        is_draft BOOLEAN DEFAULT 0,
        total_duration INTEGER,
        exercise_count INTEGER
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_workout_lists_user_norm_name
        ON workout_lists(user_id, normalized_name)
        WHERE is_draft = 0;
      CREATE TABLE IF NOT EXISTS workout_list_exercises (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        list_id INTEGER NOT NULL,
        exercise_id INTEGER NOT NULL,
        position INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        passkey TEXT,
        created_at INTEGER,
        is_premium BOOLEAN,
        license_key TEXT
      );
      CREATE TABLE IF NOT EXISTS workout_logs (
        log_id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        list_id INTEGER,
        list_name TEXT NOT NULL,
        total_duration INTEGER NOT NULL,
        start_time INTEGER NOT NULL,
        end_time INTEGER NOT NULL,
        pause_duration INTEGER DEFAULT 0,
        completed_exercises INTEGER,
        total_exercises INTEGER
      );
    `;

    // Check schema version; rebuild user-scoped tables on v1 -> v2 upgrade (discarding unowned legacy rows)
    const verRes = await this.db.query("PRAGMA user_version");
    const currentVersion = verRes.values?.[0]?.user_version ?? 0;

    if (currentVersion < 2) {
      await this.db.execute(`
        DROP TABLE IF EXISTS workout_list_exercises;
        DROP TABLE IF EXISTS workout_lists;
        DROP TABLE IF EXISTS workout_logs;
      `);
      await this.db.execute(schema);
      await this.db.execute("PRAGMA user_version = 2;");
    } else {
      await this.db.execute(schema);
    }
  }

  getDatabase() {
    if (!this.db) throw new Error("Database not initialized");
    return this.db;
  }

  async saveWebStore() {
    // No-op: SQLite is strictly native per ADR-001
  }
}

export const sqliteService = new SQLiteService();
