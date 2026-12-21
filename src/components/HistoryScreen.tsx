import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useTranslation } from "react-i18next";
import { useAuthStore, useWorkoutStore } from "../store";
import { deleteUserWorkoutLog, formatDurationCompact, getUserWorkoutLogs } from "../lib/workoutLists";
import { Calendar, Clock, Activity, Trash2, Wand2, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function HistoryScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { startNewDraft } = useWorkoutStore();
  const [logToDelete, setLogToDelete] = useState<{ id: number; name: string } | null>(null);

  const logs = useLiveQuery(
    async () => {
      if (!user?.id) return [];
      return await getUserWorkoutLogs(user.id);
    },
    [user?.id],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLogToDelete(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const formatDate = (timestamp: number) => {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(timestamp));
  };

  const confirmDelete = async () => {
    if (logToDelete && user?.id) {
      await deleteUserWorkoutLog(user.id, logToDelete.id);
      setLogToDelete(null);
    }
  };

  const totalWorkouts = logs?.length ?? 0;
  const totalMinutes = Math.round(
    (logs ?? []).reduce((sum, l) => sum + (l.total_duration || 0), 0) / 60000,
  );

  return (
    <div className="flex flex-col h-full">
      <div className="mb-4 px-1">
        <h2 className="text-2xl font-bold">{t("app.history")}</h2>
        {user && (
          <p className="text-xs text-text-secondary">
            Personal history for <span className="font-semibold text-text-primary">{user.username}</span>
          </p>
        )}
      </div>

      {totalWorkouts > 0 && (
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="bg-surface border border-border rounded-2xl p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              Workouts
            </span>
            <p className="text-2xl font-bold text-primary mt-0.5 tabular-nums">{totalWorkouts}</p>
          </div>
          <div className="bg-surface border border-border rounded-2xl p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              Active Time
            </span>
            <p className="text-2xl font-bold text-secondary mt-0.5 tabular-nums">{totalMinutes} min</p>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-3 pb-6">
        {logs === undefined ? (
          <div className="flex justify-center p-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : logs.length === 0 ? (
          <div className="text-center p-8 bg-surface rounded-2xl border border-border space-y-4">
            <Activity size={44} className="mx-auto text-text-secondary" />
            <div>
              <h3 className="font-bold text-base mb-1">No workouts recorded yet</h3>
              <p className="text-xs text-text-secondary">
                Save a workout list and finish a session to start building your personal history.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                startNewDraft("");
                navigate("/wizard");
              }}
              className="inline-flex items-center gap-2 bg-primary text-[var(--primary-fg)] px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm"
            >
              <Wand2 size={16} />
              <span>Start Workout Wizard</span>
            </button>
          </div>
        ) : (
          logs.map((log) => (
            <div
              key={log.log_id}
              className="bg-surface p-4 rounded-2xl border border-border shadow-sm flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <h3 className="font-bold text-base truncate">{log.list_name}</h3>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 bg-success/15 text-success rounded border border-success/30 uppercase">
                    <CheckCircle2 size={10} /> Completed
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
                  <span className="flex items-center gap-1.5">
                    <Calendar size={13} /> {formatDate(log.start_time)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock size={13} /> {formatDurationCompact((log.total_duration || 0) / 1000)}
                  </span>
                  {typeof log.completed_exercises === "number" &&
                    typeof log.total_exercises === "number" && (
                      <span className="flex items-center gap-1.5">
                        <Activity size={13} /> {log.completed_exercises}/{log.total_exercises} ex
                      </span>
                    )}
                </div>
              </div>
              <button
                type="button"
                aria-label={`Delete history entry for ${log.list_name}`}
                onClick={() =>
                  log.log_id && setLogToDelete({ id: log.log_id, name: log.list_name })
                }
                className="p-2 text-text-secondary hover:text-error hover:bg-error/10 rounded-xl transition-colors shrink-0"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))
        )}
      </div>

      <AnimatePresence>
        {logToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-log-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border text-center"
            >
              <h3 id="delete-log-title" className="text-xl font-bold mb-2">
                Delete History Entry?
              </h3>
              <p className="text-sm text-text-secondary mb-6">
                Remove this session for <strong className="text-text-primary">{logToDelete.name}</strong> from your history?
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setLogToDelete(null)}
                  className="flex-1 py-3 px-4 bg-background border border-border text-text-primary rounded-xl font-bold text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="flex-1 py-3 px-4 bg-error text-white rounded-xl font-bold text-sm"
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
