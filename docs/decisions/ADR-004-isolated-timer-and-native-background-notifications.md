# ADR-004: Isolated 60fps Timer Component & Native Background Notifications

## Status
Accepted

## Date
2026-11-08

## Context
During active workouts, the application displays an animated countdown timer (svg ring + digital numeric display) while playing video/image demonstrations.
Key requirements:
1. **Fluid 60fps Animation:** The countdown ring must render smoothly without causing the parent component (which contains high-res video elements) to re-render 10 to 60 times per second.
2. **Background Durability:** On iOS and Android, mobile operating systems throttle or freeze JavaScript execution (timers, intervals, requestAnimationFrame) within seconds of the app moving to the background or the screen locking.

## Decision
1. **Isolated Timer Sub-Component:** The `TimerRing` component manages its own interval and state internally. Interval ticks (100ms) only re-render the SVG ring and numeric text, keeping the parent `WorkoutScreen` and video player completely isolated from unnecessary DOM diffs.
2. **Native Local Notifications for Background Expiry:** When an exercise becomes active on mobile, Cubifit schedules a native local notification (`@capacitor/local-notifications`) timed precisely for the exercise end time. If the user locks the phone or switches apps, the native OS delivers the notification and sound on time, overcoming background JavaScript throttling.
3. **Screen WakeLock:** While in foreground on mobile, the app requests `@capacitor-community/keep-awake` to prevent the device from entering sleep mode mid-routine.

## Alternatives Considered

### Global State Timer in Zustand
- **Pros:** Global visibility of remaining seconds across all screens.
- **Cons:** Triggers frequent re-renders in subscribing components across the app; unnecessary complexity when workouts only run in `/workout`.
- **Rejected:** Overkill and causes performance regressions.

### Pure JavaScript Web Workers
- **Pros:** Runs in background thread on desktop.
- **Cons:** Mobile operating systems throttle entire WebView processes (including web workers) once backgrounded.
- **Rejected:** Does not solve iOS/Android background freeze.

## Consequences
- **Positive:** Smooth 60fps animation with minimal battery consumption. Reliable alerts even when the device screen locks.
- **Negative / Trade-off:** Requires requesting native local notification permissions on mobile devices.
