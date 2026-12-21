# Cubifit TODO & Roadmap Tracker

Track completed v1.0 milestones (Web & Android) and deferred v1.1 items.

---

## ✅ v1.0 Completed Milestones (Web & Android)

### Data Durability, Schema & Isolation
- [x] **Dexie v5 + SQLite v2 Hybrid Persistence** with eviction recovery prior to `data_pack_version` evaluation.
- [x] **Strict Per-User Isolation:** `user_id` ownership on `workout_lists` and `workout_logs`, `list_id`-keyed completion counts, and per-user JSON backup export/import.
- [x] **Atomic SQLite Mirroring:** `executeSet` batch writes moved strictly outside Dexie transactions.
- [x] **Removed Destructive Startup Wipe:** Eliminated `?reset=true` and `cubifit_user_dbs_cleaned_v1` auto-flushes.
- [x] **Filesystem API & Media GC:** Native `@capacitor/filesystem` storage with cleanup on overwrite/flush and `file://` checkmark detection.

### Security & Local Auth
- [x] **PBKDF2-SHA-256 Hashing:** 100,000 iterations with unique 16-byte random salts for passwords and 16-character recovery passkeys (legacy fallback supported).
- [x] **Biometric Auth Hardening:** `@capgo/capacitor-native-biometric` credential hash check on login, auto-prompt once on mount, and Keystore/Keychain invalidation on password reset.
- [x] **Design B — Desk Momentum Auth UI:** Light/Dark kinetic hero banner, inline theme toggle, default Sign Up on empty devices, passkey copy + confirm checkbox, and submit loading states.

### Workout Builder, Save Gate & Execution
- [x] **Wizard Filter Fix & Exhaustive Test Suite:** Strict `tools`/`silent`/`noSweat` enforcement across all 180 combinations of `INITIAL_DATA`, `energy`-first 0-match fallback, timeout cleanup, and Android back-button stepping.
- [x] **Mandatory Pre-Workout "Save List" Gate:** Clean saved lists start directly; unsaved/modified queues require saving with a unique trimmed case-insensitive per-user name (with **Overwrite** & numbered suggestion on collision).
- [x] **50-Exercise Library Upgrades:** Added `Goal`, `Injury Risk`, and `Office Clothing Safe Only` filters plus `-`/`+` duplicate controls.
- [x] **TimerRing Stale-Closure Fix:** Synchronous `timeLeftRef` reset preventing auto-skip cascades, plus Web Audio chimes, configurable `Get Ready` buffer (`0s/3s/5s/10s`), Previous/Restart controls, active-only duration logging, and skipped vs. completed counts.
- [x] **Immediate Background Auto-Pause:** Pauses active timers on `appStateChange` without unused notification permissions (`@capacitor/local-notifications` removed).
- [x] **Onboarding & History-Aware Home Guide:** 2 curated starter routines seeded per new user; 3-step Quick Start Guide placed above lists when workout history is empty and below all lists for returning users.

### UI/UX, Accessibility & Android Pipeline
- [x] **Safe-Area & WCAG AA Contrast Fixes:** Resolved `.px-safe`/`.pb-safe` padding collapse, switched to `min-h-dvh`, added `--primary-fg` (`7.32:1` dark mode contrast), and fixed dark-mode border contrast.
- [x] **Navigation & A11y:** Moved **Sign Out** to Settings with confirmation, replaced blocking `alert()`/`window.confirm()` with in-app `Toast` and `role="dialog"` modals, added `aria-label` / `role="switch"` / `role="alert"`, and fixed `"CubeFit"` → `"Cubifit"`.
- [x] **Vertical Queue Reordering:** Replaced horizontal drag-and-drop with vertical `@dnd-kit` list + Move Up/Down buttons.
- [x] **Android Release Pipeline:** Locked portrait orientation, added `windowSoftInputMode="adjustResize"`, set `android:allowBackup="false"`, removed unused permissions & `sql-wasm.*` assets, enabled R8 (`minifyEnabled true`), and verified Dockerized Debug (`19 MB`) & Unsigned Release (`14 MB`) APKs.

---

## ⏳ Deferred to v1.1
- [ ] **iOS Native Packaging & App Store Release:** Sync and validate `ios/` project on macOS/Xcode.
- [ ] **Monetization & Trial Lockout:** Re-enable `ENABLE_TRIAL_LOCKOUT` in `src/App.tsx` with production offline license verification.
- [ ] **Signed Android Production Build:** Generate private `cubifit-release.jks` keystore and configure CI/release signing env vars.
- [ ] **Web Hosting Deployment:** Deploy `dist/` to Cloudflare Pages (`cubifit.pages.dev`) via Wrangler CLI or Git integration.
