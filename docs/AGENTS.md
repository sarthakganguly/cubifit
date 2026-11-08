# AI Agent Guidelines & Operating Contract for Cubifit

This document outlines the engineering principles, architectural contracts, and operational rules that all AI coding assistants must strictly adhere to when modifying the Cubifit codebase.

---

## ⚠️ Critical Operational Rule: Docker-Only Execution

> **Keep the local environment clean.** NEVER execute Node.js, npm, or build scripts directly on the host operating system.

All dependencies, linting, tests, and builds must execute inside the Docker development container:

```bash
# Typecheck & Linting
docker compose run --rm deskfit-dev npm run lint

# Production Bundle Build
docker compose run --rm deskfit-dev npm run build

# Package Installation
docker compose exec deskfit-dev npm install <package>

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
- **Match existing project conventions** (Tailwind CSS, Zustand atomic stores, React 19 patterns).
- **Identify dead code:** If unrelated dead code is discovered, surface it to the user rather than deleting it silently.

### 4. Goal-Driven Execution
> Define success criteria. Loop until verified.

- Run verification inside the Docker container after every logical change.
- A task is only complete when both `npm run lint` (`tsc --noEmit`) and `npm run build` pass with exit code 0.

---

## Architectural Contracts

### 1. Hybrid Persistence Contract (Dexie + SQLite)
- **UI Queries:** Always use Dexie.js (`db.exercises`, `db.workout_lists`, etc.) with `useLiveQuery` for reactive component state.
- **Durability Mirroring:** Any mutating database operation (insert, update, delete) must mirror its change to native SQLite via `mirrorToSQLite()` or `mirrorDeleteFromSQLite()` to prevent data loss on iOS/Android WebView eviction.
- **Schema & Version Consistency:** Changes to database tables must be reflected in both Dexie `version()` stores in `src/db.ts` and the SQLite migration schema in `src/lib/sqlite.ts`.
- **See:** [ADR-001: Hybrid Persistence Architecture](file:///home/sarthakganguly/cubifit/docs/decisions/ADR-001-hybrid-persistence-dexie-sqlite.md).

### 2. Zero-Cloud Privacy Contract
- Under no circumstances should user data, workout logs, or telemetry leave the local device.
- Never introduce third-party cloud SDKs, external fonts, remote analytics, or remote CDN images.
- All media and assets must be bundled locally or stored in native local storage.
- **See:** [ADR-002: Zero-Cloud Local Authentication](file:///home/sarthakganguly/cubifit/docs/decisions/ADR-002-zero-cloud-local-authentication.md).

### 3. Media Storage Discipline
- **Never store Base64 strings** in database rows for demonstration videos or high-res images.
- Store Blobs directly in IndexedDB on Web, or save to native device documents via `@capacitor/filesystem` on Mobile.
- **See:** [ADR-003: Binary Media Storage](file:///home/sarthakganguly/cubifit/docs/decisions/ADR-003-binary-media-storage-and-filesystem.md).

### 4. Component Isolation & High-Performance Timer
- Avoid high-frequency interval updates (100ms or 60fps) in global state or parent screen containers.
- Isolate timer rendering to dedicated sub-components (`TimerRing`) to avoid video/DOM re-render thrashing.
- **See:** [ADR-004: Isolated Timer Component](file:///home/sarthakganguly/cubifit/docs/decisions/ADR-004-isolated-timer-and-native-background-notifications.md).

---

## Documentation Standards
- **Product Requirements:** Refer to and maintain [docs/PRD.md](file:///home/sarthakganguly/cubifit/docs/PRD.md) for business requirements, user personas, and state machines.
- **Architectural Decisions:** Significant technical decisions, library adoptions, or structural changes must be documented as an ADR in [docs/decisions/](file:///home/sarthakganguly/cubifit/docs/decisions/) matching the standard ADR format.
