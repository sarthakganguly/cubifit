# ADR-004: Isolated 60fps Timer Component & Immediate Background Auto-Pause

## Status
Accepted (Updated 2026-12-21 — supersedes background local notification scheduling)

## Date
2026-11-08 (Updated 2026-12-21)

## Context
During active workouts, the application displays an animated countdown timer (SVG ring + digital numeric display) while playing video/image demonstrations.
Key requirements:
1. **Fluid 60fps Animation:** The countdown ring must render smoothly without causing the parent component (which contains high-res video/image elements) to re-render 10 to 60 times per second.
2. **Predictable Mobile Backgrounding:** On mobile operating systems, backgrounding the app or locking the screen throttles JS timers and creates inaccurate workout durations if left running.

## Decision
1. **Isolated Timer Sub-Component (`TimerRing`):** Manages its own interval and countdown state internally using synchronous `timeLeftRef` resets whenever `timerKey` or `initialDuration` changes, eliminating stale-closure auto-skip cascades while keeping `WorkoutScreen` isolated from tick re-renders.
2. **Immediate Auto-Pause on Background/Screen-Lock:** Active workouts pause immediately on `appStateChange` (`!state.isActive`), avoiding timer drift, runaway duration metrics, and battery drain. Unused `@capacitor/local-notifications` dependency and Android notification permissions (`POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`) have been removed.
3. **Foreground Screen WakeLock:** While active in the foreground on mobile, `@capacitor-community/keep-awake` prevents the device screen from sleeping mid-routine.
4. **Audio, Haptics & Transition Buffer:** Fires native haptics (`@capacitor/haptics`) on Android or optional Web Audio chimes (`src/lib/sound.ts`) on Web upon interval completion, supports a configurable `Get Ready` transition buffer (`0s`, `3s`, `5s`, `10s`), and records active duration (excluding pause time) alongside completed vs. skipped exercise counts.

## Alternatives Considered

### Global State Timer in Zustand
- **Pros:** Global visibility of remaining seconds across all screens.
- **Cons:** Triggers frequent re-renders in subscribing components across the app; unnecessary complexity when workouts only run in `/workout`.
- **Rejected:** Causes performance regressions.

### Background Local Notifications (`@capacitor/local-notifications`)
- **Pros:** Could alert users after locking the screen.
- **Cons:** Required extra Android permissions, failed silently with missing bundled audio assets, and contradicted immediate auto-pause on screen lock (PRD §7).
- **Rejected:** Superseded by immediate auto-pause + foreground `KeepAwake`.

### Pure JavaScript Web Workers
- **Pros:** Runs in background thread on desktop.
- **Cons:** Mobile operating systems throttle entire WebView processes once backgrounded.
- **Rejected:** Does not solve mobile background suspension.

## Consequences
- **Positive:** Smooth 60fps animation with minimal battery draw, zero stale-closure skip bugs, accurate active-time logging, and minimal Android permission surface.
- **Trade-off:** Locking the screen pauses the workout until the user returns to the foreground and resumes.
