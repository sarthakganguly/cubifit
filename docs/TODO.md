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

## 🎨 Phase 4: Native UI/UX Polish
- [ ] **Live Updates Pipeline**
  - [ ] Configure deployment pipelines for pushing over-the-air (OTA) UI updates.
