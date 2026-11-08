# Cubifit TODO & Roadmap Tracker

Track the status of pending native enhancements, architectural improvements, and security features.

---

## 💾 Phase 2: Native Persistence & Performance
- [x] **Filesystem API Integration**
  - [x] Write helper utility in `src/lib/filesystem.ts` using `@capacitor/filesystem`.
  - [x] Save uploaded exercise images/videos to native device documents directory.
  - [x] Store file URL strings (`file:///...`) in IndexedDB `exercises` table instead of Blobs.
- [x] **SQLite Media Synchronization Fix**
  - [x] Update `mirrorToSQLite` in `src/db.ts` to sync the string file URLs.
  - [x] Ensure SQLite backup retains actual file references across data purges.
- [x] **Media Resource Cleanup (Garbage Collection)**
  - [x] Add deletion logic to delete old media files from device storage when custom media is replaced or deleted.

## ⚡ Phase 3: Hardware & OS Integration
- [x] **Biometric Authentication**
  - [x] Integrate `@capacitor/fingerprint-auth` or equivalent plugin. (Implemented via `@capgo/capacitor-native-biometric`)
  - [x] Add options for FaceID/TouchID local logins on mobile platforms.

## 🔒 Authentication & Security Polish
- [x] **Forgot/Reset Password Flow**
  - [x] Add "Forgot Password" option to `AuthScreen.tsx`.
  - [x] Verify user identity using their generated 16-character Secret Passkey.
  - [x] Allow users to set a new password upon successful passkey verification.

## 🛡️ Edge Cases & Reliability Hardening
- [x] **Biometric Stale Credentials Fix**: Automatically invalidate Keychain credentials upon passkey password reset.
- [x] **Username Normalization**: Consistent lowercase trimming across all auth and biometric queries.
- [x] **Monotonic Clock Anti-Tampering**: Track `last_active_timestamp` to prevent time-travel trial bypasses.
- [x] **JSON Backup Import & Restore**: Support full client-side restore in `SettingsScreen.tsx`.
- [x] **Physical Media Cleanup on Database Flush**: Delete native `@capacitor/filesystem` files on flush.
- [x] **Mobile App State Lifecycle**: Auto-pause active timers when mobile app is minimized or backgrounded.
- [x] **Android Back-Button Confirmation**: Prevent accidental workout abandonment on `/workout`.
- [x] **Resilient OS Services**: Gracefully swallow KeepAwake & Haptics failures during Low Power mode.
- [x] **Wizard Real-Time Match Counter**: Dynamic match count calculation and safe fallback to prevent zero-result dead ends.
- [x] **Queue Diversity Cap**: Prevent repetitive loops of the same exercise by interleaving neutral postural stretches.

