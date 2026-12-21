import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronRight, Check } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { db, Exercise } from "../db";
import { useWorkoutStore } from "../store";
import { cn } from "../lib/utils";
import { filterExercises, buildRoutinePool } from "../lib/wizard";

type WizardStep = 1 | 2 | 3 | 4 | 5;

export default function WizardScreen() {
  const navigate = useNavigate();
  const [step, setStep] = useState<WizardStep>(1);
  const [silent, setSilent] = useState<boolean | null>(null);
  const [energy, setEnergy] = useState<string | null>(null);
  const [noSweat, setNoSweat] = useState<boolean | null>(null);
  const [tools, setTools] = useState<string[]>([]);
  const [timeMinutes, setTimeMinutes] = useState<number | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [matchCount, setMatchCount] = useState<number | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { startNewDraft } = useWorkoutStore();

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, []);

  // Android hardware back button walks backwards through wizard steps
  useEffect(() => {
    const onBack = () => {
      if (step > 1) {
        setStep((s) => (s - 1) as WizardStep);
      } else {
        navigate("/");
      }
    };
    window.addEventListener("cubifit:backbutton", onBack);
    return () => window.removeEventListener("cubifit:backbutton", onBack);
  }, [step, navigate]);

  useEffect(() => {
    async function checkCount() {
      const exs = await db.exercises.toArray();
      const filtered = filterExercises(exs, { silent, energy, noSweat, tools });
      setMatchCount(filtered.length);
    }
    checkCount();
  }, [silent, energy, noSweat, tools]);

  const scheduleStep = (next: WizardStep) => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(() => setStep(next), 180);
  };

  const handleNext = () => {
    if (step < 5) setStep((s) => (s + 1) as WizardStep);
  };

  const handleBack = () => {
    if (step > 1) setStep((s) => (s - 1) as WizardStep);
    else navigate("/");
  };

  const toggleTool = (tool: string) => {
    setTools((prev) =>
      prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool],
    );
  };

  const generateWorkout = async (overrideTime?: number) => {
    const timeToUse = overrideTime || timeMinutes;
    if (!timeToUse || isGenerating) return;
    setIsGenerating(true);

    try {
      const allExercises = await db.exercises.toArray();
      const routinePool = buildRoutinePool(allExercises, {
        silent,
        energy,
        noSweat,
        tools,
      });

      if (routinePool.length === 0) {
        return;
      }

      const targetDurationSec = timeToUse * 60;
      let currentDuration = 0;
      const selectedExercises: Exercise[] = [];

      // Fisher-Yates unbiased shuffle
      const shuffled = [...routinePool];
      for (let j = shuffled.length - 1; j > 0; j--) {
        const randIndex = Math.floor(Math.random() * (j + 1));
        [shuffled[j], shuffled[randIndex]] = [shuffled[randIndex], shuffled[j]];
      }

      const exerciseUsage = new Map<number, number>();
      let i = 0;
      let attempts = 0;
      while (currentDuration < targetDurationSec && attempts < 100) {
        attempts++;
        const ex = shuffled[i % shuffled.length];
        const usage = exerciseUsage.get(ex.exercise_id) || 0;

        if (usage >= 2 && shuffled.length > 2 && attempts < 60) {
          i++;
          continue;
        }

        selectedExercises.push(ex);
        exerciseUsage.set(ex.exercise_id, usage + 1);
        currentDuration += Math.max(15, ex.duration_sec);
        i++;
      }

      // Always create as an unsaved draft so the Queue screen requires saving a unique named list before starting
      startNewDraft(`Wizard Workout (${timeToUse}m)`, selectedExercises);
      navigate("/queue");
    } catch (e) {
      console.error(e);
    } finally {
      setIsGenerating(false);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 1:
        return (
          <motion.div
            key="step1"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex flex-col gap-5"
          >
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">Step 1 of 5</p>
              <h3 className="text-2xl font-bold">Silent & discreet?</h3>
              <p className="text-xs text-text-secondary mt-1">
                Avoid noticeable noise or big movements around coworkers.
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => { setSilent(true); scheduleStep(2); }}
                className={cn(
                  "p-4 rounded-xl border-2 font-bold text-base",
                  silent === true ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface",
                )}
              >
                Yes, keep it quiet
              </button>
              <button
                type="button"
                onClick={() => { setSilent(false); scheduleStep(2); }}
                className={cn(
                  "p-4 rounded-xl border-2 font-bold text-base",
                  silent === false ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface",
                )}
              >
                No preference
              </button>
            </div>
          </motion.div>
        );
      case 2:
        return (
          <motion.div
            key="step2"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex flex-col gap-5"
          >
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">Step 2 of 5</p>
              <h3 className="text-2xl font-bold">Energy type</h3>
            </div>
            <div className="flex flex-col gap-3">
              {[
                { value: "Neutral", label: "Neutral" },
                { value: "Energizing", label: "Energizing" },
                { value: "Relaxing", label: "Relaxing" },
                { value: null, label: "Any energy" },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => { setEnergy(opt.value); scheduleStep(3); }}
                  className={cn(
                    "p-4 rounded-xl border-2 font-bold text-base",
                    energy === opt.value ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </motion.div>
        );
      case 3:
        return (
          <motion.div
            key="step3"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex flex-col gap-5"
          >
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">Step 3 of 5</p>
              <h3 className="text-2xl font-bold">No sweat?</h3>
              <p className="text-xs text-text-secondary mt-1">Safe for office attire without needing a shower.</p>
            </div>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => { setNoSweat(true); scheduleStep(4); }}
                className={cn(
                  "p-4 rounded-xl border-2 font-bold text-base",
                  noSweat === true ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface",
                )}
              >
                Yes, no sweat
              </button>
              <button
                type="button"
                onClick={() => { setNoSweat(false); scheduleStep(4); }}
                className={cn(
                  "p-4 rounded-xl border-2 font-bold text-base",
                  noSweat === false ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface",
                )}
              >
                No preference
              </button>
            </div>
          </motion.div>
        );
      case 4:
        return (
          <motion.div
            key="step4"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex flex-col gap-5"
          >
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">Step 4 of 5</p>
              <h3 className="text-2xl font-bold">Tools available</h3>
              <p className="text-xs text-text-secondary mt-1">Select one or more. Only matching tools will be used.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {["Chair", "Desk", "Wall", "Freehand"].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={tools.includes(opt)}
                  onClick={() => toggleTool(opt)}
                  className={cn(
                    "p-4 rounded-xl border-2 font-bold flex items-center justify-center relative",
                    tools.includes(opt) ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface",
                  )}
                >
                  {tools.includes(opt) && <Check size={16} className="absolute top-2 right-2" />}
                  {opt}
                </button>
              ))}
            </div>
            {matchCount !== null && (
              <p className="text-xs text-text-secondary text-center">
                {matchCount > 0
                  ? `${matchCount} exact matching ${matchCount === 1 ? "exercise" : "exercises"} found`
                  : "No exact matches — closest safe match for your selected tools will be used"}
              </p>
            )}
          </motion.div>
        );
      case 5:
        return (
          <motion.div
            key="step5"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex flex-col gap-5"
          >
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">Step 5 of 5</p>
              <h3 className="text-2xl font-bold">Total Time</h3>
            </div>
            <div className="flex flex-col gap-3">
              {[5, 10, 15].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => { setTimeMinutes(opt); generateWorkout(opt); }}
                  className={cn(
                    "p-4 rounded-xl border-2 font-bold text-lg disabled:opacity-60",
                    timeMinutes === opt ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface",
                  )}
                >
                  {isGenerating && timeMinutes === opt ? "Generating..." : `${opt} minutes`}
                </button>
              ))}
            </div>
            {matchCount !== null && (
              <p className="text-xs text-text-secondary text-center">
                {matchCount > 0
                  ? `${matchCount} exact matching ${matchCount === 1 ? "exercise" : "exercises"} available${matchCount < 3 ? " (padded with matching-tool exercises)" : ""}`
                  : "Safe matching-tool fallback routine ready"}
              </p>
            )}
          </motion.div>
        );
    }
  };

  return (
    <div className="flex flex-col h-full relative">
      <div className="flex items-center gap-4 mb-6">
        <button
          type="button"
          aria-label="Previous wizard step"
          onClick={handleBack}
          className="p-2 bg-surface rounded-full border border-border text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 flex justify-center gap-2">
          {[1, 2, 3, 4, 5].map((s) => (
            <div
              key={s}
              className={cn("h-2 rounded-full transition-all", step >= s ? "bg-primary w-8" : "bg-border w-4")}
            />
          ))}
        </div>
        <div className="w-9" />
      </div>

      <div className="flex-1 flex flex-col justify-center max-w-sm mx-auto w-full">
        <AnimatePresence mode="wait">{renderStep()}</AnimatePresence>
      </div>

      {step === 4 && (
        <div className="mt-auto pt-6 pb-4">
          <button
            type="button"
            onClick={handleNext}
            disabled={tools.length === 0}
            className="w-full bg-primary text-[var(--primary-fg)] py-4 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg"
          >
            <span>Next Step</span>
            <ChevronRight size={20} />
          </button>
        </div>
      )}
    </div>
  );
}
