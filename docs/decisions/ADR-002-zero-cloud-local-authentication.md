# ADR-002: Zero-Cloud Local Authentication and Cryptographic Passkey Recovery

## Status
Accepted

## Date
2026-11-08 (Updated 2026-12-21 for PBKDF2 & Strict Per-User Scoping)

## Context
Cubifit is built under a strict privacy-first contract ("no data ever leaves your device"). However, users still require:
1. Account boundaries (e.g., separating user routines and workout history on shared tablets or devices).
2. Password protection for user profiles.
3. A reliable mechanism to recover access if a password is forgotten, without relying on email servers, SMS gateways, or cloud identity providers (Firebase, Auth0, Supabase).
4. Frictionless authentication on mobile devices (Biometrics).

## Decision
1. **Local Salted PBKDF2 Hashing:** Passwords and 16-character recovery passkeys are never stored in plaintext. Both are hashed using Web Crypto `PBKDF2-SHA-256` (100,000 iterations, unique 16-byte random salt per credential) and stored strictly within the local `users` table (retaining backward-compatible verification for legacy SHA-256/plaintext formats).
2. **Cryptographic Secret Passkey Recovery:** During account creation, the client generates a 16-character high-entropy alphanumeric passkey using `crypto.getRandomValues()`. It is displayed once with a Copy button and confirmation checkbox before its PBKDF2 hash is stored.
3. **Strict Per-User Data Boundaries:** `useAuthStore.user` carries numeric `id`. All `workout_lists`, `workout_logs`, completion counts, and JSON backups are strictly scoped by `user_id`, with trimmed case-insensitive list name uniqueness per user.
4. **Hardware Biometrics:** On native mobile (Android; iOS in v1.1), `@capgo/capacitor-native-biometric` stores credentials in hardware Keystore / Keychain. Login verifies the retrieved password against the stored PBKDF2 hash, and password reset invalidates biometric enrollment automatically. Biometric simulation is disabled on Web.
5. **Default First-Time UX:** Devices with zero local accounts default directly to **Sign Up** using the Design B — Desk Momentum UI with an inline Light/Dark toggle.

## Alternatives Considered

### Cloud Authentication (Firebase / Supabase Auth)
- **Pros:** Out-of-the-box password resets via email, social logins.
- **Cons:** Violates the core product promise of zero cloud egress, introduces third-party tracking, requires server infrastructure and recurring operational costs.
- **Rejected:** Incompatible with Cubifit's privacy-first architecture.

### Unauthenticated Local Storage
- **Pros:** Simplest implementation.
- **Cons:** No multi-user separation, no trial expiration mechanism, no protection on shared office or family devices.
- **Rejected:** Insufficient for commercial software and monetization requirements.

## Consequences
- **Positive:** Complete privacy compliance (GDPR/CCPA exempt since zero personal data is gathered or transmitted).
- **Positive:** 100% operational offline without internet connection.
- **Negative / Trade-off:** If a user loses both their password and their printed/saved 16-character secret passkey, account recovery is mathematically impossible without resetting the local database.
