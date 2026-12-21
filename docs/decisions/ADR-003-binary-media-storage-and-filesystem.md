# ADR-003: Binary Media Storage (Blobs on Web, Capacitor Filesystem on Mobile)

## Status
Accepted

## Date
2026-11-08

## Context
Cubifit allows users to upload custom exercise demonstration videos and images (up to 5MB per file). We need a storage approach that:
1. Prevents high memory consumption and browser/WebView crashes.
2. Does not rely on cloud object storage (S3, Cloudinary).
3. Ensures smooth playback during active workouts without UI stutter.

## Decision
1. **Never Store Base64 Strings:** We explicitly reject storing Base64 representations in database records. Base64 adds ~33% memory overhead, creates massive strings that congest JavaScript heap, and degrades garbage collection performance during video playback.
2. **Web Implementation:** Files are stored natively as raw binary `Blob` objects inside IndexedDB. Component rendering uses a custom `useMediaUrl` hook that creates memory-managed `URL.createObjectURL()` references and releases them via `URL.revokeObjectURL()` on component unmount.
3. **Mobile Native Implementation:** On iOS and Android, custom media is written directly to the application's native documents directory using `@capacitor/filesystem`. The database only stores the resulting local `file:///...` URI string. When rendering, `Capacitor.convertFileSrc()` resolves the path into a webview-friendly URI.
4. **Garbage Collection:** Replacing or deleting custom media (or invoking `flushDatabase()` in Settings) triggers automatic physical file deletion from device storage via `deleteMediaFile()`.
5. **Consistent Status UI:** `MediaManager` detects both Web `Blob` objects and native `file://` URI strings (excluding bundled `/images/` defaults) when displaying uploaded checkmarks.

## Alternatives Considered

### Base64 in Database
- **Pros:** Trivial to serialize into JSON or SQLite.
- **Cons:** Bloats database size by 33%, spikes mobile memory, freezes UI thread during encoding/decoding.
- **Rejected:** Known anti-pattern for video files.

### Cloud CDN Uploads
- **Pros:** Offloads storage from device.
- **Cons:** Violates offline-first and privacy requirements; requires network bandwidth.
- **Rejected:** Contradicts zero-cloud design.

## Consequences
- **Positive:** Low memory footprint, smooth video playback on low-end mobile devices, zero cloud storage costs.
- **Negative / Trade-off:** Requires conditional branch logic (`Capacitor.isNativePlatform()`) between Blob storage in browser and native Filesystem on mobile.
