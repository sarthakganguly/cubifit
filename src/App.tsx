import React, { useState, useEffect, lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import { useUIStore, useWorkoutStore, useAuthStore } from "./store";
import { Home, List, History, Settings, ArrowLeft, Dumbbell } from "lucide-react";
import { cn } from "./lib/utils";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { db, verifyAndRecordActiveTimestamp } from "./db";

import SelectionScreen from "./components/SelectionScreen";
import QueueScreen from "./components/QueueScreen";
import WorkoutScreen from "./components/WorkoutScreen";
import HomeScreen from "./components/HomeScreen";
import AuthScreen from "./components/AuthScreen";

// Code splitting: dynamically import secondary routes to reduce initial bundle size
const WizardScreen = lazy(() => import("./components/WizardScreen"));
const HistoryScreen = lazy(() => import("./components/HistoryScreen"));
const SettingsScreen = lazy(() => import("./components/SettingsScreen"));
const PremiumLockoutScreen = lazy(() => import("./components/PremiumLockoutScreen"));

const TRIAL_DAYS = 7;
// v1.0 Release Policy: Trial lockout is deferred until v1.1
export const ENABLE_TRIAL_LOCKOUT = false;

export function checkTrialExpired(
  user: { isPremium: boolean; trialStartDate: number } | null,
  clockTampered = false,
  currentTime = Date.now(),
  enableLockout = ENABLE_TRIAL_LOCKOUT
): boolean {
  if (!enableLockout || !user) return false;
  if (user.isPremium) return false;
  if (clockTampered) return true;
  const trialEnd = user.trialStartDate + TRIAL_DAYS * 24 * 60 * 60 * 1000;
  return currentTime > trialEnd;
}

export default function App() {
  const { t } = useTranslation();
  const { theme, customColors } = useUIStore();
  const { queue } = useWorkoutStore();
  const { user, setUser, logout } = useAuthStore();

  const navigate = useNavigate();
  const location = useLocation();
  const [clockTampered, setClockTampered] = useState(false);

  // Hydrate numeric user.id for sessions persisted before v5 user scoping
  useEffect(() => {
    if (!user) return;
    if (typeof user.id === "number" && user.id > 0) return;

    let cancelled = false;
    db.users
      .where("username")
      .equals(user.username.trim().toLowerCase())
      .first()
      .then((record) => {
        if (cancelled) return;
        if (record && typeof record.id === "number") {
          setUser({
            id: record.id,
            username: record.username,
            isPremium: record.is_premium,
            trialStartDate: record.created_at,
          });
        } else {
          logout();
        }
      })
      .catch(() => {
        if (!cancelled) logout();
      });

    return () => {
      cancelled = true;
    };
  }, [user, setUser, logout]);

  useEffect(() => {
    verifyAndRecordActiveTimestamp().then((valid) => {
      if (!valid) setClockTampered(true);
    });
  }, [location.pathname]);

  useEffect(() => {
    // Handle Android Back Button cleanly across Auth, Wizard, Workout, and main routes
    if (Capacitor.isNativePlatform()) {
      const backListener = CapApp.addListener("backButton", () => {
        if (!user) {
          window.dispatchEvent(new CustomEvent("cubifit:authback"));
          return;
        }
        if (location.pathname === "/") {
          CapApp.exitApp();
        } else if (location.pathname === "/workout" || location.pathname === "/wizard") {
          window.dispatchEvent(new CustomEvent("cubifit:backbutton"));
        } else {
          navigate(-1);
        }
      });
      return () => {
        backListener.then((l) => l.remove());
      };
    }
  }, [user, location.pathname, navigate]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }

    const colorKeys = [
      "--bg-color",
      "--surface-color",
      "--primary-color",
      "--primary-fg",
      "--secondary-color",
      "--accent-color",
      "--cta-color",
      "--text-primary-color",
      "--text-secondary-color",
      "--border-color",
      "--success-color",
      "--warning-color",
      "--error-color",
      "--shadow-color",
      "--shadow-blur",
      "--shadow-intensity",
    ];
    colorKeys.forEach((key) => root.style.removeProperty(key));

    const currentCustomColors = customColors[theme];
    if (currentCustomColors) {
      Object.entries(currentCustomColors).forEach(([key, value]) => {
        root.style.setProperty(key, value);
      });
    }
  }, [theme, customColors]);

  if (!user) {
    return <AuthScreen />;
  }

  const isTrialExpired = () => checkTrialExpired(user, clockTampered);

  if (isTrialExpired()) {
    return (
      <Suspense
        fallback={
          <div className="flex justify-center items-center min-h-dvh">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        }
      >
        <PremiumLockoutScreen />
      </Suspense>
    );
  }

  const isWorkoutActive = location.pathname === "/workout";
  const showBackArrow =
    location.pathname === "/queue" ||
    location.pathname === "/library" ||
    location.pathname === "/wizard";

  return (
    <div className="min-h-dvh bg-background text-text-primary flex flex-col font-sans transition-colors duration-200">
      {!isWorkoutActive && (
        <header className="bg-surface border-b border-border/70 px-4 flex justify-between items-center sticky top-0 z-10 min-h-[4rem] pt-[env(safe-area-inset-top)]">
          <div className="flex items-center h-14 w-full relative">
            <div className="w-10 flex items-center">
              {showBackArrow && (
                <button
                  type="button"
                  aria-label="Go back"
                  onClick={() => navigate("/")}
                  className="p-2 text-text-secondary hover:text-primary hover:bg-background rounded-xl transition-colors"
                >
                  <ArrowLeft size={20} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="w-8 h-8 rounded-xl bg-primary/15 text-primary flex items-center justify-center border border-primary/25 shadow-sm">
                <Dumbbell size={18} className="transform -rotate-45" />
              </div>
              <h1 className="text-lg font-bold text-primary">{t("app.title")}</h1>
            </div>

            <div className="w-10 flex justify-end ml-auto">
              {queue.length > 0 && (
                <button
                  type="button"
                  aria-label={`Open workout queue (${queue.length} exercises)`}
                  onClick={() => navigate("/queue")}
                  className="relative p-2 text-text-secondary hover:text-primary transition-colors"
                >
                  <List size={22} />
                  <span className="absolute top-0 right-0 bg-primary text-[var(--primary-fg)] text-[10px] font-bold rounded-full h-5 w-5 flex items-center justify-center transform translate-x-1/4 -translate-y-1/4 shadow-sm">
                    {queue.length}
                  </span>
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      <main
        className={cn(
          "flex-1 overflow-y-auto w-full flex flex-col",
          isWorkoutActive ? "p-0" : "p-4 px-safe max-w-3xl mx-auto",
        )}
      >
        <Suspense
          fallback={
            <div className="flex justify-center p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/library" element={<SelectionScreen />} />
            <Route path="/wizard" element={<WizardScreen />} />
            <Route path="/queue" element={<QueueScreen />} />
            <Route path="/workout" element={<WorkoutScreen />} />
            <Route path="/history" element={<HistoryScreen />} />
            <Route path="/settings" element={<SettingsScreen />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>

      {!isWorkoutActive && (
        <nav
          aria-label="Main navigation"
          className="bg-surface border-t border-border flex justify-around pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sticky bottom-0 z-10"
        >
          <NavItem
            icon={<Home size={20} />}
            label="Home"
            active={location.pathname === "/"}
            onClick={() => navigate("/")}
          />
          <NavItem
            icon={<History size={20} />}
            label="History"
            active={location.pathname === "/history"}
            onClick={() => navigate("/history")}
          />
          <NavItem
            icon={<Settings size={20} />}
            label="Settings"
            active={location.pathname === "/settings"}
            onClick={() => navigate("/settings")}
          />
        </nav>
      )}
    </div>
  );
}

function NavItem({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-col items-center justify-center w-20 h-12 rounded-xl transition-colors",
        active ? "text-primary bg-primary/10" : "text-text-secondary hover:text-text-primary",
      )}
    >
      {icon}
      <span className="text-[10px] mt-1 font-semibold">{label}</span>
    </button>
  );
}
