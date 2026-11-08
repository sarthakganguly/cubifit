# ADR-001: Hybrid Persistence Architecture (Dexie.js + Capacitor SQLite)

## Status
Accepted

## Date
2026-11-08

## Context
Cubifit is an offline-first fitness application targeting both desktop browsers and mobile platforms (iOS and Android via Capacitor).
Key requirements:
1. **Real-time UI Reactivity:** Complex multi-faceted screens (Library, Queue, Home) need fast, reactive data bindings that update automatically as data changes.
2. **Durability Against OS Storage Eviction:** Mobile operating systems (particularly iOS Safari / WKWebView) aggressively evict WebView storage (IndexedDB, LocalStorage, Cache API) when device storage is constrained or if the app has been unused for several weeks.
3. **Web Velocity:** Development and testing should happen 90% in standard desktop browsers without requiring native compilation on every code change.

## Decision
We implement a **Hybrid Persistence Architecture**:
- **Primary Reactive Layer (Frontend):** **Dexie.js (IndexedDB)** is used for all frontend queries and UI interactions. Components leverage Dexie's `useLiveQuery` hook for declarative, non-blocking UI updates.
- **Secondary Durable Layer (Native Mobile):** **Capacitor SQLite** operates as a redundant native persistence store.
- **Mirroring Contract:** All mutating operations (inserts, updates, and deletes) performed in IndexedDB are mirrored to the native SQLite database.
- **Eviction Detection & Restoration:** On application launch, if the app is running on a native platform and IndexedDB is empty (indicating operating system cache eviction), Cubifit automatically restores all tables from the native SQLite backup before mounting the UI.

## Alternatives Considered

### Pure IndexedDB (Dexie Only)
- **Pros:** Fast web development, built-in Dexie hooks (`useLiveQuery`).
- **Cons:** On iOS devices, WKWebView IndexedDB can be purged without notice, causing catastrophic user data loss (deleted workout logs, routines, and user accounts).
- **Rejected:** Unacceptable risk for a production mobile fitness app.

### Pure SQLite Only (No IndexedDB)
- **Pros:** Maximum persistence guarantees across mobile OS storage sweeps.
- **Cons:** SQLite in browser environments requires heavy WebAssembly binaries (`sql.js` / `jeep-sqlite`), which causes significant memory overhead and browser crashes during development. Furthermore, SQLite lacks native React live-query subscription mechanisms without writing custom observable wrappers.
- **Rejected:** Slows down web development velocity and introduces WASM memory instability in web builds.

## Consequences
- **Positive:** 100% resilient against iOS/Android WebView storage evictions while keeping browser development instant and reactive.
- **Positive:** Zero cloud backends required for data durability.
- **Negative / Trade-off:** Mutating operations must ensure two databases stay in sync. A centralized mirroring utility (`mirrorToSQLite`, `mirrorDeleteFromSQLite`) must be maintained.
