import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useWorkoutStore, useUIStore, useAuthStore, isQueueUnsavedOrDirty } from "../store";
import { Play, Pause, X, CheckCircle2, ChevronRight, ChevronLeft, RotateCcw } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useMediaUrl } from "../lib/utils";
import { db, mirrorToSQLite } from "../db";
import { playCompletionChime } from "../lib/sound";
import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { KeepAwake } from "@capacitor-community/keep-awake";
import { App as CapApp } from "@capacitor/app";

// --- Isolated Timer Component ---
// Uses refs so changing timerKey/initialDuration never reads stale timeLeft from a prior render.
const TimerRing = ({
  timerKey,
  isActive,
  initialDuration,
  soundEnabled,
  onComplete,
  label,
  accentClass = "text-primary",
}: {
  timerKey: string;
  isActive: boolean;
  initialDuration: number;
  soundEnabled: boolean;
  onComplete: () => void;
  label: string;
  accentClass?: string;
}) => {
  const [timeLeft, setTimeLeft] = useState(initialDuration);
  const timeLeftRef = useRef(initialDuration);
  const lastTimerKeyRef = useRef(timerKey);
  const expectedEndTimeRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  const soundEnabledRef = useRef(soundEnabled);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Reset synchronously when timerKey or initialDuration changes
  if (lastTimerKeyRef.current !== timerKey) {
    lastTimerKeyRef.current = timerKey;
    timeLeftRef.current = initialDuration;
    expectedEndTimeRef.current = null;
  }

  useEffect(() => {
    timeLeftRef.current = initialDuration;
    setTimeLeft(initialDuration);
  }, [initialDuration, timerKey]);

  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (isActive) {
      const startSeconds = Math.max(0, timeLeftRef.current ?? initialDuration);
      if (startSeconds <= 0) {
        expectedEndTimeRef.current = null;
        return;
      }

      expectedEndTimeRef.current = Date.now() + startSeconds * 1000;

      intervalRef.current = setInterval(() => {
        if (!expectedEndTimeRef.current) return;
        const remaining = Math.max(0, Math.ceil((expectedEndTimeRef.current - Date.now()) / 1000));
        timeLeftRef.current = remaining;

        if (remaining <= 0) {
          if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          expectedEndTimeRef.current = null;
          setTimeLeft(0);
          if (Capacitor.isNativePlatform()) {
            Haptics.impact({ style: ImpactStyle.Heavy }).catch((err) =>
              console.warn("Haptics unavailable in power save", err),
            );
          } else if (soundEnabledRef.current) {
            playCompletionChime("step");
          }
          onCompleteRef.current?.();
        } else {
          setTimeLeft(remaining);
        }
      }, 100);

      return () => {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      };
    } else {
      expectedEndTimeRef.current = null;
    }
  }, [isActive, timerKey, initialDuration]);

  const displayTime = lastTimerKeyRef.current === timerKey ? timeLeft : initialDuration;
  const progress = initialDuration > 0 ? ((initialDuration - displayTime) / initialDuration) * 100 : 100;

  return (
    <div className="relative w-48 h-48 mx-auto mb-6">
      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" className="text-border" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke="currentColor"
          className={`${accentClass} transition-all duration-[100ms] ease-linear`}
          strokeWidth="8"
          strokeDasharray={`${2 * Math.PI * 45}`}
          strokeDashoffset={`${2 * Math.PI * 45 * (1 - progress / 100)}`}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-5xl font-bold tabular-nums tracking-tighter">{displayTime}</span>
        <span className="text-xs text-text-secondary uppercase tracking-widest mt-1 font-semibold">
          {label}
        </span>
      </div>
    </div>
  );
};

export default function WorkoutScreen() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const { soundEnabled, transitionBufferSec } = useUIStore();
  const { queue, draftName, activeListId, savedListName, savedExerciseIds } = useWorkoutStore();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [timerResetNonce, setTimerResetNonce] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [completedStats, setCompletedStats] = useState<{
    activeDurationMs: number;
    pauseDurationMs: number;
    completedExercises: number;
  } | null>(null);

  const currentQueueItem = queue[currentIndex];
  const currentExercise = currentQueueItem?.exercise;
  const imageUrl = useMediaUrl(currentExercise?.image_url);
  const videoUrl = useMediaUrl(currentExercise?.video_link);

  const [startTime, setStartTime] = useState<number | null>(null);
  const [totalPauseTime, setTotalPauseTime] = useState(0);
  const pauseStartTimeRef = useRef<number | null>(null);
  const finishedOnceRef = useRef(false);

  // Strictly block direct navigation to /workout when queue is empty or unsaved/dirty
  useEffect(() => {
    if (isFinished) return;
    if (queue.length === 0) {
      navigate("/", { replace: true });
      return;
    }
    const unsavedOrDirty = isQueueUnsavedOrDirty({
      queue,
      draftName,
      activeListId,
      savedListName,
      savedExerciseIds,
    });
    if (unsavedOrDirty) {
      navigate("/queue", { replace: true });
    }
  }, [queue, draftName, activeListId, savedListName, savedExerciseIds, isFinished, navigate]);

  useEffect(() => {
    setImgFailed(false);
  }, [currentQueueItem?.id]);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      KeepAwake.keepAwake().catch((err) => console.warn("KeepAwake warning", err));
    }
    return () => {
      if (Capacitor.isNativePlatform()) {
        KeepAwake.allowSleep().catch((err) => console.warn("AllowSleep warning", err));
      }
    };
  }, []);

  // Immediate auto-pause when mobile app moves to background
  useEffect(() => {
    let stateListener: any;
    if (Capacitor.isNativePlatform()) {
      stateListener = CapApp.addListener("appStateChange", (state) => {
        if (!state.isActive && isActive) {
          if (!pauseStartTimeRef.current) {
            pauseStartTimeRef.current = Date.now();
          }
          setIsActive(false);
        }
      });
    }
    return () => {
      if (stateListener && typeof stateListener.then === "function") {
        stateListener.then((l: any) => l.remove());
      }
    };
  }, [isActive]);

  // Android hardware back button handling
  useEffect(() => {
    const handleBackButton = () => {
      if (showExitConfirm) {
        setShowExitConfirm(false);
        return;
      }
      if (!isFinished) {
        setIsActive(false);
        if (!pauseStartTimeRef.current) pauseStartTimeRef.current = Date.now();
        setShowExitConfirm(true);
      } else {
        navigate("/");
      }
    };

    window.addEventListener("cubifit:backbutton", handleBackButton);
    return () => {
      window.removeEventListener("cubifit:backbutton", handleBackButton);
    };
  }, [isFinished, showExitConfirm, navigate]);

  const exitWorkout = () => {
    if (Capacitor.isNativePlatform()) {
      KeepAwake.allowSleep().catch(console.warn);
    }
    // Keep queue intact per product decision so user can resume/retry later
    navigate("/queue");
  };

  const toggleTimer = () => {
    if (isActive) {
      pauseStartTimeRef.current = Date.now();
      setIsActive(false);
    } else {
      if (!startTime) {
        setStartTime(Date.now());
      }
      if (pauseStartTimeRef.current) {
        setTotalPauseTime((prev) => prev + (Date.now() - pauseStartTimeRef.current!));
        pauseStartTimeRef.current = null;
      }
      setIsActive(true);
    }
  };

  const finishWorkout = useCallback(
    async (finalCompletedCount: number) => {
      if (finishedOnceRef.current) return;
      finishedOnceRef.current = true;
      setIsActive(false);
      setIsTransitioning(false);
      setIsFinished(true);

      if (soundEnabled && !Capacitor.isNativePlatform()) {
        playCompletionChime("finish");
      }

      try {
        const now = Date.now();
        const effectiveStartTime = startTime || now;
        const pendingPause = pauseStartTimeRef.current ? now - pauseStartTimeRef.current : 0;
        const finalPauseDuration = totalPauseTime + pendingPause;
        const elapsedMs = Math.max(0, now - effectiveStartTime);
        const activeDurationMs = Math.max(0, elapsedMs - finalPauseDuration);

        setCompletedStats({
          activeDurationMs,
          pauseDurationMs: finalPauseDuration,
          completedExercises: finalCompletedCount,
        });

        if (user?.id) {
          const logEntry = {
            user_id: user.id,
            list_id: activeListId ?? undefined,
            list_name: (savedListName || draftName).trim(),
            start_time: effectiveStartTime,
            end_time: now,
            total_duration: activeDurationMs,
            pause_duration: finalPauseDuration,
            completed_exercises: finalCompletedCount,
            total_exercises: queue.length,
          };

          const logId = await db.workout_logs.add(logEntry);
          if (Capacitor.getPlatform() !== "web") {
            await mirrorToSQLite("workout_logs", { log_id: logId, ...logEntry });
          }
        }
      } catch (e) {
        console.error("Failed to record workout log", e);
      }
    },
    [startTime, totalPauseTime, user?.id, activeListId, savedListName, draftName, queue.length, soundEnabled],
  );

  const advanceExercise = useCallback(
    (wasCompletedNaturally: boolean) => {
      if (!startTime) {
        setStartTime(Date.now());
      }
      const nextCompleted = wasCompletedNaturally ? completedCount + 1 : completedCount;
      if (wasCompletedNaturally) {
        setCompletedCount(nextCompleted);
      }

      if (currentIndex < queue.length - 1) {
        setCurrentIndex((prev) => prev + 1);
        setTimerResetNonce((n) => n + 1);
        if (wasCompletedNaturally && transitionBufferSec > 0) {
          setIsTransitioning(true);
          setIsActive(true);
        } else {
          setIsTransitioning(false);
          setIsActive(wasCompletedNaturally);
        }
      } else {
        finishWorkout(nextCompleted);
      }
    },
    [currentIndex, queue.length, completedCount, finishWorkout, startTime, transitionBufferSec],
  );

  const handleTransitionComplete = useCallback(() => {
    setIsTransitioning(false);
    setTimerResetNonce((n) => n + 1);
    setIsActive(true);
  }, []);

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setIsTransitioning(false);
      setIsActive(false);
      setTimerResetNonce((n) => n + 1);
    }
  };

  const handleRestartCurrent = () => {
    setIsTransitioning(false);
    setIsActive(false);
    setTimerResetNonce((n) => n + 1);
  };

  if (!currentExercise && !isFinished) {
    return null;
  }

  if (isFinished) {
    const activeMs = completedStats?.activeDurationMs ?? 0;
    const pauseMs = completedStats?.pauseDurationMs ?? totalPauseTime;
    const doneCount = completedStats?.completedExercises ?? completedCount;
    const skippedCount = Math.max(0, queue.length - doneCount);

    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex flex-col items-center justify-center min-h-dvh text-center space-y-6 p-6 pt-safe pb-safe px-safe max-w-md mx-auto w-full"
      >
        <div className="w-24 h-24 bg-success/20 text-success rounded-full flex items-center justify-center">
          <CheckCircle2 size={48} />
        </div>
        <div>
          <h2 className="text-3xl font-bold mb-2">{t("app.workout_complete")}</h2>
          <p className="text-text-secondary text-sm">
            Completed {doneCount} of {queue.length} exercises
            {skippedCount > 0 ? ` (${skippedCount} skipped)` : ""}.
          </p>
        </div>
        <div className="w-full bg-surface rounded-2xl p-6 shadow-sm border border-border space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-text-secondary text-sm">Active Time</span>
            <span className="font-bold text-lg tabular-nums">
              {Math.floor(activeMs / 60000)}m {Math.floor((activeMs % 60000) / 1000)}s
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-text-secondary text-sm">Pause Time</span>
            <span className="font-bold text-lg tabular-nums">{Math.floor(pauseMs / 1000)}s</span>
          </div>
        </div>
        <div className="flex flex-col gap-3 w-full">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="w-full bg-primary text-[var(--primary-fg)] py-4 rounded-xl font-bold text-lg hover:opacity-95 transition-opacity shadow-lg"
          >
            {t("app.back_to_home")}
          </button>
          <button
            type="button"
            onClick={() => navigate("/history")}
            className="w-full bg-surface text-text-primary py-3 rounded-xl font-semibold border border-border hover:bg-border/30 transition-colors"
          >
            View Workout History
          </button>
        </div>
      </motion.div>
    );
  }

  const exerciseName = t(`exercises.${currentExercise.name_key}`);

  return (
    <div className="flex flex-col min-h-dvh p-4 pt-safe pb-safe px-safe max-w-md mx-auto w-full relative">
      <div className="flex justify-between items-center mb-4">
        <button
          type="button"
          aria-label="Leave workout"
          onClick={() => {
            setIsActive(false);
            if (!pauseStartTimeRef.current) pauseStartTimeRef.current = Date.now();
            setShowExitConfirm(true);
          }}
          className="p-2 text-text-secondary hover:bg-surface rounded-full transition-colors"
        >
          <X size={24} />
        </button>
        <div className="text-center">
          <div className="text-xs font-bold text-primary truncate max-w-[200px]">
            {savedListName || draftName}
          </div>
          <div className="text-xs font-medium text-text-secondary">
            Exercise {currentIndex + 1} of {queue.length}
          </div>
        </div>
        <button
          type="button"
          aria-label="Restart current exercise timer"
          onClick={handleRestartCurrent}
          className="p-2 text-text-secondary hover:bg-surface rounded-full transition-colors"
        >
          <RotateCcw size={20} />
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentQueueItem?.id || `item-${currentIndex}`}
            initial={{ x: 80, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="w-full bg-surface rounded-3xl shadow-xl border border-border overflow-hidden"
          >
            <div className="w-full aspect-video bg-border flex items-center justify-center relative overflow-hidden">
              {videoUrl ? (
                <video
                  src={videoUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : imageUrl && !imgFailed ? (
                <img
                  src={imageUrl}
                  alt={exerciseName}
                  onError={() => setImgFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <span className="text-sm font-semibold text-text-secondary px-4 text-center">
                  {exerciseName}
                </span>
              )}
              {isTransitioning && (
                <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex items-center justify-center">
                  <span className="px-4 py-1.5 rounded-full bg-primary text-[var(--primary-fg)] font-bold text-sm tracking-wide uppercase">
                    Get Ready
                  </span>
                </div>
              )}
            </div>

            <div className="p-6 text-center">
              <h2 className="text-2xl font-bold mb-2">
                {isTransitioning ? `Next: ${exerciseName}` : exerciseName}
              </h2>
              <p className="text-text-secondary text-sm mb-5 line-clamp-2">
                {t(`exercises.${currentExercise.description_key}`)}
              </p>

              <TimerRing
                timerKey={`${currentQueueItem?.id || currentIndex}-${isTransitioning ? "prep" : "work"}-${timerResetNonce}`}
                isActive={isActive}
                initialDuration={isTransitioning ? transitionBufferSec : currentExercise.duration_sec}
                soundEnabled={soundEnabled}
                onComplete={isTransitioning ? handleTransitionComplete : () => advanceExercise(true)}
                label={isTransitioning ? "Get Ready" : t("app.sec")}
                accentClass={isTransitioning ? "text-accent" : "text-primary"}
              />

              <div className="flex items-center justify-center gap-5">
                <button
                  type="button"
                  aria-label="Previous exercise"
                  onClick={handlePrevious}
                  disabled={currentIndex === 0}
                  className="w-12 h-12 bg-background border border-border text-text-secondary rounded-full flex items-center justify-center hover:bg-border/40 disabled:opacity-30 transition-transform active:scale-95"
                >
                  <ChevronLeft size={24} />
                </button>
                <button
                  type="button"
                  aria-label={isActive ? "Pause timer" : "Start timer"}
                  onClick={toggleTimer}
                  className="w-20 h-20 bg-primary text-[var(--primary-fg)] rounded-full flex items-center justify-center hover:opacity-95 transition-transform active:scale-95 shadow-lg"
                >
                  {isActive ? (
                    <Pause size={32} fill="currentColor" />
                  ) : (
                    <Play size={32} fill="currentColor" className="ml-1" />
                  )}
                </button>
                <button
                  type="button"
                  aria-label={isTransitioning ? "Skip prep countdown" : "Skip to next exercise"}
                  onClick={() => {
                    if (isTransitioning) {
                      handleTransitionComplete();
                    } else {
                      advanceExercise(false);
                    }
                  }}
                  className="w-12 h-12 bg-background border border-border text-text-secondary rounded-full flex items-center justify-center hover:bg-border/40 transition-transform active:scale-95"
                >
                  <ChevronRight size={24} />
                </button>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {showExitConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="leave-workout-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border text-center"
            >
              <h3 id="leave-workout-title" className="text-xl font-bold mb-2">
                Leave Workout?
              </h3>
              <p className="text-text-secondary text-sm mb-6">
                This session won't be logged to History. Your saved list stays ready to restart anytime.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowExitConfirm(false);
                    if (pauseStartTimeRef.current) {
                      setTotalPauseTime((prev) => prev + (Date.now() - pauseStartTimeRef.current!));
                      pauseStartTimeRef.current = null;
                    }
                    setIsActive(true);
                  }}
                  className="flex-1 py-3 px-4 bg-background text-text-primary rounded-xl font-bold hover:bg-border/40 transition-colors border border-border text-sm"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={exitWorkout}
                  className="flex-1 py-3 px-4 bg-error text-white rounded-xl font-bold hover:opacity-95 transition-colors shadow-lg text-sm"
                >
                  Leave
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
