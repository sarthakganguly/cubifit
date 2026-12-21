import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useLiveQuery } from "dexie-react-hooks";
import { db, Exercise } from "../db";
import { useWorkoutStore, useUIStore } from "../store";
import {
  Plus,
  Minus,
  Search,
  Filter,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  List,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn, useMediaUrl } from "../lib/utils";
import { formatDurationCompact } from "../lib/workoutLists";

interface FilterState {
  difficulty: string;
  intensity: string;
  noise: string;
  sweat: string;
  tools: string;
  injuryRisk: string;
  clothingSafe: boolean;
  muscles: number[];
  objectives: number[];
}

const DEFAULT_FILTERS: FilterState = {
  difficulty: "All",
  intensity: "All",
  noise: "All",
  sweat: "All",
  tools: "All",
  injuryRisk: "All",
  clothingSafe: false,
  muscles: [],
  objectives: [],
};

interface FilterPanelProps {
  filters: FilterState;
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  muscles: { muscle_id: number; name_key: string }[] | undefined;
  objectives: { objective_id: number; name_key: string }[] | undefined;
  t: (key: string) => string;
}

const FilterPanel = ({ filters, setFilters, muscles, objectives, t }: FilterPanelProps) => {
  const toggleArrayFilter = (key: "muscles" | "objectives", id: number) => {
    setFilters((prev: FilterState) => ({
      ...prev,
      [key]: prev[key].includes(id) ? prev[key].filter((x: number) => x !== id) : [...prev[key], id],
    }));
  };

  const renderFilterButtons = (title: string, key: keyof FilterState, options: string[]) => (
    <div>
      <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {options.map((val) => (
          <button
            key={val}
            type="button"
            onClick={() => setFilters((prev: FilterState) => ({ ...prev, [key]: val }))}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-semibold transition-colors border",
              filters[key] === val
                ? "bg-primary text-[var(--primary-fg)] border-primary"
                : "bg-background text-text-primary border-border hover:bg-border/40",
            )}
          >
            {val}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      className="overflow-hidden"
    >
      <div className="p-4 bg-surface rounded-2xl border border-border space-y-4 max-h-72 overflow-y-auto mb-2">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-text-primary uppercase tracking-wider">Filters</span>
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_FILTERS)}
            className="text-xs text-primary font-semibold hover:underline"
          >
            Reset all
          </button>
        </div>

        {renderFilterButtons(t("app.difficulty"), "difficulty", ["All", "Easy", "Medium", "Hard"])}
        {renderFilterButtons("Intensity", "intensity", ["All", "Very Low", "Low", "Moderate", "High", "Very High"])}
        {renderFilterButtons("Noise Level", "noise", ["All", "Silent", "Low", "Noticeable"])}
        {renderFilterButtons("Sweat Factor", "sweat", ["All", "None", "Low", "Moderate", "High"])}
        {renderFilterButtons("Tools", "tools", ["All", "None", "Chair", "Desk", "Wall"])}
        {renderFilterButtons("Injury Risk", "injuryRisk", ["All", "Low", "Moderate"])}

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
            Office Clothing Safe Only
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={filters.clothingSafe}
            aria-label="Office clothing safe only"
            onClick={() => setFilters((prev: FilterState) => ({ ...prev, clothingSafe: !prev.clothingSafe }))}
            className={cn(
              "w-12 h-7 rounded-full relative transition-colors border",
              filters.clothingSafe ? "bg-primary border-primary" : "bg-background border-border",
            )}
          >
            <div
              className={cn(
                "absolute top-0.5 left-0.5 w-5 h-5 bg-surface rounded-full shadow-sm transition-transform",
                filters.clothingSafe ? "translate-x-5" : "translate-x-0",
              )}
            />
          </button>
        </div>

        {objectives && objectives.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2">Goal</h3>
            <div className="flex flex-wrap gap-2">
              {objectives.map((o) => (
                <button
                  key={o.objective_id}
                  type="button"
                  onClick={() => toggleArrayFilter("objectives", o.objective_id)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-semibold transition-colors border",
                    filters.objectives.includes(o.objective_id)
                      ? "bg-primary text-[var(--primary-fg)] border-primary"
                      : "bg-background text-text-primary border-border hover:bg-border/40",
                  )}
                >
                  {t(`objectives.${o.name_key}`)}
                </button>
              ))}
            </div>
          </div>
        )}

        {muscles && muscles.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2">Muscles</h3>
            <div className="flex flex-wrap gap-2">
              {muscles.map((m) => (
                <button
                  key={m.muscle_id}
                  type="button"
                  onClick={() => toggleArrayFilter("muscles", m.muscle_id)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-semibold transition-colors border",
                    filters.muscles.includes(m.muscle_id)
                      ? "bg-primary text-[var(--primary-fg)] border-primary"
                      : "bg-background text-text-primary border-border hover:bg-border/40",
                  )}
                >
                  {t(`muscles.${m.name_key}`)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};

interface ExerciseCardProps {
  key?: React.Key;
  exercise: Exercise;
  countInQueue: number;
  onAdd: (ex: Exercise) => void;
  onRemoveOne: (id: number) => void;
  t: (key: string) => string;
  fontSize: string;
}

const ExerciseCard = ({ exercise, countInQueue, onAdd, onRemoveOne, t, fontSize }: ExerciseCardProps) => {
  const imageUrl = useMediaUrl(exercise.image_url);
  const videoUrl = useMediaUrl(exercise.video_link);
  const label = t(`exercises.${exercise.name_key}`);
  const inQueue = countInQueue > 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className={cn(
        "flex-shrink-0 w-[250px] h-[390px] snap-center p-3 rounded-2xl border transition-all duration-200 flex flex-col gap-3",
        inQueue
          ? "bg-primary/10 border-primary/40 shadow-md"
          : "bg-surface border-border shadow-sm hover:shadow-md",
      )}
    >
      <div className="w-full h-1/3 bg-border rounded-xl flex items-center justify-center relative overflow-hidden flex-shrink-0">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={label}
            className="absolute inset-0 w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : videoUrl ? (
          <video
            src={videoUrl}
            muted
            playsInline
            preload="metadata"
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="text-text-secondary text-xs px-2 text-center">{label}</div>
        )}
        {inQueue && (
          <span className="absolute top-2 right-2 bg-primary text-[var(--primary-fg)] text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
            {countInQueue} in queue
          </span>
        )}
      </div>

      <div className="flex-1 flex flex-col justify-between min-h-0">
        <div>
          <h3
            className={cn(
              "font-bold mb-1 line-clamp-2 leading-tight",
              fontSize === "sm" ? "text-sm" : fontSize === "lg" ? "text-lg" : "text-base",
            )}
          >
            {label}
          </h3>
          <p
            className={cn(
              "text-text-secondary mb-2 line-clamp-3 leading-snug",
              fontSize === "sm" ? "text-xs" : fontSize === "lg" ? "text-base" : "text-sm",
            )}
          >
            {t(`exercises.${exercise.description_key}`)}
          </p>
        </div>

        <div className="flex flex-col gap-1.5 mt-auto">
          <div className="flex flex-wrap gap-1.5">
            <span className="text-[10px] px-1.5 py-0.5 bg-background border border-border rounded font-semibold">
              {formatDurationCompact(exercise.duration_sec)}
            </span>
            <span
              className={cn(
                "text-[10px] px-1.5 py-0.5 rounded font-semibold border",
                exercise.difficulty === "Easy"
                  ? "bg-success/15 text-success border-success/30"
                  : exercise.difficulty === "Medium"
                    ? "bg-warning/15 text-warning border-warning/30"
                    : "bg-error/15 text-error border-error/30",
              )}
            >
              {exercise.difficulty}
            </span>
            {exercise.tools !== "None" && (
              <span className="text-[10px] px-1.5 py-0.5 bg-primary/15 text-primary border border-primary/25 rounded font-semibold">
                {exercise.tools}
              </span>
            )}
          </div>
        </div>

        {inQueue ? (
          <div className="mt-3 flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              aria-label={`Remove one ${label}`}
              onClick={() => onRemoveOne(exercise.exercise_id)}
              className="flex-1 h-9 rounded-xl bg-background border border-border text-text-primary flex items-center justify-center hover:bg-border/40 active:scale-95 transition-all"
            >
              <Minus size={16} />
            </button>
            <span className="font-bold text-sm tabular-nums w-6 text-center">{countInQueue}</span>
            <button
              type="button"
              aria-label={`Add another ${label}`}
              onClick={() => onAdd(exercise)}
              className="flex-1 h-9 rounded-xl bg-primary text-[var(--primary-fg)] flex items-center justify-center shadow-sm active:scale-95 transition-all"
            >
              <Plus size={16} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label={`Add ${label} to queue`}
            onClick={() => onAdd(exercise)}
            className="mt-3 w-full h-9 rounded-xl bg-background border border-border text-text-primary font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-primary hover:text-[var(--primary-fg)] hover:border-primary transition-all active:scale-95 flex-shrink-0"
          >
            <Plus size={15} />
            <span>Add</span>
          </button>
        )}
      </div>
    </motion.div>
  );
};

export default function SelectionScreen() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [inputValue, setInputValue] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);

  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const { queue, addToQueue, removeExerciseFromQueue } = useWorkoutStore();
  const { cardFontSize } = useUIStore();

  const muscles = useLiveQuery(() => db.muscles.toArray(), []);
  const objectives = useLiveQuery(() => db.objectives.toArray(), []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(inputValue);
    }, 300);
    return () => clearTimeout(handler);
  }, [inputValue]);

  const checkScroll = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setCanScrollLeft(scrollLeft > 0);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1);
    }
  };

  const scroll = (direction: "left" | "right") => {
    if (scrollRef.current) {
      const scrollAmount = direction === "left" ? -266 : 266;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: "smooth" });
    }
  };

  const exercises = useLiveQuery(async () => {
    let validIds: Set<number> | null = null;

    if (filters.muscles.length > 0) {
      const em = await db.exercise_muscles.where("muscle_id").anyOf(filters.muscles).toArray();
      validIds = new Set(em.map((e) => e.exercise_id));
    }

    const lowerTerm = debouncedSearchTerm.toLowerCase();

    return await db.exercises
      .filter((ex) => {
        if (validIds && !validIds.has(ex.exercise_id)) return false;
        if (filters.objectives.length > 0 && !filters.objectives.includes(ex.objective_id)) return false;
        if (filters.difficulty !== "All" && ex.difficulty !== filters.difficulty) return false;
        if (filters.intensity !== "All" && ex.intensity !== filters.intensity) return false;
        if (filters.noise !== "All" && ex.noise_level !== filters.noise) return false;
        if (filters.sweat !== "All" && ex.sweat_factor !== filters.sweat) return false;
        if (filters.tools !== "All" && ex.tools !== filters.tools) return false;
        if (filters.injuryRisk !== "All" && ex.injury_risk !== filters.injuryRisk) return false;
        if (filters.clothingSafe && !ex.is_clothing_safe) return false;

        if (debouncedSearchTerm) {
          return (
            t(`exercises.${ex.name_key}`).toLowerCase().includes(lowerTerm) ||
            t(`exercises.${ex.description_key}`).toLowerCase().includes(lowerTerm)
          );
        }
        return true;
      })
      .toArray();
  }, [debouncedSearchTerm, filters]);

  useEffect(() => {
    const timer = setTimeout(checkScroll, 100);
    window.addEventListener("resize", checkScroll);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", checkScroll);
    };
  }, [exercises]);

  const queueCounts = new Map<number, number>();
  for (const item of queue) {
    queueCounts.set(item.exercise.exercise_id, (queueCounts.get(item.exercise.exercise_id) || 0) + 1);
  }

  return (
    <div className="flex flex-col h-full space-y-3">
      <div className="flex gap-2">
        <button
          type="button"
          aria-label="Back to Home"
          onClick={() => navigate("/")}
          className="p-2.5 bg-surface rounded-xl border border-border text-text-secondary flex items-center justify-center hover:bg-background transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="relative flex-1">
          <label htmlFor="library-search" className="sr-only">Search exercises</label>
          <Search
            className={cn(
              "absolute left-3 top-1/2 -translate-y-1/2 transition-colors",
              inputValue !== debouncedSearchTerm ? "text-primary animate-pulse" : "text-text-secondary",
            )}
            size={18}
          />
          <input
            id="library-search"
            type="text"
            placeholder={t("app.search")}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-surface text-text-primary focus:ring-2 focus:ring-primary/50 outline-none transition-shadow"
          />
        </div>
        <button
          type="button"
          aria-label="Toggle exercise filters"
          aria-expanded={showFilters}
          onClick={() => setShowFilters(!showFilters)}
          className={cn(
            "p-2.5 rounded-xl border transition-colors flex items-center justify-center",
            showFilters
              ? "bg-primary/15 border-primary/40 text-primary"
              : "bg-surface border-border text-text-secondary",
          )}
        >
          <Filter size={20} />
        </button>
      </div>

      <AnimatePresence>
        {showFilters && (
          <FilterPanel
            filters={filters}
            setFilters={setFilters}
            muscles={muscles}
            objectives={objectives}
            t={t}
          />
        )}
      </AnimatePresence>

      <div className="relative flex-1 min-h-0 flex flex-col">
        {canScrollLeft && (
          <button
            type="button"
            aria-label="Scroll exercises left"
            onClick={() => scroll("left")}
            className="absolute left-0 top-1/2 -translate-y-1/2 z-20 bg-surface/95 p-2 rounded-full shadow-lg border border-border text-text-primary hover:bg-background transition-colors"
          >
            <ChevronLeft size={22} />
          </button>
        )}
        {canScrollRight && exercises && exercises.length > 0 && (
          <button
            type="button"
            aria-label="Scroll exercises right"
            onClick={() => scroll("right")}
            className="absolute right-0 top-1/2 -translate-y-1/2 z-20 bg-surface/95 p-2 rounded-full shadow-lg border border-border text-text-primary hover:bg-background transition-colors"
          >
            <ChevronRight size={22} />
          </button>
        )}

        <div
          ref={scrollRef}
          onScroll={checkScroll}
          className="flex-1 overflow-x-auto py-3 flex gap-4 snap-x snap-mandatory scrollbar-hide px-1"
        >
          {exercises === undefined ? (
            <div className="flex justify-center w-full p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : exercises.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center w-full p-8 bg-surface rounded-2xl border border-border gap-3">
              <p className="text-text-secondary text-sm">{t("app.no_exercises_found")}</p>
              <button
                type="button"
                onClick={() => {
                  setFilters(DEFAULT_FILTERS);
                  setInputValue("");
                }}
                className="px-4 py-2 rounded-xl bg-primary text-[var(--primary-fg)] text-xs font-bold"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            exercises.map((exercise) => (
              <ExerciseCard
                key={exercise.exercise_id}
                exercise={exercise}
                countInQueue={queueCounts.get(exercise.exercise_id) || 0}
                onAdd={addToQueue}
                onRemoveOne={removeExerciseFromQueue}
                t={t}
                fontSize={cardFontSize}
              />
            ))
          )}
        </div>

        {queue.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex justify-center pt-2 pb-2"
          >
            <button
              type="button"
              onClick={() => navigate("/queue")}
              className="flex items-center gap-2 bg-primary text-[var(--primary-fg)] px-8 py-3 rounded-2xl font-bold shadow-lg hover:opacity-95 transition-all active:scale-95"
            >
              <List size={20} />
              <span>
                Review {t("app.queue")} ({queue.length})
              </span>
            </button>
          </motion.div>
        )}
      </div>
    </div>
  );
}
