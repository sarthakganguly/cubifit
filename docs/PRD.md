# Product Requirements Document (PRD): Cubifit

**Product Name:** Cubifit  
**Document Version:** 1.1.0 (Aligned to v1.0 Web & Android Release)  
**Status:** Approved  
**Last Updated:** 2026-12-21  
**Target Platforms:** Modern Web Browsers & Android (Portrait, via Capacitor 6). *iOS native packaging deferred to v1.1.*  

---

## 1. Executive Summary & Product Vision

### 1.1 Problem Statement
Sedentary desk work leads to chronic musculoskeletal fatigue, postural breakdown, reduced metabolic activity, and mental burnout. Most commercial fitness apps fail desk workers because they:
1. Demand 30–60 minutes of high-intensity, sweaty workouts requiring gym apparel and open floor space.
2. Rely heavily on cloud backends, tracking user telemetry, biometric records, and workout logs.
3. Require high noise or active jumping, making them unusable in quiet office environments or during quick work breaks.
4. Suffer from subscription fatigue with aggressive recurring monthly charges.

### 1.2 Solution
**Cubifit** is a professional, privacy-first, local-centric micro-workout application tailored specifically for desk and cubicle workers. It enables users to dynamically generate, customize, and execute short 5-to-15 minute exercise routines directly at their desks using standard office furniture (Chair, Desk, Wall, or Freehand) with zero cloud dependencies, zero telemetry, and complete offline autonomy.

---

## 2. Target Audience & User Personas

| Persona | Environment & Constraints | Core Goal | Key Feature Needed |
|---|---|---|---|
| **Office Cubicle Worker** | Shared corporate office; corporate attire; near coworkers; cannot jump or sweat. | Relieve wrist/neck strain without drawing attention or sweating. | Discreetness & Noise filter ("Silent", "None" sweat, "Discreet"). |
| **Remote Software Engineer** | Home office; long sedentary coding sessions; privacy-conscious. | Quick 5–10 min postural reset between sprints without cloud tracking. | Wizard mode auto-generation, 100% offline local-first storage. |
| **Desk Worker with Old Injuries** | Ergonomically constrained; prone to lower back or repetitive strain injuries. | Safe, low-risk stretches targeted at specific joints and muscles. | Deep muscle filtering, difficulty tagging, low injury risk indicators. |

---

## 3. Business & Monetization Model

Cubifit rejects recurring monthly subscriptions and privacy-invasive ad tracking in favor of a clean, user-respecting commercial model:

```mermaid
stateDiagram-v2
    [*] --> TrialActive: Account Creation (Date.now())
    TrialActive --> TrialExpired: now > trialStartDate + 7 Days
    TrialActive --> PremiumActive: Activate License Key
    TrialExpired --> PremiumActive: Enter Valid License Key (FREE-ME / Lifetime)
    TrialExpired --> Lockout: Access Denied to Routine Creation & Execution
    PremiumActive --> LifetimeAccess: Permanent Offline Unlocked
```

> **v1.0 Release Note:** Per product decision, the 7-day trial lockout is **deferred to v1.1** (`ENABLE_TRIAL_LOCKOUT = false` in `src/App.tsx`). v1.0 ships fully unlocked. The `"FREE-ME"` testing key and `"Debug: Reset Premium"` control are strictly gated behind `import.meta.env.DEV`.

### 3.1 7-Day Unrestricted Free Trial (v1.1)
- New user accounts receive a 7-day unrestricted trial calculated from `created_at` timestamp.
- Full access to all exercise libraries, custom routine builder, guided wizard, drag-and-drop queuing, and local media uploads.

### 3.2 Premium Lockout & Lifetime License (v1.1)
- Once 7 days elapse from account creation without activation (when `ENABLE_TRIAL_LOCKOUT` is enabled), the app enters **Premium Lockout Screen**.
- Users can unlock lifetime access by providing a verified offline license key.
- A testing bypass key (`FREE-ME`) is supported strictly in `DEV` environments.
- All license validation is handled client-side without external DRM phone-home requests.

---

## 4. Core Functional Requirements & Feature Specifications

### 4.1 Intelligent Guided Workout Wizard
* **Objective:** Enable users to start an optimal routine in under 30 seconds with minimal cognitive overhead.
* **Step Flow:**
  1. **Discreetness & Noise:** `"Yes, keep it quiet"` or `"No preference"`.
  2. **Energy Level:** Select desired output (`Neutral`, `Energizing`, `Relaxing`, or `Any energy`).
  3. **Sweat Tolerance:** `"Yes, no sweat"` (`None`/`Low`) or `"No preference"`.
  4. **Available Tools:** Multi-select from office equipment (`Chair`, `Desk`, `Wall`, `Freehand`). Only selected tools are used.
  5. **Duration:** Select time commitment (`5`, `10`, or `15` minutes).
* **Strict Filtering & Fallback (`src/lib/wizard.ts`):**
  - Strictly enforces selected `tools`, `silent`, and `noSweat` across all 180 combinations of the 50-exercise library.
  - When `1–2` exercises match strictly or `0` match, `energy` is relaxed **first** while continuing to honor selected `tools`, `silent`, and `noSweat`.
  - Generated routines always open in `/queue` as an unsaved draft (`Wizard Workout (Xm)`) requiring **Save List** before starting.

### 4.2 Comprehensive Exercise Library & Smart Filtering
* **Seeded Library:** **50** pre-calibrated office micro-exercises covering:
  - 23 specific muscle groups (Abs, Neck, Lower Back, Wrists, Pectorals, Shoulders, Spine, etc.).
  - 9 core objectives (Mobility, Stretch, Posture, Stability, Activation, Strength, Cardio, Rehab, Burn).
* **Search & Filter Matrix:**
  - Real-time debounced search (300ms) matching localized names and detailed movement descriptions.
  - Multi-tag filtering by difficulty (`Easy`, `Medium`, `Hard`), intensity, noise level, sweat factor, tools, goal (`objectives`), injury risk, office-clothing safety, and indexed muscle groups.
  - `-` / `+` quantity controls on exercise cards supporting intentional duplicate intervals.

### 4.3 Vertical Queue Management & Mandatory Save-List Gate
* **Queue Staging:** Vertical drag-and-drop list powered by `@dnd-kit` with accessible **Move Up / Move Down** buttons and confirmation before `Clear All`.
* **Routine Metadata:** Real-time calculation of total routine duration (formatted compactly, e.g., `4m 30s`) and exercise count, plus persisted queue state across reloads.
* **Mandatory Save Before Starting (`src/lib/workoutLists.ts`):**
  - Clean, already-saved lists launch directly (including 1-tap **Start** from Home).
  - Unsaved queues (Wizard/Library) strictly require saving under a unique trimmed, case-insensitive name scoped to `user_id` before starting.
  - Modified saved lists prompt **Save Changes & Start** or **Save as New List & Start**.
  - Duplicate name collisions block saving and offer **Overwrite Existing** or a 1-tap numbered suggestion (e.g., `"My List 2"`).
  - Direct navigation to `/workout` with an empty or unsaved/dirty queue redirects to `/` or `/queue`.

### 4.4 High-Performance Execution Engine & Timer
* **Isolated 60fps Rendering:** `TimerRing` manages its own interval state with synchronous `timeLeftRef` resets to prevent stale-closure auto-skip cascades and avoid re-rendering parent video/image containers.
* **Immediate Auto-Pause on Backgrounding:** Active workouts pause immediately on mobile `appStateChange` (`!state.isActive`) to prevent timer drift and battery drain. Unused `@capacitor/local-notifications` has been removed.
* **Audio, Haptics & Transition Buffer:** Native physical vibration (`@capacitor/haptics`) on Android, Web Audio completion chimes on Web (configurable toggle in Settings), configurable **Get Ready** transition buffer (`0s`, `3s`, `5s`, `10s`), and Previous/Restart controls.
* **Screen Wake Lock:** Prevents screen dimming or OS sleep during active workouts (`@capacitor-community/keep-awake`).
* **Active Workout Isolation:** Global navigation header and bottom tab bars are hidden during `/workout` execution. Leaving early keeps the saved queue intact.

### 4.5 Historical Analytics, Onboarding & Logging
* **Strict Per-User Isolation:** Every saved list (`workout_lists`) and log (`workout_logs`) belongs strictly to the signed-in `user_id`. Nothing is shared across local accounts on the same device.
* **Auto-Logging:** Automatic recording of completed routines including `user_id`, `list_id`, `list_name`, `start_time`, `end_time`, active `total_duration` (excluding pause time), `pause_duration`, `completed_exercises`, and `total_exercises`.
* **History Screen:** Summary totals (workouts + active time), clean duration formatting (`<60s` displays as seconds), per-entry deletion with confirmation, and empty-state Wizard CTA.
* **Completions Counter:** `HomeScreen` aggregates completion counts strictly by `list_id` (resilient to list renames).
* **Starter Routines & History-Aware Quick Start Guide:** Every new user receives 2 curated starter routines (*5-Min Silent Desk Reset*, *Energy Boost Break*). The 3-step Quick Start Guide appears **above** lists when the user's workout history is empty, and moves **below** all lists for returning users.
* **Data Portability:** Per-user JSON export and ID-remapped import (Web Blob download; Android `Directory.Documents` via `@capacitor/filesystem`), keeping list names unique per user.

### 4.6 Local Identity & Account Security
* **Zero-Cloud Local Accounts:** User profiles reside entirely inside client storage. Devices with 0 accounts default directly to **Sign Up**.
* **Design B — Desk Momentum Auth UI:** Light/Dark kinetic hero banner with inline theme toggle, progress ring graphic, overlapping form sheet, inline validation, and submit loading states.
* **Password & Passkey Security:** Both passwords and 16-character cryptographic recovery passkeys (`crypto.getRandomValues()`) are hashed with Web Crypto `PBKDF2-SHA-256` (100,000 iterations, unique 16-byte random salt per credential), with legacy verification fallback.
* **Native Biometric Login:** Native FaceID/Fingerprint integration (`@capgo/capacitor-native-biometric`) verifies retrieved credentials against the stored password hash and invalidates enrollment automatically upon password reset.

### 4.7 Custom Media Management
* **Local Media Uploads:** Users can customize exercise demonstration images and videos (Max 5MB).
* **Storage Strategy:**
  - **Mobile:** Saves raw media files directly to device sandbox directory using `@capacitor/filesystem`, referencing native `file://` URLs.
  - **Web:** Stores raw binary Blobs directly inside IndexedDB.
* **Resource Cleanup:** Old media files are removed from storage upon overwrite or deletion to prevent storage leaks.

---

## 5. Non-Functional Requirements (NFRs)

### 5.1 Privacy & Zero-Cloud Contract
- **0 Network Egress:** Under no circumstances should workout logs, user identifiers, passwords, or telemetry be transmitted to external servers.
- **Offline Reliability:** All features must function seamlessly in Airplane Mode or offline without network connectivity.

### 5.2 Data Durability: Hybrid Persistence Architecture (Dexie v5 + SQLite v2)
- **Problem:** Mobile operating systems (especially iOS WebKit) evict IndexedDB storage aggressively when local device storage runs low.
- **Solution:** Hybrid architecture combining **Dexie.js v5 (IndexedDB)** for reactive UI bindings (`useLiveQuery`) with **Capacitor SQLite v2** as a redundant durable fallback on native Android.
- **Sync & Restore Contract:** Every mutation commits to Dexie first, then mirrors to SQLite atomically (`executeSet`) strictly **outside** Dexie transactions. On native boot, `restoreFromSQLite()` runs *before* evaluating `data_pack_version` or seeding defaults when IndexedDB is empty.
- **Android Hardening:** `android:allowBackup="false"`, portrait orientation lock, `windowSoftInputMode="adjustResize"`, R8 `minifyEnabled true`, and conditional env-based signing.

### 5.3 UI/UX Performance & Accessibility
- **Bundle Optimization:** Route-level code splitting with responsive safe-area padding (`min-h-dvh`, `max(1rem, env(safe-area-inset-*))`).
- **Dark Mode, Dynamic Theming & WCAG AA:** Light/Dark toggle with custom CSS variable color controls, `--primary-fg` foreground pairing (`7.32:1` dark mode contrast), inline `4.5:1` contrast warnings, and fixed high-contrast Reset.
- **Accessible Interactions:** `aria-label`, `role="switch"`, `role="dialog"` modals (`Escape` supported), `role="alert"` inline errors, in-app `Toast` notifications, and **Sign Out** tucked inside Settings with confirmation.
- **Android Hardware Back-Button:** Handled across Auth sub-modes, Wizard steps, Workout confirmation modal, and standard routes via `@capacitor/app`.

---

## 6. Success Metrics & Quality Gates

1. **Compilation:** `npm run lint` (`tsc --noEmit`) passes with zero warnings or errors.
2. **Automated Testing:** `npm test` passes (33/33 unit tests covering persistence anti-tamper, hashing, wizard 180-combo filter matrix, list helpers, store dirty-state logic, theme contrast, and trial policy).
3. **Build & Sync Integrity:** `npm run build` and `npx cap sync android` succeed cleanly; Dockerized Gradle compiles both Debug and R8-minified Release APKs.
4. **Container Isolation:** All build scripts and dependencies execute inside Docker (`deskfit-dev` / `cubifit-android`).
5. **Offline Parity:** 100% of functional requirements operational without internet connectivity.

---

## 7. Edge Cases, Failure Modes & Mitigations Matrix

| Category | Edge Case Scenario | Potential Failure / Risk | Mitigation Strategy |
|---|---|---|---|
| **Workout Lifecycle** | User receives incoming phone call or minimizes app mid-workout. | Timer continues running in memory; elapsed time balloons to hours; pause tracking becomes invalid. | Listen to `@capacitor/app` `appStateChange`. Auto-pause timer when app moves to background; log pause interval and resume upon foreground return. |
| **Workout Lifecycle** | Android hardware back button pressed during active workout. | Abrupt exit from `/workout` without saving progress; dangling wake lock or pending notifications. | Intercept back button specifically on `/workout` to present a "Leave workout?" confirmation modal dialog. |
| **Hardware & OS** | Device enters Low Power / Battery Saver mode. | OS overrides `KeepAwake` lock or disables haptics to preserve battery. | Gracefully catch and swallow promise rejections from `KeepAwake` / `Haptics`; fall back to audio beep. |
| **Data Portability** | User creates JSON backup on Device A and wants to migrate to Device B. | ID collisions or cross-user leakage during import. | Implemented user-scoped export/import in `src/lib/backup.ts` that validates schemas, stamps `user_id`, remaps `list_id` references, deduplicates colliding list names, and mirrors to SQLite outside Dexie transactions. |
| **Multi-User Isolation** | Two people share one browser or tablet. | Saved lists or history leak between accounts. | Every `workout_lists` and `workout_logs` row is strictly keyed by `user_id`; all queries, deletes, exports, and completion counts filter by the active user. |
| **Pre-Workout Save** | User generates a Wizard routine or edits a saved list and taps Start. | Unsaved workouts clutter History or cannot be replayed. | Queue enforces mandatory **Save List** (or **Save Changes / Save as New List**) with trimmed case-insensitive per-user uniqueness (offering Overwrite or unique suggestion) before entering `/workout`. |
| **Data Management** | User triggers "Flush Database" in Settings. | Database rows deleted, but user-uploaded media files in `@capacitor/filesystem` remain orphaned in storage. | Iterate custom media file URIs and invoke `deleteMediaFile()` on each file prior to clearing SQLite and IndexedDB tables. |
| **Authentication** | User resets password using 16-character Passkey while Biometrics was enabled. | Native Keychain retains old password; subsequent FaceID/TouchID logins fail or cause state desync. | Invalidate biometric enrollment via `disableBiometric()` on password reset **and** verify retrieved biometric password against the stored PBKDF2 hash on sign-in. |
| **Monetization** | User manipulates device clock back by several years. | Trial period check (`now > trialEnd`) evaluates to false, granting infinite trial bypass. | Store a monotonic `last_active_timestamp` in metadata (mirrored to SQLite). Enforced when `ENABLE_TRIAL_LOCKOUT` is enabled in v1.1. |
| **Identity** | Username casing differences ("Alex" vs "alex") or blank whitespace. | Duplicate accounts or empty usernames. | Enforce `username.trim().toLowerCase()` and reject empty/whitespace usernames during signup, sign-in, and recovery. |
| **Workout Generator** | Highly restrictive Wizard filters yield 0–2 matching exercises. | Unrelated tools (e.g., Chair) leak into a Wall/Freehand routine. | `src/lib/wizard.ts` strictly enforces `tools`, `silent`, and `noSweat`; relaxes `energy` first when padding or over-constrained. Verified across all 180 combinations. |
| **Workout Generator** | Only 1 exercise matches wizard filters for a 15-minute routine. | Queue populates with 15-20 identical exercises sequentially. | Repetition cap (max 2 consecutive uses when alternatives exist) plus matching-tool diversity padding. |
| **Theming & Display** | User selects low-contrast custom colors in Settings. | Text becomes unreadable, locking user out of UI. | Inline WCAG AA `4.5:1` contrast warning across background & surface, `--primary-fg` foreground token, and fixed high-contrast Reset button. |

