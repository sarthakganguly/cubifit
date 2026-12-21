# Cubifit 🏋️‍♂️

> **Professional, privacy-first, offline-first micro-workout application for desk workers.**  
> Built for zero cloud dependencies, instant local responsiveness, strict per-user isolation, and complete data autonomy.

---

## 🌟 Key Features

### 🧠 Intelligent Workout Generation & Library
- **Wizard Mode**: Guided 5-step routine builder factoring in discreetness/silence, energy type (`Neutral`, `Energizing`, `Relaxing`, or `Any`), sweat tolerance, office equipment (`Chair`, `Desk`, `Wall`, `Freehand`), and duration (5, 10, or 15 minutes). Strictly honors selected tools, silence, and no-sweat rules across all 180 combinations (`energy` relaxes first only when padding or over-constrained).
- **Smart Exercise Library**: **50 curated desk exercises** with 300ms debounced search and filters for difficulty, intensity, noise level, sweat factor, tools, goal (`objectives`), injury risk, office-clothing safety, and indexed muscle groups — plus `-`/`+` duplicate controls.
- **Onboarding & Starter Routines**: Every new account starts with 2 curated routines (*5-Min Silent Desk Reset* and *Energy Boost Break*). The 3-step getting-started guide sits **above** lists when the user's workout history is empty, and moves **below** all lists for returning users.

### ⚡ Workout Execution & Mandatory Save-List Workflow
- **Save Before You Start**: Clean saved lists launch directly (1-tap **Start** from Home or Queue). Unsaved or modified queues must be saved as a personal, uniquely named list (trimmed, case-insensitive per user) before starting so every session is repeatable and accurately tracked in History. Duplicate names block saving and offer **Overwrite** or a 1-tap numbered suggestion.
- **Vertical Queue Reordering**: Mobile-friendly vertical drag-and-drop powered by `@dnd-kit`, paired with accessible **Move Up / Move Down** buttons and confirmation on `Clear All`.
- **Isolated 60fps Timer (`TimerRing`)**: Ref-synchronized countdown timer isolated from parent re-renders, eliminating stale-closure auto-skip bugs while maintaining smooth media playback.
- **Transition Buffer & Audio/Haptics**: Configurable **Get Ready** countdown buffer (`0s`, `3s`, `5s`, `10s`), native haptics on Android (`@capacitor/haptics`), Web Audio completion chimes on Web (with toggle in Settings), automatic screen keep-awake, and Previous/Restart controls.
- **Immediate Auto-Pause on Backgrounding**: Active workouts pause immediately when the app is backgrounded or screen is locked (`@capacitor/app`). Leaving early keeps the queue intact.
- **Accurate History**: Tracks active duration (excluding pause time), completed vs. skipped exercise counts, summary stats, and per-entry deletion.

### 🔒 Security, Privacy & Strict Per-User Isolation
- **Zero-Cloud Architecture**: 100% of workouts, logs, profiles, and media remain on your device. Zero analytics, zero telemetry, zero remote fonts/CDNs.
- **Strict Per-User Scoping**: Saved lists (`workout_lists`), history (`workout_logs`), completion counts (`list_id`-keyed), and JSON backups are strictly isolated to the signed-in `user_id`.
- **Design B — Desk Momentum Auth UI**: Energetic Light/Dark kinetic hero banner with inline theme toggle, live `5m` progress ring, overlapping rounded form sheet, and automatic default to **Sign Up** on devices with zero local accounts.
- **Hardened Local Auth**: Passwords and 16-character recovery passkeys are hashed with Web Crypto `PBKDF2-SHA-256` (100,000 iterations, unique 16-byte random salts), with legacy fallback verification.
- **Native Biometrics**: Hardware FaceID / Fingerprint login via `@capgo/capacitor-native-biometric` (verified against stored password hash; invalidated automatically on password reset).
- **Full Data Portability**: Per-user JSON backup export and ID-remapped import (browser download on Web; `Directory.Documents` via `@capacitor/filesystem` on Android).

### 🎨 Personalization & Accessibility
- **Local Media Manager**: Upload custom demonstration images and videos (up to 5MB; stored as Blobs on Web and sandboxed files via `@capacitor/filesystem` on Android).
- **Dynamic Theming & WCAG AA Contrast**: Light/Dark mode toggle with custom CSS variable controls (`--primary-fg` ensures `7.32:1` dark-mode button contrast on `#F97316`), `4.5:1` contrast warnings, and a fixed high-contrast Reset button.
- **Accessible Controls**: `aria-label`, `role="switch"`, `role="dialog"` modals with `Escape` handling, `role="alert"` inline errors, in-app `Toast` notifications (zero blocking `alert()`/`confirm()`), and full safe-area inset protection.

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | [React 19](https://react.dev/) + TypeScript + Vite 6 |
| **Routing** | [React Router 6](https://reactrouter.com/) |
| **Styling** | [Tailwind CSS 4](https://tailwindcss.com/) |
| **State Management** | [Zustand](https://github.com/pmndrs%2Fzustand) (`useUIStore`, `useWorkoutStore`, `useAuthStore`) |
| **Primary Database (UI)** | [Dexie.js 4](https://dexie.org/) (IndexedDB v5 with `useLiveQuery`) |
| **Durable Backup Database (Mobile)** | [Capacitor SQLite 6](https://github.com/capacitor-community/sqlite) (Native schema v2) |
| **Mobile Runtime** | [Capacitor 6](https://capacitorjs.com/) (v1.0: Android portrait; iOS deferred to v1.1) |
| **Animations & Icons** | [Motion](https://motion.dev/) & [Lucide React](https://lucide.dev/) |
| **Drag & Drop** | [@dnd-kit](https://dndkit.com/) |
| **Testing** | Node.js built-in test runner via `tsx --test` |

---

## 🚀 Getting Started (Docker)

Cubifit is fully containerized. To keep your host machine clean, **all execution must take place inside Docker**.

### Prerequisites
- Docker and Docker Compose installed.

### Quick Start
```bash
# 1. Clone the repository and enter directory
cd cubifit

# 2. Start the development server
docker compose up -d

# 3. Access the application in your browser
# Open http://localhost:3000
```

### Development Commands

| Task | Command |
|---|---|
| **Start Dev Server** | `docker compose up -d` |
| **View Live Logs** | `docker compose logs -f deskfit-dev` |
| **Run Unit Tests** | `docker compose exec -T deskfit-dev npm test` |
| **Typecheck / Lint** | `docker compose exec -T deskfit-dev npm run lint` |
| **Production Build** | `docker compose exec -T deskfit-dev npm run build` |
| **Install New Package** | `docker compose exec deskfit-dev npm install <package>` |
| **Stop Dev Server** | `docker compose down` |

---

## 📱 Android Build & Release Pipeline

All Android builds, asset synchronization, and keystore generation run inside Docker containers without requiring local Android SDK or JDK installations on your host. Ensure `deskfit-dev` is running (`docker compose up -d`) and build the Android toolchain image once:

```bash
docker build -f Dockerfile.android -t cubifit-android .
```

### 1. Build & Sync Web Assets to Android
```bash
docker compose exec -T deskfit-dev npm run build
docker compose exec -T deskfit-dev npx cap sync android
```

### 2. Build Debug APK (Installable)
```bash
docker run --rm --network host --volumes-from deskfit-dev -w /app/android cubifit-android ./gradlew assembleDebug
```
Output artifact: `android/app/build/outputs/apk/debug/app-debug.apk`

### 3. Build Release APK (R8 Minified, Unsigned Fallback)
When signing credentials are not provided, the build automatically produces an R8-minified unsigned release APK:
```bash
docker run --rm --network host --volumes-from deskfit-dev -w /app/android cubifit-android ./gradlew assembleRelease
```
Output artifact: `android/app/build/outputs/apk/release/app-release-unsigned.apk`

### 4. Release Keystore Generation & Signed Builds
Generate a release keystore using `keytool` inside Docker:
```bash
docker run --rm -v $(pwd):/app -w /app cubifit-android \
  keytool -genkeypair -v -keystore cubifit-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias cubifit
```

Pass credentials via environment variables to produce a signed release APK:
```bash
docker run --rm --network host --volumes-from deskfit-dev \
  -e CUBIFIT_KEYSTORE_PATH=/app/cubifit-release.jks \
  -e CUBIFIT_KEYSTORE_PASSWORD=your_keystore_password \
  -e CUBIFIT_KEY_ALIAS=cubifit \
  -e CUBIFIT_KEY_PASSWORD=your_key_password \
  -w /app/android cubifit-android ./gradlew assembleRelease
```
Output artifact: `android/app/build/outputs/apk/release/app-release.apk`

---

## 🏗 Architectural Highlights

### Hybrid Persistence Strategy (Dexie v5 + Capacitor SQLite v2)
- **Primary (UI / Reactivity):** **Dexie.js (IndexedDB)** drives all reactive component queries via `useLiveQuery`.
- **Secondary (Durable Mirror):** **Capacitor SQLite** acts as a redundant persistence layer on native Android. Mutating operations commit to Dexie first, then mirror atomically to SQLite via `executeSet` (**outside** Dexie transactions).
- **Eviction Resilience:** On native boot, Cubifit checks for empty IndexedDB and runs `restoreFromSQLite()` *before* evaluating `data_pack_version` or seeding defaults.
- **Zero-Cloud Manifest:** Android enforces `android:allowBackup="false"`, portrait orientation lock, `windowSoftInputMode="adjustResize"`, and minimal permissions (unused notification permissions removed).
- *Reference:* [ADR-001: Hybrid Persistence Architecture](docs/decisions/ADR-001-hybrid-persistence-dexie-sqlite.md)

### Efficient Binary Media Handling
Cubifit stores raw **binary Blobs** on the Web and sandboxed files via `@capacitor/filesystem` on Android (never Base64 strings in DB rows).
- *Reference:* [ADR-003: Binary Media Storage](docs/decisions/ADR-003-binary-media-storage-and-filesystem.md)

---

## 📚 Project Documentation

- 📋 [**Product Requirements Document (PRD)**](docs/PRD.md) — Business goals, personas, v1.0/v1.1 scope, functional specs, and edge-case matrix.
- 📐 [**Architecture Decision Records (ADRs)**](docs/decisions/):
  - [ADR-001: Hybrid Persistence Architecture (Dexie v5 + SQLite v2)](docs/decisions/ADR-001-hybrid-persistence-dexie-sqlite.md)
  - [ADR-002: Zero-Cloud Local Authentication, Per-User Isolation & Recovery](docs/decisions/ADR-002-zero-cloud-local-authentication.md)
  - [ADR-003: Binary Media Storage & Native Filesystem](docs/decisions/ADR-003-binary-media-storage-and-filesystem.md)
  - [ADR-004: Isolated 60fps Timer & Immediate Background Auto-Pause](docs/decisions/ADR-004-isolated-timer-and-native-background-notifications.md)
- 🤖 [**AI Agent Guidelines**](docs/AGENTS.md) — Operating contract, architectural invariants, and Docker execution rules.
- 📝 [**Roadmap Tracker**](docs/TODO.md) — Completed v1.0 milestones and deferred v1.1 items.

---

## 🗺️ Release Roadmap (v1.0 Web & Android; iOS Deferred to v1.1)

- [x] **Native Foundation (Capacitor 6):** Android project configured (portrait lock, R8 minification, conditional signing, `allowBackup="false"`).
- [x] **Data Durability & Isolation:** Dexie v5 + SQLite v2 user-scoped schema, eviction recovery, atomic mirroring, and per-user JSON backup/import.
- [x] **Auth & Security:** PBKDF2-SHA-256 passwords & recovery passkeys, biometric credential verification, and Design B auth UI.
- [x] **Core Flows:** Strict Wizard filter engine, 50-exercise Library, vertical Queue with mandatory Save List gate, `TimerRing` fix, audio chimes, transition buffer, and history-aware Home guide.
- [ ] **v1.1 Deferred:** iOS native build/packaging, 7-day trial lockout re-enablement & license validation, and signed production Play Store keystore.

---

## 📄 Privacy Notice

Cubifit is strictly local-first. All accounts, workout lists, logs, and custom media remain on your device. Clearing browser site data removes local data unless you perform a manual JSON export via Settings.
