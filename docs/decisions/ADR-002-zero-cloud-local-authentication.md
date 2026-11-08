# ADR-002: Zero-Cloud Local Authentication and Cryptographic Passkey Recovery

## Status
Accepted

## Date
2026-11-08

## Context
Cubifit is built under a strict privacy-first contract ("no data ever leaves your device"). However, users still require:
1. Account boundaries (e.g., separating user routines and workout history on shared tablets or devices).
2. Password protection for user profiles.
3. A reliable mechanism to recover access if a password is forgotten, without relying on email servers, SMS gateways, or cloud identity providers (Firebase, Auth0, Supabase).
4. Frictionless authentication on mobile devices (Biometrics).

## Decision
1. **Local Hashing:** Passwords are never stored in plaintext. They are hashed using the Web Crypto API (`SHA-256`) and stored strictly within the client's local database (`users` table).
2. **Cryptographic Secret Passkey Recovery:** During account creation, the client generates a 16-character high-entropy alphanumeric passkey using `crypto.getRandomValues()`. This passkey acts as the offline recovery token. If the user forgets their password, providing their username and secret passkey allows them to set a new password locally.
3. **Hardware Biometrics:** On native mobile (iOS and Android), `@capgo/capacitor-native-biometric` is integrated to securely store credentials in the hardware Keystore / Keychain. To prevent unauthorized access, biometric login simulation is disabled on standard web browsers.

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
