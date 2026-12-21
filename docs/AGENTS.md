# AI Agent Guidelines & Operating Contract for Cubifit

This document outlines the engineering principles, architectural contracts, and operational rules that all AI coding assistants must strictly adhere to when modifying the Cubifit codebase.

---

## ⚠️ Critical Operational Rule: Docker-Only Execution

> **Keep the local environment clean.** NEVER execute Node.js, npm, or build scripts directly on the host operating system.

All dependencies, linting, tests, and builds must execute inside Docker (`deskfit-dev` / `cubifit-android`):

```bash
# Typecheck & Linting
docker compose exec -T deskfit-dev npm run lint

# Unit Tests
docker compose exec -T deskfit-dev npm test

# Production Bundle Build & Android Sync
docker compose exec -T deskfit-dev npm run build
docker compose exec -T deskfit-dev npx cap sync android

# Package Installation
docker compose exec deskfit-dev npm install <package>

# Android APKs (Debug & R8-Minified Release)
docker run --rm --network host --volumes-from deskfit-dev -w /app/android cubifit-android ./gradlew assembleDebug assembleRelease

# View Container Logs
docker compose logs -f deskfit-dev
```

---

## The Four Core Engineering Principles

### 1. Think Before Coding
> Don't assume. Don't hide confusion. Surface tradeoffs.

- **State assumptions explicitly** — If requirements are ambiguous, clarify before executing.
- **Present multiple interpretations** — Don't silently pick an arbitrary approach.
- **Push back when warranted** — If a simpler or safer design exists, recommend it.
- **Stop when confused** — Name the blocker immediately.

### 2. Simplicity First
> Minimum code that solves the problem. Nothing speculative.

- **No speculative features** beyond what was requested.
- **No premature abstractions** for single-use code.
- **No dead code artifacts** — remove shims, unused variables, and abandoned functions created by changes.
- **Rewrite to simplify:** If 200 lines can be cleanly expressed in 50, simplify it.

### 3. Surgical Changes
> Touch only what you must. Clean up only your own mess.

- **Don't touch unrelated code**, comments, or formatting.
- **Don't refactor code** that is functioning properly unless explicitly asked.
- **Match existing project conventions** (Tailwind CSS 4, Zustand atomic stores, React 19 patterns).
- **Identify dead code:** If unrelated dead code is discovered, surface it to the user rather than deleting it silently.

### 4. Goal-Driven Execution
> Define success criteria. Loop until verified.

- Run verification inside Docker after every logical change.
- A task is only complete when `npm run lint` (`tsc --noEmit`), `npm test`, and `npm run build` all pass with exit code 0 (and `npx cap sync android` when web/native changes ship to Android).

---

## Architectural Contracts

### 1. Hybrid Persistence & Transaction Separation Contract (Dexie v5 + SQLite v2)
- **UI Queries:** Always use Dexie.js (`db.exercises`, `db.workout_lists`, etc.) with `useLiveQuery` for reactive component state.
- **Durability Mirroring:** Any mutating database operation (insert, update, delete) must mirror its change to native SQLite via `mirrorToSQLite()` (atomic `executeSet`) or `mirrorDeleteFromSQLite()`.
- **Never Mirror Inside Dexie Transactions:** Always `await mirrorToSQLite()` / `mirrorDeleteFromSQLite()` strictly **after** a `db.transaction("rw", ...)` block commits to avoid IndexedDB `TransactionInactiveError` / `PrematureCommitError`.
- **Schema & Version Consistency:** Changes to database tables must be reflected in both Dexie `version()` stores in [src/db.ts](../src/db.ts) and the SQLite migration schema (`PRAGMA user_version`) in [src/lib/sqlite.ts](../src/lib/sqlite.ts).
- **See:** [ADR-001: Hybrid Persistence Architecture](decisions/ADR-001-hybrid-persistence-dexie-sqlite.md).

### 2. Strict Per-User Data Isolation & Save-List Contract
- Every `workout_lists` and `workout_logs` row must carry a valid `user_id` and queries/deletes/backups must filter strictly by the signed-in `user.id`.
- Non-draft list names must be unique per `user_id` after trimming and lowercasing (`[user_id+normalized_name]` in Dexie; unique partial index in SQLite).
- Unsaved or modified workout queues must be saved via `saveUserWorkoutList()` ([src/lib/workoutLists.ts](../src/lib/workoutLists.ts)) before entering `/workout`.
- **See:** [ADR-002: Zero-Cloud Local Authentication & Recovery](decisions/ADR-002-zero-cloud-local-authentication.md).

### 3. Zero-Cloud Privacy Contract
- Under no circumstances should user data, workout logs, or telemetry leave the local device.
- Never introduce third-party cloud SDKs, external fonts, remote analytics, or remote CDN images.
- All media and assets must be bundled locally or stored in native local storage.
- Android `AndroidManifest.xml` must maintain `android:allowBackup="false"`.

### 4. Media Storage Discipline
- **Never store Base64 strings** in database rows for demonstration videos or high-res images.
- Store Blobs directly in IndexedDB on Web, or save to native device documents via `@capacitor/filesystem` on Android.
- **See:** [ADR-003: Binary Media Storage](decisions/ADR-003-binary-media-storage-and-filesystem.md).

### 5. Component Isolation & High-Performance Timer
- Avoid high-frequency interval updates (100ms or 60fps) in global state or parent screen containers.
- Isolate timer rendering to `TimerRing` using synchronous ref resets (`timeLeftRef`) so advancing/skipping never triggers stale-state auto-skip cascades.
- **See:** [ADR-004: Isolated Timer Component](decisions/ADR-004-isolated-timer-and-native-background-notifications.md).

---

## Documentation Standards
- **Product Requirements:** Maintain [docs/PRD.md](PRD.md) for business requirements, personas, and edge-case mitigations.
- **Architectural Decisions:** Record significant technical decisions in [docs/decisions/](decisions/).
