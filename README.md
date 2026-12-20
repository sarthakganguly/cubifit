# Cubifit 🏋️‍♂️

> **Professional, privacy-first, offline-first micro-workout application for desk workers.**  
> Built for zero cloud dependencies, instant local responsiveness, and complete data autonomy.

---

## 🌟 Key Features

### 🧠 Intelligent Workout Generation
- **Wizard Mode**: Guided multi-step routine builder factoring in office equipment (`Chair`, `Desk`, `Wall`, `Freehand`), noise constraints, energy levels, and time commitments (5, 10, or 15 minutes).
- **Smart Filtering**: Full exercise library with real-time debounced search, difficulty rating, sweat factor, and indexed muscle group isolation.

### ⚡ Professional Workout Execution
- **Isolated 60fps Timer**: Custom-engineered timer sub-component that isolates high-frequency DOM updates, preventing parent re-renders and maintaining smooth video playback with minimal battery draw.
- **Dynamic Queue**: Touch-friendly drag-and-drop reordering powered by `@dnd-kit`.
- **Immediate Auto-Pause on Backgrounding**: Active workouts automatically pause immediately when the app is backgrounded or screen is locked, preserving accurate workout durations and battery.
- **Haptic & Screen Wake**: Native physical haptic pulses on interval completion with automatic screen keep-awake.

### 🔒 Security, Privacy & Local Auth
- **Zero-Cloud Architecture**: 100% of workouts, logs, profiles, and media remain on your device. Zero analytics, zero telemetry.
- **Secure Local Auth**: Passwords hashed using industry-standard `PBKDF2-SHA-256` (100,000 iterations with unique 16-byte cryptographically secure salts) via the Web Crypto API, with backwards-compatible fallback.
- **16-Character Passkey Recovery**: Cryptographically secure, offline account recovery passkey (hashed with PBKDF2 before storage).
- **Native Biometrics**: Hardware FaceID / TouchID support via native device Keystore / Keychain.
- **Full Data Portability**: Integrated client-side JSON export tool for manual backups and migration (supports Web browser downloads and native Android Documents filesystem).

### 🎨 Personalization & Theming
- **Local Media Manager**: Upload custom demonstration images and videos (stored natively as Blobs on Web, and native sandboxed Filesystem on Mobile).
- **Dynamic Theming & WCAG Contrast Guard**: Full dark/light mode toggle with custom CSS variable controls, zero flash of unstyled content (FOUC), and an enforced WCAG 2.1 `4.5:1` contrast guard with a high-contrast Reset fallback.

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | [React 19](https://react.dev/) |
| **Routing** | [React Router 6](https://reactrouter.com/) |
| **Styling** | [Tailwind CSS 4](https://tailwindcss.com/) |
| **State Management** | [Zustand](https://github.com/pmndrs%2Fzustand) (Atomic UI, Auth, and Workout stores) |
| **Primary Database (UI)** | [Dexie.js](https://dexie.org/) (Reactive IndexedDB wrapper with `useLiveQuery`) |
| **Durable Backup Database (Mobile)** | [Capacitor SQLite](https://github.com/capacitor-community/sqlite) |
| **Mobile Runtime** | [Capacitor 6](https://capacitorjs.com/) (iOS & Android) |
| **Animations & Icons** | [Motion](https://motion.dev/) & [Lucide React](https://lucide.dev/) |
| **Drag & Drop** | [@dnd-kit](https://dndkit.com/) |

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

All Android builds, asset synchronization, and keystore generation run inside Docker containers without requiring local Android SDK or JDK installations on your host. Ensure the `deskfit-dev` container is running (`docker compose up -d`) and build the Android toolchain image once:

```bash
docker build -f Dockerfile.android -t cubifit-android .
```

### 1. Build & Sync Web Assets to Android
```bash
# Build the production web bundle and sync native assets to Android
docker compose exec -T deskfit-dev npm run build
docker compose exec -T deskfit-dev npx cap sync android
```

### 2. Build Debug APK (Installable)
```bash
docker run --rm --network host --volumes-from deskfit-dev -w /app/android cubifit-android ./gradlew assembleDebug
```
Output artifact: `android/app/build/outputs/apk/debug/app-debug.apk`

### 3. Build Release APK (Unsigned Fallback)
When signing credentials are not provided, the build automatically produces an unsigned release APK with R8 minification enabled:
```bash
docker run --rm --network host --volumes-from deskfit-dev -w /app/android cubifit-android ./gradlew assembleRelease
```
Output artifact: `android/app/build/outputs/apk/release/app-release-unsigned.apk`

### 4. Release Keystore Generation & Signed Builds
To sign release builds for production or Google Play distribution, generate a release keystore using `keytool` inside the Docker container:

```bash
# Generate a new release keystore inside Docker
docker run --rm -v $(pwd):/app -w /app cubifit-android \
  keytool -genkeypair -v -keystore cubifit-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias cubifit
```

Once generated, pass the credentials as environment variables to produce a signed release APK:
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

### Hybrid Persistence Strategy (Dexie + Capacitor SQLite)
To achieve production-grade durability on mobile without sacrificing browser development velocity, Cubifit employs a dual-database architecture:
- **Primary (UI / Reactivity):** **Dexie.js (IndexedDB)** drives all frontend components. Real-time subscriptions are managed declaratively using `useLiveQuery`.
- **Secondary (Durable Mirror):** **Capacitor SQLite** acts as a redundant persistence layer on native devices. Every insert, update, and delete is mirrored to SQLite.
- **Eviction Resilience:** Mobile operating systems (especially iOS) aggressively evict WebView storage when device storage is low. On boot, Cubifit detects IndexedDB purges and automatically restores state from native SQLite.
- *Reference:* [ADR-001: Hybrid Persistence Architecture](docs/decisions/ADR-001-hybrid-persistence-dexie-sqlite.md)

### Efficient Binary Media Handling
Unlike prototypes that store Base64 strings (bloating memory by 33% and causing garbage collection spikes), Cubifit stores raw **binary Blobs** on the Web and utilizes `@capacitor/filesystem` on mobile devices.
- *Reference:* [ADR-003: Binary Media Storage](docs/decisions/ADR-003-binary-media-storage-and-filesystem.md)

---

## 📚 Project Documentation

Detailed project architecture and business requirements are organized in [`docs/`](docs/):

- 📋 [**Product Requirements Document (PRD)**](docs/PRD.md) — Comprehensive business goals, user personas, monetization model, and feature specifications.
- 📐 [**Architecture Decision Records (ADRs)**](docs/decisions/) — Historical context and technical trade-offs for core system decisions:
  - [ADR-001: Hybrid Persistence Architecture (Dexie + SQLite)](docs/decisions/ADR-001-hybrid-persistence-dexie-sqlite.md)
  - [ADR-002: Zero-Cloud Local Authentication & Recovery](docs/decisions/ADR-002-zero-cloud-local-authentication.md)
  - [ADR-003: Binary Media Storage & Native Filesystem](docs/decisions/ADR-003-binary-media-storage-and-filesystem.md)
  - [ADR-004: Isolated 60fps Timer & Immediate Background Auto-Pause](docs/decisions/ADR-004-isolated-timer-and-native-background-notifications.md)
- 🤖 [**AI Agent Guidelines**](docs/AGENTS.md) — Operating contract, principles, and Docker requirements for AI coding assistants.
- 📝 [**Roadmap Tracker**](docs/TODO.md) — Current implementation milestones and feature checklist.

---

## 🗺️ Mobile Roadmap (v1.0 Web & Android; iOS Deferred to v1.1)

### 🏗️ Phase 1: Native Foundation (Capacitor)
- [x] **Capacitor Integration**: Initialize `@capacitor/core` and `@capacitor/cli`.
- [x] **Platform Setup**: Native Android and iOS projects generated (v1.0 ships Web & Android; iOS packaging deferred to v1.1).
- [x] **App Assets**: Icon and splash screen native structure.

### 💾 Phase 2: Native Persistence & Performance
- [x] **SQLite Adapter**: Redundant persistence layer with automatic eviction detection & recovery.
- [x] **Filesystem API**: Store user-uploaded exercise media directly in native storage via `@capacitor/filesystem`.
- [x] **Resource Cleanup**: Automated garbage collection of overwritten/deleted media files.

### ⚡ Phase 3: Hardware & OS Integration
- [x] **Immediate Background Auto-Pause**: Active workouts pause immediately on background/screen-lock (`@capacitor/app`).
- [x] **Haptic Feedback**: Physical vibrations for interval completion (`@capacitor/haptics`).
- [x] **Keep Screen On**: Screen wake lock prevents display sleep during routines (`@capacitor-community/keep-awake`).
- [x] **Biometric Auth**: Native FaceID / TouchID biometric login (`@capgo/capacitor-native-biometric`).

### 🎨 Phase 4: Native UI/UX Polish
- [x] **Safe Area Management**: Device notch and home indicator padding handled via `safe-area-inset`.
- [x] **Back-Button Support**: Hardware back-button handling for Android using `@capacitor/app`.

---

## 📄 License & Privacy Notice

Cubifit is designed for local-first use. All data is stored strictly on your device. Clearing your browser cache or site data will remove workout logs unless you perform a manual JSON export via Settings.
