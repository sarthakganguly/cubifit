import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Exercise } from "./db";

export interface QueueItem {
  id: string;
  exercise: Exercise;
}

// --- UI STORE ---
interface UIState {
  theme: "light" | "dark";
  toggleTheme: () => void;
  customColors: { light: Record<string, string>; dark: Record<string, string> };
  setCustomColor: (theme: "light" | "dark", key: string, value: string) => void;
  resetCustomColors: (theme: "light" | "dark") => void;
  cardFontSize: "sm" | "base" | "lg";
  setCardFontSize: (size: "sm" | "base" | "lg") => void;
  advancedMode: boolean;
  setAdvancedMode: (mode: boolean) => void;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  transitionBufferSec: number;
  setTransitionBufferSec: (sec: number) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      theme: "light",
      toggleTheme: () => set((state) => ({ theme: state.theme === "light" ? "dark" : "light" })),
      customColors: { light: {}, dark: {} },
      setCustomColor: (theme, key, value) =>
        set((state) => ({
          customColors: { ...state.customColors, [theme]: { ...state.customColors[theme], [key]: value } },
        })),
      resetCustomColors: (theme) => set((state) => ({ customColors: { ...state.customColors, [theme]: {} } })),
      cardFontSize: "base",
      setCardFontSize: (size) => set({ cardFontSize: size }),
      advancedMode: false,
      setAdvancedMode: (mode) => set({ advancedMode: mode }),
      soundEnabled: true,
      setSoundEnabled: (enabled) => set({ soundEnabled: enabled }),
      transitionBufferSec: 5,
      setTransitionBufferSec: (sec) => set({ transitionBufferSec: Math.max(0, Math.min(30, sec)) }),
    }),
    { name: "cubifit-ui-storage" }
  )
);

// Helper to generate resilient queue item IDs
const generateQueueItemId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
};

export interface QueueSaveStateSnapshot {
  queue: QueueItem[];
  draftName: string;
  activeListId: number | null;
  savedListName: string;
  savedExerciseIds: number[];
}

/**
 * Returns true if the current workout queue has never been saved to a user list
 * or has been modified (name or ordered exercise IDs) since it was last saved/loaded.
 */
export function isQueueUnsavedOrDirty(state: QueueSaveStateSnapshot): boolean {
  if (state.queue.length === 0) return true;
  if (state.activeListId === null) return true;

  const trimmedDraft = state.draftName.trim().toLowerCase();
  const trimmedSaved = state.savedListName.trim().toLowerCase();
  if (trimmedDraft !== trimmedSaved) return true;

  const currentIds = state.queue.map((q) => q.exercise.exercise_id);
  if (currentIds.length !== state.savedExerciseIds.length) return true;

  for (let i = 0; i < currentIds.length; i++) {
    if (currentIds[i] !== state.savedExerciseIds[i]) return true;
  }

  return false;
}

// --- WORKOUT STORE ---
interface WorkoutState extends QueueSaveStateSnapshot {
  addToQueue: (exercise: Exercise) => void;
  removeFromQueue: (id: string) => void;
  removeExerciseFromQueue: (exerciseId: number) => void;
  reorderQueue: (newQueue: QueueItem[]) => void;
  clearQueue: () => void;
  setDraftName: (name: string) => void;
  loadSavedList: (listId: number, listName: string, exercises: Exercise[]) => void;
  startNewDraft: (name: string, exercises?: Exercise[]) => void;
  markListSaved: (listId: number, listName: string, exercises: Exercise[]) => void;
}

export const useWorkoutStore = create<WorkoutState>()(
  persist(
    (set) => ({
      queue: [],
      draftName: "",
      activeListId: null,
      savedListName: "",
      savedExerciseIds: [],
      addToQueue: (exercise) =>
        set((state) => ({
          queue: [...state.queue, { id: generateQueueItemId(), exercise }],
        })),
      removeFromQueue: (id) =>
        set((state) => ({ queue: state.queue.filter((q) => q.id !== id) })),
      removeExerciseFromQueue: (exerciseId) =>
        set((state) => {
          // Remove only the last matching instance so intentional duplicates are preserved
          const idx = [...state.queue].reverse().findIndex((q) => q.exercise.exercise_id === exerciseId);
          if (idx === -1) return state;
          const actualIdx = state.queue.length - 1 - idx;
          return {
            queue: state.queue.filter((_, i) => i !== actualIdx),
          };
        }),
      reorderQueue: (newQueue) => set({ queue: newQueue }),
      clearQueue: () =>
        set({
          queue: [],
          draftName: "",
          activeListId: null,
          savedListName: "",
          savedExerciseIds: [],
        }),
      setDraftName: (name) => set({ draftName: name }),
      loadSavedList: (listId, listName, exercises) =>
        set({
          queue: exercises.map((exercise) => ({ id: generateQueueItemId(), exercise })),
          draftName: listName,
          activeListId: listId,
          savedListName: listName,
          savedExerciseIds: exercises.map((e) => e.exercise_id),
        }),
      startNewDraft: (name, exercises = []) =>
        set({
          queue: exercises.map((exercise) => ({ id: generateQueueItemId(), exercise })),
          draftName: name,
          activeListId: null,
          savedListName: "",
          savedExerciseIds: [],
        }),
      markListSaved: (listId, listName, exercises) =>
        set({
          draftName: listName,
          activeListId: listId,
          savedListName: listName,
          savedExerciseIds: exercises.map((e) => e.exercise_id),
        }),
    }),
    {
      name: "cubifit-workout-storage",
      partialize: (state) => ({
        queue: state.queue,
        draftName: state.draftName,
        activeListId: state.activeListId,
        savedListName: state.savedListName,
        savedExerciseIds: state.savedExerciseIds,
      }),
    }
  )
);

// --- AUTH STORE ---
export interface AuthUser {
  id: number;
  username: string;
  isPremium: boolean;
  trialStartDate: number;
}

interface AuthState {
  user: AuthUser | null;
  setUser: (user: AuthUser | null) => void;
  setPremium: (isPremium: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      setUser: (user) => set({ user }),
      setPremium: (isPremium) =>
        set((state) => ({ user: state.user ? { ...state.user, isPremium } : null })),
      logout: () => {
        set({ user: null });
        useWorkoutStore.getState().clearQueue();
      },
    }),
    { name: "cubifit-auth-storage" }
  )
);
