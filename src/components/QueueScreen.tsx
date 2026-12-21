import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useWorkoutStore, useUIStore, useAuthStore, isQueueUnsavedOrDirty, QueueItem } from "../store";
import {
  Play,
  Trash2,
  GripVertical,
  Save,
  ChevronUp,
  ChevronDown,
  AlertTriangle,
  Plus,
  Wand2,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn, useMediaUrl } from "../lib/utils";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { db, normalizeListName, WorkoutList } from "../db";
import {
  formatDurationCompact,
  saveUserWorkoutList,
  SaveListMode,
  suggestUniqueListName,
} from "../lib/workoutLists";
import { Toast, ToastMessage } from "./Toast";

function SortableExerciseItem({
  queueItem,
  index,
  total,
  onMoveUp,
  onMoveDown,
  onRemove,
}: {
  key?: string;
  queueItem: QueueItem;
  index: number;
  total: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { cardFontSize } = useUIStore();
  const exercise = queueItem.exercise;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: queueItem.id,
  });

  const imageUrl = useMediaUrl(exercise.image_url);
  const videoUrl = useMediaUrl(exercise.video_link);
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : 1,
  };
  const label = t(`exercises.${exercise.name_key}`);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-3 p-3 bg-surface border border-border rounded-2xl",
        isDragging ? "shadow-lg ring-2 ring-primary opacity-95" : "shadow-sm",
      )}
    >
      <button
        type="button"
        aria-label={`Drag to reorder ${label}`}
        className="touch-none p-2 -ml-1 text-text-secondary cursor-grab active:cursor-grabbing rounded-lg hover:bg-background shrink-0"
        {...attributes}
        {...listeners}
      >
        <GripVertical size={18} />
      </button>

      <div className="w-16 h-16 bg-border rounded-xl relative overflow-hidden shrink-0">
        {imageUrl ? (
          <img src={imageUrl} alt={label} className="w-full h-full object-cover" />
        ) : videoUrl ? (
          <video src={videoUrl} muted playsInline preload="metadata" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[10px] text-text-secondary px-1 text-center">
            {label}
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <h4
          className={cn(
            "font-bold leading-tight truncate",
            cardFontSize === "sm" ? "text-sm" : cardFontSize === "lg" ? "text-lg" : "text-base",
          )}
        >
          {label}
        </h4>
        <p className="text-xs text-text-secondary line-clamp-1 mt-0.5">
          {t(`exercises.${exercise.description_key}`)}
        </p>
        <span className="inline-block mt-1 text-[10px] px-2 py-0.5 bg-background border border-border rounded font-semibold text-text-secondary">
          {formatDurationCompact(exercise.duration_sec)}
        </span>
      </div>

      <div className="flex flex-col items-center gap-1 shrink-0">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={index === 0}
            aria-label={`Move ${label} up`}
            className="p-1.5 rounded-lg text-text-secondary hover:bg-background hover:text-text-primary disabled:opacity-30"
          >
            <ChevronUp size={16} />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={index === total - 1}
            aria-label={`Move ${label} down`}
            className="p-1.5 rounded-lg text-text-secondary hover:bg-background hover:text-text-primary disabled:opacity-30"
          >
            <ChevronDown size={16} />
          </button>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${label} from queue`}
          className="p-1.5 text-error hover:bg-error/10 rounded-lg transition-colors"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}

export default function QueueScreen() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const {
    queue,
    reorderQueue,
    removeFromQueue,
    clearQueue,
    draftName,
    setDraftName,
    activeListId,
    savedListName,
    savedExerciseIds,
    markListSaved,
    startNewDraft,
  } = useWorkoutStore();

  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const [nameError, setNameError] = useState("");
  const [duplicateConflict, setDuplicateConflict] = useState<{
    existingList: WorkoutList;
    mode: SaveListMode;
    attemptedName: string;
    startAfterSave: boolean;
    suggestedName: string;
  } | null>(null);
  const [showSaveGateModal, setShowSaveGateModal] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [gateNameInput, setGateNameInput] = useState("");

  const isDirty = isQueueUnsavedOrDirty({
    queue,
    draftName,
    activeListId,
    savedListName,
    savedExerciseIds,
  });

  const totalSeconds = queue.reduce((acc, q) => acc + q.exercise.duration_sec, 0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowSaveGateModal(false);
        setShowClearConfirm(false);
        setDuplicateConflict(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const showToast = (text: string, variant: ToastMessage["variant"] = "info") => {
    setToast({ id: Date.now(), text, variant });
  };

  const executeSave = async (opts: {
    name: string;
    mode: SaveListMode;
    overwriteExisting?: boolean;
    startAfterSave?: boolean;
  }) => {
    if (!user?.id) {
      setNameError("Please sign in to save workout lists.");
      return;
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    setNameError("");

    try {
      const exercises = queue.map((q) => q.exercise);
      const result = await saveUserWorkoutList({
        userId: user.id,
        name: opts.name,
        exercises,
        mode: opts.mode,
        activeListId,
        overwriteExisting: opts.overwriteExisting,
      });

      if (result.status === "saved") {
        markListSaved(result.listId, result.listName, exercises);
        setDuplicateConflict(null);
        setShowSaveGateModal(false);
        if (opts.startAfterSave) {
          navigate("/workout");
        } else {
          showToast(
            result.overwritten
              ? `Updated "${result.listName}"`
              : `Saved "${result.listName}"`,
            "success",
          );
        }
      } else if (result.status === "duplicate") {
        const userLists = await db.workout_lists.where("user_id").equals(user.id).toArray();
        const usedNames = new Set(
          userLists.filter((l) => !l.is_draft).map((l) => normalizeListName(l.list_name)),
        );
        const suggestedName = suggestUniqueListName(opts.name, usedNames);
        setDuplicateConflict({
          existingList: result.existingList,
          mode: opts.mode,
          attemptedName: opts.name.trim(),
          startAfterSave: Boolean(opts.startAfterSave),
          suggestedName,
        });
        setNameError(`"${result.existingList.list_name}" already exists in your lists.`);
      } else {
        setNameError(result.message);
        showToast(result.message, "error");
      }
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleSaveButton = async () => {
    const mode: SaveListMode = activeListId !== null ? "update" : "create";
    await executeSave({ name: draftName, mode, startAfterSave: false });
  };

  const handleStartWorkout = () => {
    if (queue.length === 0) return;
    if (!isDirty && activeListId !== null) {
      navigate("/workout");
      return;
    }
    setGateNameInput(draftName);
    setNameError("");
    setDuplicateConflict(null);
    setShowSaveGateModal(true);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = queue.findIndex((q) => q.id === active.id);
      const newIndex = queue.findIndex((q) => q.id === over.id);
      reorderQueue(arrayMove(queue, oldIndex, newIndex));
    }
  };

  if (queue.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-6 gap-4">
        <div className="w-16 h-16 rounded-full bg-surface border border-border flex items-center justify-center text-text-secondary">
          <Play size={28} />
        </div>
        <div>
          <h3 className="font-bold text-lg mb-1">Your workout queue is empty</h3>
          <p className="text-sm text-text-secondary">{t("app.empty_queue")}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs mt-2">
          <button
            type="button"
            onClick={() => {
              startNewDraft("");
              navigate("/wizard");
            }}
            className="flex-1 flex items-center justify-center gap-2 bg-primary text-[var(--primary-fg)] py-3 px-4 rounded-xl font-bold text-sm"
          >
            <Wand2 size={16} />
            <span>Wizard</span>
          </button>
          <button
            type="button"
            onClick={() => {
              startNewDraft("");
              navigate("/library");
            }}
            className="flex-1 flex items-center justify-center gap-2 bg-surface border border-border text-text-primary py-3 px-4 rounded-xl font-semibold text-sm"
          >
            <Plus size={16} />
            <span>Library</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="bg-surface rounded-2xl p-4 mb-4 border border-border shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label htmlFor="workout-list-name" className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
            Workout List Name
          </label>
          <span
            className={cn(
              "text-[10px] font-bold px-2 py-0.5 rounded uppercase",
              isDirty
                ? "bg-warning/15 text-warning border border-warning/30"
                : "bg-success/15 text-success border border-success/30",
            )}
          >
            {activeListId === null ? "Unsaved" : isDirty ? "Unsaved Changes" : "Saved"}
          </span>
        </div>
        <input
          id="workout-list-name"
          value={draftName}
          onChange={(e) => {
            setDraftName(e.target.value);
            if (nameError) setNameError("");
            if (duplicateConflict) setDuplicateConflict(null);
          }}
          className="font-bold text-lg text-text-primary bg-background border border-border rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary/50 w-full"
          placeholder="e.g., Afternoon Desk Stretch"
        />
        <p className="text-xs text-text-secondary mt-2">
          {queue.length} {queue.length === 1 ? "exercise" : "exercises"} · {formatDurationCompact(totalSeconds)}
        </p>
        {nameError && !showSaveGateModal && (
          <div role="alert" className="mt-2 p-2.5 rounded-xl bg-error/10 border border-error/30 text-error text-xs space-y-2">
            <p className="font-medium">{nameError}</p>
            {duplicateConflict && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    executeSave({
                      name: duplicateConflict.attemptedName,
                      mode: duplicateConflict.mode,
                      overwriteExisting: true,
                      startAfterSave: false,
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-error text-white font-bold text-xs"
                >
                  Overwrite Existing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(duplicateConflict.suggestedName);
                    setNameError("");
                    setDuplicateConflict(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-surface border border-border text-text-primary font-semibold text-xs"
                >
                  Use "{duplicateConflict.suggestedName}"
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between mb-3 px-1">
        <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
          Order ({queue.length})
        </h3>
        <div className="flex gap-4">
          <button
            type="button"
            onClick={() => navigate("/library")}
            className="text-xs text-primary font-semibold"
          >
            Add More
          </button>
          <button
            type="button"
            onClick={() => setShowClearConfirm(true)}
            className="text-xs text-error font-semibold"
          >
            Clear All
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2.5 pb-4">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={queue.map((q) => q.id)} strategy={verticalListSortingStrategy}>
            {queue.map((q, index) => (
              <SortableExerciseItem
                key={q.id}
                queueItem={q}
                index={index}
                total={queue.length}
                onMoveUp={() => index > 0 && reorderQueue(arrayMove(queue, index, index - 1))}
                onMoveDown={() =>
                  index < queue.length - 1 && reorderQueue(arrayMove(queue, index, index + 1))
                }
                onRemove={() => removeFromQueue(q.id)}
              />
            ))}
          </SortableContext>
        </DndContext>
      </div>

      <div className="sticky bottom-0 mt-auto pt-3 pb-2 bg-background/95 backdrop-blur-md flex gap-3 border-t border-border/60">
        <button
          type="button"
          onClick={handleSaveButton}
          disabled={isSaving}
          className="flex-1 flex items-center justify-center gap-2 bg-surface text-text-primary py-3.5 rounded-xl font-bold border border-border shadow-sm hover:bg-border/30 disabled:opacity-50"
        >
          <Save size={18} />
          <span>{isSaving ? "Saving..." : t("app.save_list")}</span>
        </button>
        <button
          type="button"
          onClick={handleStartWorkout}
          className="flex-[1.5] flex items-center justify-center gap-2 bg-primary text-[var(--primary-fg)] py-3.5 rounded-xl font-bold shadow-lg hover:opacity-95 active:scale-95 transition-all"
        >
          <Play size={18} fill="currentColor" />
          <span>{t("app.start_workout")}</span>
        </button>
      </div>

      {/* Mandatory Save List Gate Modal before Starting Workout */}
      <AnimatePresence>
        {showSaveGateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="save-gate-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border relative"
            >
              <button
                type="button"
                onClick={() => {
                  setShowSaveGateModal(false);
                  setNameError("");
                  setDuplicateConflict(null);
                }}
                aria-label="Close dialog"
                className="absolute top-4 right-4 p-2 text-text-secondary hover:bg-background rounded-full"
              >
                <X size={20} />
              </button>

              <div className="w-12 h-12 rounded-xl bg-primary/15 text-primary flex items-center justify-center mb-3">
                <Save size={24} />
              </div>

              <h3 id="save-gate-title" className="text-xl font-bold mb-1.5">
                {activeListId !== null ? "Save Changes Before Starting" : "Save List to Start"}
              </h3>
              <p className="text-xs text-text-secondary mb-4 leading-relaxed">
                {activeListId !== null
                  ? "This workout list has unsaved edits. Save your changes or save it as a new uniquely named list before starting so it records properly in History."
                  : "Workouts must be saved as a personal list with a unique name before starting so you can repeat them and track them in History."}
              </p>

              <label htmlFor="gate-list-name" className="block text-xs font-semibold text-text-secondary mb-1.5">
                List Name
              </label>
              <input
                id="gate-list-name"
                type="text"
                autoFocus
                value={gateNameInput}
                onChange={(e) => {
                  setGateNameInput(e.target.value);
                  if (nameError) setNameError("");
                  if (duplicateConflict) setDuplicateConflict(null);
                }}
                placeholder="Enter a unique list name"
                className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-text-primary outline-none focus:ring-2 focus:ring-primary/50 mb-3"
              />

              {nameError && (
                <div role="alert" className="mb-3 p-3 rounded-xl bg-error/10 border border-error/30 text-error text-xs space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                    <p className="font-medium">{nameError}</p>
                  </div>
                  {duplicateConflict && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          executeSave({
                            name: duplicateConflict.attemptedName,
                            mode: duplicateConflict.mode,
                            overwriteExisting: true,
                            startAfterSave: true,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-error text-white font-bold text-xs"
                      >
                        Overwrite & Start
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGateNameInput(duplicateConflict.suggestedName);
                          setNameError("");
                          setDuplicateConflict(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-surface border border-border text-text-primary font-semibold text-xs"
                      >
                        Use "{duplicateConflict.suggestedName}"
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2.5 mt-2">
                {activeListId !== null ? (
                  <>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() =>
                        executeSave({
                          name: gateNameInput,
                          mode: "update",
                          startAfterSave: true,
                        })
                      }
                      className="w-full py-3 rounded-xl bg-primary text-[var(--primary-fg)] font-bold text-sm shadow-md disabled:opacity-50"
                    >
                      {isSaving ? "Saving..." : "Save Changes & Start"}
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() =>
                        executeSave({
                          name: gateNameInput,
                          mode: "create",
                          startAfterSave: true,
                        })
                      }
                      className="w-full py-2.5 rounded-xl bg-background border border-border text-text-primary font-semibold text-sm disabled:opacity-50"
                    >
                      Save as New List & Start
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() =>
                      executeSave({
                        name: gateNameInput,
                        mode: "create",
                        startAfterSave: true,
                      })
                    }
                    className="w-full py-3 rounded-xl bg-primary text-[var(--primary-fg)] font-bold text-sm shadow-md disabled:opacity-50"
                  >
                    {isSaving ? "Saving..." : "Save List & Start"}
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Clear All Confirmation Modal */}
      <AnimatePresence>
        {showClearConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="clear-queue-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border text-center"
            >
              <h3 id="clear-queue-title" className="text-xl font-bold mb-2">
                Clear Queue?
              </h3>
              <p className="text-sm text-text-secondary mb-6">
                This removes all exercises from the current editor queue. Saved lists remain safe on Home.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="flex-1 py-3 px-4 bg-background border border-border text-text-primary rounded-xl font-bold text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearQueue();
                    setShowClearConfirm(false);
                  }}
                  className="flex-1 py-3 px-4 bg-error text-white rounded-xl font-bold text-sm"
                >
                  Clear All
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
