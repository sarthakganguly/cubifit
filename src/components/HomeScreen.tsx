import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db, Exercise } from "../db";
import { useWorkoutStore, useAuthStore } from "../store";
import {
  deleteUserWorkoutList,
  formatDurationCompact,
  getUserSavedListsWithStats,
  seedStarterRoutinesForUser,
} from "../lib/workoutLists";
import {
  Plus,
  Wand2,
  BookOpen,
  Clock,
  Activity,
  X,
  Trash2,
  CheckCircle2,
  Play,
  Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function HomeScreen() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { loadSavedList, startNewDraft } = useWorkoutStore();
  const [showModal, setShowModal] = useState(false);
  const [listToDelete, setListToDelete] = useState<{ id: number; name: string } | null>(null);
  const [seededForUserId, setSeededForUserId] = useState<number | null>(null);

  // Ensure curated starter routines exist for a brand-new user (idempotent)
  useEffect(() => {
    if (!user?.id || seededForUserId === user.id) return;
    let cancelled = false;
    seedStarterRoutinesForUser(user.id)
      .catch((e) => console.warn("Starter routine seed skipped", e))
      .finally(() => {
        if (!cancelled) setSeededForUserId(user.id);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, seededForUserId]);

  const savedLists = useLiveQuery(
    async () => {
      if (!user?.id) return [];
      return await getUserSavedListsWithStats(user.id);
    },
    [user?.id],
  );

  const historyCount = useLiveQuery(
    async () => {
      if (!user?.id) return 0;
      return await db.workout_logs.where("user_id").equals(user.id).count();
    },
    [user?.id],
  );

  // Handle Escape key for open modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowModal(false);
        setListToDelete(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const fetchOrderedExercises = async (listId: number): Promise<Exercise[]> => {
    const listExs = await db.workout_list_exercises
      .where("list_id")
      .equals(listId)
      .sortBy("position");
    const exIds = listExs.map((le) => le.exercise_id);
    if (exIds.length === 0) return [];
    const exs = await db.exercises.where("exercise_id").anyOf(exIds).toArray();
    return listExs
      .map((le) => exs.find((e) => e.exercise_id === le.exercise_id))
      .filter((e): e is Exercise => Boolean(e));
  };

  const openListInQueue = async (listId: number, listName: string) => {
    const orderedExs = await fetchOrderedExercises(listId);
    loadSavedList(listId, listName, orderedExs);
    navigate("/queue");
  };

  const quickStartList = async (listId: number, listName: string) => {
    const orderedExs = await fetchOrderedExercises(listId);
    if (orderedExs.length === 0) {
      loadSavedList(listId, listName, orderedExs);
      navigate("/queue");
      return;
    }
    loadSavedList(listId, listName, orderedExs);
    navigate("/workout");
  };

  const confirmDelete = async () => {
    if (listToDelete !== null && user?.id) {
      await deleteUserWorkoutList(user.id, listToDelete.id);
      setListToDelete(null);
    }
  };

  const isLoading = savedLists === undefined || historyCount === undefined;
  const isNewUser = !isLoading && historyCount === 0;

  const gettingStartedGuide = (
    <div
      className={
        isNewUser
          ? "bg-surface border border-primary/35 rounded-2xl p-5 shadow-sm"
          : "bg-surface/80 border border-border rounded-2xl p-5"
      }
    >
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
          <Sparkles size={20} />
        </div>
        <div>
          <h3 className="font-bold text-base">
            {isNewUser ? "New to Cubifit? Here's how to get started" : "Quick Start Guide"}
          </h3>
          <p className="text-xs text-text-secondary mt-1 leading-relaxed">
            {isNewUser
              ? "Try a starter routine below or build a custom desk break in under 5 minutes."
              : "Need a fresh routine? Use the Wizard or Library anytime to build and save a new workout list."}
          </p>
        </div>
      </div>

      <ol className="text-xs text-text-secondary space-y-1.5 mb-4 pl-1">
        <li>
          <span className="font-bold text-text-primary">1. Pick a routine:</span>{" "}
          Tap <strong className="text-text-primary">Start</strong> on a saved list, or generate one with the <strong className="text-text-primary">Wizard</strong> or <strong className="text-text-primary">Library</strong>.
        </li>
        <li>
          <span className="font-bold text-text-primary">2. Save it first:</span>{" "}
          New or edited queues must be saved under a unique personal list name before starting.
        </li>
        <li>
          <span className="font-bold text-text-primary">3. Repeat &amp; track:</span>{" "}
          Finish a session to log it automatically in your personal <strong className="text-text-primary">History</strong> tab.
        </li>
      </ol>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={() => {
            startNewDraft("");
            navigate("/wizard");
          }}
          className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-primary text-[var(--primary-fg)] font-bold text-sm shadow-sm hover:opacity-95 active:scale-95 transition-all"
        >
          <Wand2 size={18} />
          <span>Start Workout Wizard</span>
        </button>
        <button
          type="button"
          onClick={() => {
            startNewDraft("");
            navigate("/library");
          }}
          className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-background border border-border text-text-primary font-semibold text-sm hover:bg-border/40 active:scale-95 transition-all"
        >
          <BookOpen size={18} className="text-secondary" />
          <span>Browse Library</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-2xl font-bold">My Workouts</h2>
          {user && (
            <p className="text-xs text-text-secondary">
              Signed in as <span className="font-semibold text-text-primary">{user.username}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-[var(--primary-fg)] text-sm font-bold shadow-sm hover:opacity-95 transition-opacity active:scale-95"
        >
          <Plus size={16} />
          <span>New List</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 pb-6">
        {isNewUser && gettingStartedGuide}

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[1, 2].map((n) => (
              <div key={n} className="bg-surface border border-border rounded-2xl p-5 h-32 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {savedLists.map((list) => (
              <div
                key={list.list_id}
                className="bg-surface p-4 rounded-2xl border border-border shadow-sm hover:border-primary/50 transition-all flex flex-col justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => list.list_id && openListInQueue(list.list_id, list.list_name)}
                  className="text-left w-full flex-1"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h3 className="font-bold text-base leading-snug line-clamp-2">{list.list_name}</h3>
                    {list.completions > 0 && (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-success bg-success/15 px-2 py-0.5 rounded-md border border-success/30 shrink-0">
                        <CheckCircle2 size={10} /> {list.completions}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-xs text-text-secondary">
                    <span className="flex items-center gap-1">
                      <Activity size={13} /> {list.exercise_count || 0} ex
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={13} /> {formatDurationCompact(list.total_duration || 0)}
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-2 pt-2 border-t border-border">
                  <button
                    type="button"
                    onClick={() => list.list_id && quickStartList(list.list_id, list.list_name)}
                    aria-label={`Start ${list.list_name}`}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-primary text-[var(--primary-fg)] text-xs font-bold hover:opacity-95 active:scale-95 transition-all"
                  >
                    <Play size={14} fill="currentColor" />
                    <span>Start</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => list.list_id && openListInQueue(list.list_id, list.list_name)}
                    className="px-3 py-2 rounded-xl bg-background border border-border text-text-primary text-xs font-semibold hover:bg-border/40 transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      list.list_id && setListToDelete({ id: list.list_id, name: list.list_name })
                    }
                    aria-label={`Delete ${list.list_name}`}
                    className="p-2 text-text-secondary hover:text-error hover:bg-error/10 rounded-xl transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="bg-surface/60 border-2 border-dashed border-border hover:border-primary/50 hover:bg-primary/5 p-5 rounded-2xl transition-all flex flex-col items-center justify-center min-h-[140px] gap-2 group"
            >
              <div className="w-10 h-10 bg-primary/10 text-primary rounded-full flex items-center justify-center group-hover:scale-105 transition-transform">
                <Plus size={20} />
              </div>
              <span className="font-semibold text-sm text-text-primary group-hover:text-primary transition-colors">
                Create exercise list
              </span>
            </button>
          </div>
        )}

        {!isLoading && !isNewUser && gettingStartedGuide}
      </div>

      {/* Create Exercise List Modal */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-list-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border relative"
            >
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close dialog"
                className="absolute top-4 right-4 p-2 text-text-secondary hover:bg-background rounded-full"
              >
                <X size={20} />
              </button>
              <h3 id="create-list-title" className="text-xl font-bold mb-2">
                Create List
              </h3>
              <p className="text-xs text-text-secondary mb-5">
                Pick how you want to assemble your workout. You'll save it with a unique name before starting.
              </p>
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => {
                    startNewDraft("");
                    setShowModal(false);
                    navigate("/wizard");
                  }}
                  className="flex items-center gap-4 p-4 rounded-2xl border border-border hover:border-primary/50 hover:bg-primary/5 transition-all text-left"
                >
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Wand2 size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold">Wizard Mode</h4>
                    <p className="text-xs text-text-secondary">
                      Auto-generate a silent, no-sweat routine in seconds
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    startNewDraft("");
                    setShowModal(false);
                    navigate("/library");
                  }}
                  className="flex items-center gap-4 p-4 rounded-2xl border border-border hover:border-secondary/50 hover:bg-secondary/5 transition-all text-left"
                >
                  <div className="w-12 h-12 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center shrink-0">
                    <BookOpen size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold">Library Mode</h4>
                    <p className="text-xs text-text-secondary">
                      Hand-pick exercises by muscle, tools, or intensity
                    </p>
                  </div>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {listToDelete !== null && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-list-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border text-center"
            >
              <div className="w-16 h-16 bg-error/10 text-error rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 size={32} />
              </div>
              <h3 id="delete-list-title" className="text-xl font-bold mb-2">
                Delete Workout?
              </h3>
              <p className="text-text-secondary text-sm mb-6">
                Are you sure you want to permanently remove{" "}
                <strong className="text-text-primary">{listToDelete.name}</strong>?
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setListToDelete(null)}
                  className="flex-1 py-3 px-4 bg-background text-text-primary rounded-xl font-bold hover:bg-border transition-colors border border-border text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="flex-1 py-3 px-4 bg-error text-white rounded-xl font-bold hover:opacity-95 transition-colors shadow-lg text-sm"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
