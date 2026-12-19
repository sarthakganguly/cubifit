import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useWorkoutStore } from "../store";
import { Play, Pause, X, CheckCircle2, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useMediaUrl } from "../lib/utils";
import { db, mirrorToSQLite } from "../db";
import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { KeepAwake } from "@capacitor-community/keep-awake";
import { App as CapApp } from "@capacitor/app";

// --- Isolated Timer Component ---
// Manages its own interval so the parent screen doesn't re-render 10x a second
const TimerRing = ({ 
  timerKey, 
  isActive, 
  initialDuration, 
  onComplete, 
  t 
}: { 
  timerKey: string;
  isActive: boolean; 
  initialDuration: number; 
  onComplete: () => void; 
  t: (key: string) => string; 
}) => {
  const [timeLeft, setTimeLeft] = useState(initialDuration);
  const expectedEndTimeRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Reset timer on initialDuration change or when exercise key advances
  useEffect(() => {
    setTimeLeft(initialDuration);
  }, [initialDuration, timerKey]);

  const scheduleNotification = async (seconds: number) => {
    if (Capacitor.isNativePlatform()) {
      try {
        const perm = await LocalNotifications.requestPermissions();
        if (perm.display === "granted") {
          await LocalNotifications.schedule({
            notifications: [
              {
                title: "Exercise Complete!",
                body: "Time for the next move.",
                id: 1,
                schedule: { at: new Date(Date.now() + seconds * 1000) },
                sound: "beep.wav",
              },
            ],
          });
        }
      } catch (e) {
        console.error("Notification schedule failed", e);
      }
    }
  };

  const cancelNotifications = async () => {
    if (Capacitor.isNativePlatform()) {
      try {
        await LocalNotifications.cancel({ notifications: [{ id: 1 }] });
      } catch (e) {
        console.error("Notification cancel failed", e);
      }
    }
  };

  useEffect(() => {
    if (isActive) {
      expectedEndTimeRef.current = Date.now() + timeLeft * 1000;
      scheduleNotification(timeLeft);

      const interval = setInterval(() => {
        if (!expectedEndTimeRef.current) return;
        const remaining = Math.max(0, Math.ceil((expectedEndTimeRef.current - Date.now()) / 1000));

        if (remaining <= 0) {
          setTimeLeft(0);
          if (Capacitor.isNativePlatform()) {
            Haptics.impact({ style: ImpactStyle.Heavy }).catch((err) => console.warn("Haptics unavailable in power save", err));
          }
          onCompleteRef.current?.();
        } else {
          setTimeLeft(remaining);
        }
      }, 100);

      return () => {
        clearInterval(interval);
        cancelNotifications();
      };
    } else {
      expectedEndTimeRef.current = null;
      cancelNotifications();
    }
  }, [isActive, timerKey]);

  const progress = initialDuration > 0 ? ((initialDuration - timeLeft) / initialDuration) * 100 : 100;

  return (
    <div className="relative w-48 h-48 mx-auto mb-8">
      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" className="text-border" strokeWidth="8" />
        <circle
          cx="50" cy="50" r="45" fill="none" stroke="currentColor"
          className="text-primary transition-all duration-[100ms] ease-linear"
          strokeWidth="8"
          strokeDasharray={`${2 * Math.PI * 45}`}
          strokeDashoffset={`${2 * Math.PI * 45 * (1 - progress / 100)}`}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-5xl font-bold tabular-nums tracking-tighter">{timeLeft}</span>
        <span className="text-sm text-text-secondary uppercase tracking-widest mt-1">{t("app.sec")}</span>
      </div>
    </div>
  );
};

export default function WorkoutScreen() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { queue, clearQueue, draftName } = useWorkoutStore();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const currentQueueItem = queue[currentIndex];
  const currentExercise = currentQueueItem?.exercise;
  const imageUrl = useMediaUrl(currentExercise?.image_url);
  const videoUrl = useMediaUrl(currentExercise?.video_link);
  
  const [startTime, setStartTime] = useState<number | null>(null);
  const [totalPauseTime, setTotalPauseTime] = useState(0);
  const pauseStartTimeRef = useRef<number | null>(null);

  useEffect(() => {
    // Keep the screen on during the workout (resilient catch for battery saver mode)
    if (Capacitor.isNativePlatform()) {
      KeepAwake.keepAwake().catch((err) => console.warn("KeepAwake warning", err));
    }
    return () => {
      if (Capacitor.isNativePlatform()) {
        KeepAwake.allowSleep().catch((err) => console.warn("AllowSleep warning", err));
      }
    };
  }, []);

  // Mitigation 1: Auto-pause timer when mobile app moves to background
  useEffect(() => {
    let stateListener: any;
    if (Capacitor.isNativePlatform()) {
      stateListener = CapApp.addListener("appStateChange", (state) => {
        if (!state.isActive && isActive) {
          pauseStartTimeRef.current = Date.now();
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

  // Mitigation 2: Intercept Android hardware back button & window back event
  useEffect(() => {
    const handleBackButton = () => {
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
  }, [isFinished, navigate]);

  const exitWorkout = () => {
    if (Capacitor.isNativePlatform()) {
      LocalNotifications.cancel({ notifications: [{ id: 1 }] }).catch(console.warn);
      KeepAwake.allowSleep().catch(console.warn);
    }
    navigate("/");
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

  const finishWorkout = useCallback(async () => {
    setIsActive(false);
    setIsFinished(true);

    // RIGOROUS CLEANUP: Cancel any pending notifications immediately
    if (Capacitor.isNativePlatform()) {
      try {
        await LocalNotifications.cancel({ notifications: [{ id: 1 }] });
      } catch (e) {
        console.error("Cleanup cancel failed", e);
      }
    }

    try {
      const effectiveStartTime = startTime || Date.now();
      const logEntry = {
        list_name: draftName.trim() || "Custom Workout",
        start_time: effectiveStartTime,
        end_time: Date.now(),
        total_duration: Date.now() - effectiveStartTime,
        pause_duration: totalPauseTime,
      };

      const logId = await db.workout_logs.add(logEntry);
      
      // Mirror to SQLite
      await mirrorToSQLite("workout_logs", { log_id: logId, ...logEntry });

    } catch (e) {
      console.error(e);
    }
  }, [startTime, draftName, totalPauseTime]);

  const handleNext = useCallback(() => {
    if (currentIndex < queue.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setIsActive(true); 
    } else {
      finishWorkout();
    }
  }, [currentIndex, queue.length, finishWorkout]);

  if (!currentExercise && !isFinished) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center space-y-4 p-6">
        <p className="text-text-secondary">{t("app.empty_queue")}</p>
        <button
          onClick={() => navigate("/")}
          className="bg-primary text-white px-6 py-2.5 rounded-xl font-bold hover:bg-primary/90 transition-colors shadow-sm"
        >
          {t("app.back_to_home")}
        </button>
      </div>
    );
  }

  if (isFinished) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center justify-center h-full text-center space-y-6 p-6">
        <div className="w-24 h-24 bg-success/20 text-success rounded-full flex items-center justify-center"><CheckCircle2 size={48} /></div>
        <div>
          <h2 className="text-3xl font-bold mb-2">{t("app.workout_complete")}</h2>
          <p className="text-text-secondary">You completed {queue.length} exercises!</p>
        </div>
        <div className="w-full bg-surface rounded-2xl p-6 shadow-sm border border-border space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-text-secondary">Total Time</span>
            <span className="font-bold text-lg">
              {Math.floor((Date.now() - (startTime || Date.now())) / 60000)}m {Math.floor(((Date.now() - (startTime || Date.now())) % 60000) / 1000)}s
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-text-secondary">Pause Time</span>
            <span className="font-bold text-lg">{Math.floor(totalPauseTime / 1000)}s</span>
          </div>
        </div>
        <div className="flex flex-col gap-3 w-full">
          <button onClick={() => { clearQueue(); navigate("/"); }} className="w-full bg-primary text-white py-4 rounded-xl font-bold text-lg hover:bg-primary/90 transition-colors shadow-lg">{t("app.back_to_home")}</button>
          <button onClick={() => { clearQueue(); navigate("/history"); }} className="w-full bg-surface text-text-primary py-3 rounded-xl font-semibold border border-border hover:bg-border transition-colors">View Workout History</button>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="flex flex-col h-full relative">
      <div className="flex justify-between items-center mb-6">
        <button
          onClick={() => {
            setIsActive(false);
            if (!pauseStartTimeRef.current) pauseStartTimeRef.current = Date.now();
            setShowExitConfirm(true);
          }}
          className="p-2 text-text-secondary hover:bg-surface rounded-full transition-colors"
        >
          <X size={24} />
        </button>
        <div className="text-sm font-medium text-text-secondary">Exercise {currentIndex + 1} of {queue.length}</div>
        <div className="w-10"></div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentQueueItem?.id || `item-${currentIndex}`}
            initial={{ x: 100, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -100, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="w-full max-w-sm bg-surface rounded-3xl shadow-xl border border-border overflow-hidden"
          >
            <div className="w-full aspect-video bg-border flex items-center justify-center relative overflow-hidden">
              {videoUrl ? (
                <video src={videoUrl} autoPlay loop muted playsInline className="absolute inset-0 w-full h-full object-cover" />
              ) : (
                <img src={imageUrl} alt={t(`exercises.${currentExercise.name_key}`)} className="absolute inset-0 w-full h-full object-cover" />
              )}
            </div>

            <div className="p-6 text-center">
              <h2 className="text-2xl font-bold mb-3">{t(`exercises.${currentExercise.name_key}`)}</h2>
              <p className="text-text-secondary text-sm mb-6 line-clamp-2">{t(`exercises.${currentExercise.description_key}`)}</p>

              {/* ISOLATED TIMER: Parent screen no longer re-renders 10x per second */}
              <TimerRing 
                timerKey={currentQueueItem?.id || `timer-${currentIndex}`}
                isActive={isActive} 
                initialDuration={currentExercise.duration_sec} 
                onComplete={handleNext} 
                t={t} 
              />

              <div className="flex items-center justify-center gap-6">
                <button onClick={toggleTimer} className="w-20 h-20 bg-primary text-white rounded-full flex items-center justify-center hover:bg-primary/90 transition-transform active:scale-95 shadow-lg">
                  {isActive ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-2" />}
                </button>
                <button onClick={() => { setIsActive(false); handleNext(); }} className="w-14 h-14 bg-surface text-text-secondary rounded-full flex items-center justify-center hover:bg-border transition-transform active:scale-95">
                  <ChevronRight size={28} />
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
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border text-center"
            >
              <h3 className="text-xl font-bold mb-2">Leave Workout?</h3>
              <p className="text-text-secondary text-sm mb-6">Your progress for this workout will not be saved.</p>
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowExitConfirm(false);
                    if (pauseStartTimeRef.current) {
                      setTotalPauseTime((prev) => prev + (Date.now() - pauseStartTimeRef.current!));
                      pauseStartTimeRef.current = null;
                    }
                    setIsActive(true);
                  }}
                  className="flex-1 py-3 px-4 bg-surface text-text-primary rounded-xl font-bold hover:bg-border transition-colors border border-border text-sm"
                >
                  Resume
                </button>
                <button
                  onClick={exitWorkout}
                  className="flex-1 py-3 px-4 bg-error text-white rounded-xl font-bold hover:bg-error/90 transition-colors shadow-lg text-sm"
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