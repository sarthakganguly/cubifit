# Product Requirements Document (PRD): Cubifit

**Product Name:** Cubifit (DeskFit)  
**Document Version:** 1.0.0  
**Status:** Approved  
**Last Updated:** 2026-11-08  
**Target Platforms:** Modern Web Browsers, iOS (via Capacitor), Android (via Capacitor)  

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

### 3.1 7-Day Unrestricted Free Trial
- New user accounts receive a 7-day unrestricted trial calculated from `created_at` timestamp.
- Full access to all exercise libraries, custom routine builder, guided wizard, drag-and-drop queuing, and local media uploads.

### 3.2 Premium Lockout & Lifetime License
- Once 7 days elapse from account creation without activation, the app enters **Premium Lockout Screen**.
- Users can unlock lifetime access by providing a verified offline license key.
- A testing bypass key (`FREE-ME`) is supported in development/staging environments.
- All license validation is handled client-side without external DRM phone-home requests.

---

## 4. Core Functional Requirements & Feature Specifications

### 4.1 Intelligent Guided Workout Wizard
* **Objective:** Enable users to start an optimal routine in under 30 seconds with minimal cognitive overhead.
* **Step Flow:**
  1. **Discreetness & Noise:** Filter for silent movements suitable for corporate cubicles.
  2. **Energy Level:** Select desired output (`Neutral`, `Energizing`, `Relaxing`).
  3. **Sweat Tolerance:** Select sweat factor (`Yes` allows all; `No` filters for `None` or `Low`).
  4. **Available Tools:** Multi-select from office equipment (`Chair`, `Desk`, `Wall`, `Freehand`).
  5. **Duration:** Select time commitment (`5`, `10`, or `15` minutes).
* **Deterministic Assembly:** Algorithmic assembly that loops through matching exercises until target duration (in seconds) is satisfied, creating a named draft queue (`Wizard Workout (Xm)`).

### 4.2 Comprehensive Exercise Library & Smart Filtering
* **Seeded Library:** Minimum of 27 pre-calibrated office micro-exercises covering:
  - 23 specific muscle groups (Abs, Neck, Lower Back, Wrists, Pectorals, Shoulders, Spine, etc.).
  - 9 core objectives (Mobility, Stretch, Posture, Stability, Activation, Strength, Cardio, Rehab, Burn).
* **Search & Filter Matrix:**
  - Real-time debounced search (300ms) matching localized names and detailed movement descriptions.
  - Multi-tag pill filtering by difficulty (`Easy`, `Medium`, `Hard`), intensity, noise level, sweat factor, and tools.
  - Muscle group isolation filtering querying indexed relations in IndexedDB.

### 4.3 Dynamic Drag-and-Drop Queue Management
* **Queue Staging:** Staging area powered by `@dnd-kit` enabling horizontal touch-and-drag reordering of exercises.
* **Routine Metadata:** Real-time calculation of total routine duration (in seconds) and exercise count.
* **Routine Persistence:** Ability to save custom queues into named workout lists.

### 4.4 High-Performance Execution Engine & Timer
* **Isolated 60fps Rendering:** Timer component isolated to prevent re-rendering the parent video/image DOM containers.
* **Background Audio & Local Notifications:** On mobile, schedules native local notifications (`@capacitor/local-notifications`) when an interval expires to prevent iOS/Android background timer freezing.
* **Haptic Feedback:** Native physical vibration (`@capacitor/haptics`) signaling interval completion.
* **Screen Wake Lock:** Prevents screen dimming or OS sleep during active workouts (`@capacitor-community/keep-awake`).
* **Active Workout Isolation:** Global navigation header and bottom tab bars are hidden during `/workout` execution to eliminate distraction and accidental abandonment.

### 4.5 Historical Analytics & Logging
* **Auto-Logging:** Automatic recording of completed routines including:
  - Routine Name
  - Timestamp (`start_time`, `end_time`)
  - Total Duration (in milliseconds)
  - Accumulated Pause Duration
* **Completions Counter:** `HomeScreen` displays completion count per routine dynamically correlated with log records.
* **Data Export:** Built-in JSON export feature allowing full client-side backup of all historical logs, routines, and mappings.

### 4.6 Local Identity & Account Security
* **Zero-Cloud Local Accounts:** User profiles reside entirely inside client storage.
* **Password Security:** Cryptographic password hashing using `SHA-256` via Web Crypto API with strict validation rules.
* **Cryptographic Recovery Passkey:** 16-character alphanumeric passkey generated via `crypto.getRandomValues()` displayed once during onboarding to enable offline password reset.
* **Native Biometric Login:** Native FaceID/TouchID integration (`@capgo/capacitor-native-biometric`) storing credentials securely in the OS Keystore/Keychain. Disabled on non-native web to avoid simulated security bypasses.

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

### 5.2 Data Durability: Hybrid Persistence Architecture
- **Problem:** Mobile operating systems (especially iOS WebKit) evict IndexedDB storage aggressively when local device storage runs low.
- **Solution:** Hybrid architecture combining **Dexie.js (IndexedDB)** for reactive UI bindings (`useLiveQuery`) with **Capacitor SQLite** as a redundant durable fallback.
- **Sync & Restore Contract:** Every creation, update, and deletion in IndexedDB is mirrored to SQLite. If IndexedDB eviction is detected on launch (exercise count is 0), data is restored from native SQLite.

### 5.3 UI/UX Performance & Accessibility
- **Bundle Optimization:** Mobile first; clean component boundaries with responsive safe-area padding (`env(safe-area-inset-top)` / `bottom`).
- **Dark Mode & Dynamic Theming:** Full dark/light mode toggle with custom CSS variable color controls and zero Flash of Unstyled Content (FOUC).
- **Android Hardware Back-Button:** Supported natively via `@capacitor/app` listener.

---

## 6. Success Metrics & Quality Gates

1. **Compilation:** `npm run lint` (`tsc --noEmit`) passes with zero warnings or errors.
2. **Build Integrity:** `npm run build` generates production assets without bundler failure.
3. **Container Isolation:** All build scripts and dependencies must execute inside Docker to prevent host environment pollution.
4. **Offline Parity:** 100% of functional requirements operational without internet connectivity.

---

## 7. Edge Cases, Failure Modes & Mitigations Matrix

| Category | Edge Case Scenario | Potential Failure / Risk | Mitigation Strategy |
|---|---|---|---|
| **Workout Lifecycle** | User receives incoming phone call or minimizes app mid-workout. | Timer continues running in memory; elapsed time balloons to hours; pause tracking becomes invalid. | Listen to `@capacitor/app` `appStateChange`. Auto-pause timer when app moves to background; log pause interval and resume upon foreground return. |
| **Workout Lifecycle** | Android hardware back button pressed during active workout. | Abrupt exit from `/workout` without saving progress; dangling wake lock or pending notifications. | Intercept back button specifically on `/workout` to present a "Leave workout?" confirmation modal dialog. |
| **Hardware & OS** | Device enters Low Power / Battery Saver mode. | OS overrides `KeepAwake` lock or disables haptics to preserve battery. | Gracefully catch and swallow promise rejections from `KeepAwake` / `Haptics`; fall back to audio beep. |
| **Data Portability** | User creates JSON backup on Device A and wants to migrate to Device B. | Backup file exported, but app currently lacks a JSON import/restore UI. | Build an Import Backup handler in `SettingsScreen` that validates backup schema version and merges lists & logs into Dexie and SQLite. |
| **Data Management** | User triggers "Flush Database" in Settings. | Database rows deleted, but user-uploaded media files in `@capacitor/filesystem` remain orphaned in storage. | Iterate custom media file URIs and invoke `deleteMediaFile()` on each file prior to clearing SQLite and IndexedDB tables. |
| **Authentication** | User resets password using 16-character Passkey while Biometrics was enabled. | Native Keychain retains old password; subsequent FaceID/TouchID logins fail or cause state desync. | Invalidate biometric enrollment by calling `disableBiometric()` upon successful passkey password reset, prompting user to re-enable with new password. |
| **Monetization** | User manipulates device clock back by several years. | Trial period check (`now > trialEnd`) evaluates to false, granting infinite trial bypass. | Store a monotonic `last_active_timestamp` in local database. If `Date.now() < last_active_timestamp`, trigger clock tampering lockout. |
| **Identity** | Username casing differences ("Alex" vs "alex"). | IndexedDB string comparison creates duplicate accounts or biometric mismatch. | Enforce case normalization (`username.trim().toLowerCase()`) during registration and authentication. |
| **Workout Generator** | Highly restrictive Wizard filters yield 0 matching exercises. | User reaches final step and receives generic browser alert with no suggestion on how to proceed. | Dynamically compute matching exercise count on each wizard step; disable conflicting options or provide a fallback relaxing suggestions. |
| **Workout Generator** | Only 1 exercise matches wizard filters for a 15-minute routine. | Queue populates with 15-20 identical exercises sequentially. | Enforce a maximum repetition rule (e.g. max 2-3 repetitions of same exercise) and interleave neutral mobility resets. |
| **Theming & Display** | User selects identical foreground and background colors in custom theme. | Text becomes invisible, locking user out of readable UI. | Enforce minimum WCAG AA contrast ratio (4.5:1) before applying custom hex values, and ensure the "Reset" button always has contrast. |

