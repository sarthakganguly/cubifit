import React, { useState, useEffect, lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import { useUIStore, useWorkoutStore, useAuthStore } from "./store";
import { Home, List, Play, History, Settings, LogOut, Dumbbell } from "lucide-react";
import { cn } from "./lib/utils";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { verifyAndRecordActiveTimestamp } from "./db";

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
  const { user, logout } = useAuthStore();
  
  const navigate = useNavigate();
  const location = useLocation();
  const [clockTampered, setClockTampered] = useState(false);

  useEffect(() => {
    verifyAndRecordActiveTimestamp().then((valid) => {
      if (!valid) setClockTampered(true);
    });
  }, [location.pathname]);

  useEffect(() => {
    // Handle Android Back Button
    if (Capacitor.isNativePlatform()) {
      const backListener = CapApp.addListener("backButton", () => {
        if (location.pathname === "/") {
          CapApp.exitApp();
        } else if (location.pathname === "/workout") {
          window.dispatchEvent(new CustomEvent("cubifit:backbutton"));
        } else {
          navigate(-1);
        }
      });
      return () => {
        backListener.then(l => l.remove());
      };
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }

    const colorKeys = [
      "--bg-color", "--surface-color", "--primary-color", "--secondary-color",
      "--accent-color", "--cta-color", "--text-primary-color", "--text-secondary-color",
      "--border-color", "--success-color", "--warning-color", "--error-color",
      "--shadow-color", "--shadow-blur", "--shadow-intensity",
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
      <Suspense fallback={<div className="flex justify-center items-center min-h-screen"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>}>
        <PremiumLockoutScreen />
      </Suspense>
    );
  }

  // Hide global navigation and header during an active workout
  const isWorkoutActive = location.pathname === "/workout";

  return (
    <div className="min-h-screen bg-background text-text-primary flex flex-col font-sans transition-colors duration-200">
      {!isWorkoutActive && (
        <header className="bg-surface shadow-sm px-4 flex justify-between items-center sticky top-0 z-10 h-auto min-h-[4rem] pt-safe">
          <div className="flex items-center h-16 w-full relative">
            <div className="flex items-center">
              <button
                onClick={() => {
                  logout();
                  navigate("/");
                }}
                className="flex items-center gap-2 px-3 py-1.5 bg-error/10 text-error border border-error/20 rounded-lg hover:bg-error hover:text-white transition-all text-sm font-semibold shadow-sm active:scale-95"
              >
                <LogOut size={16} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
            <div className="flex items-center gap-2.5 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shadow-sm">
                <Dumbbell size={20} className="transform -rotate-45" />
              </div>
              <h1 className="text-xl font-bold text-primary">{t("app.title")}</h1>
            </div>
            <div className="w-10 flex justify-end ml-auto">
              {queue.length > 0 && (
                <button
                  onClick={() => navigate("/queue")}
                  className="relative p-2 text-text-secondary hover:text-primary transition-colors"
                >
                  <List size={24} />
                  <span className="absolute top-0 right-0 bg-error text-white text-xs rounded-full h-5 w-5 flex items-center justify-center transform translate-x-1/4 -translate-y-1/4">
                    {queue.length}
                  </span>
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      <main className="flex-1 overflow-y-auto p-4 max-w-3xl mx-auto w-full flex flex-col px-safe">
        <Suspense fallback={<div className="flex justify-center p-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>}>
          <Routes>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/library" element={<SelectionScreen />} />
            <Route path="/wizard" element={<WizardScreen />} />
            <Route path="/queue" element={<QueueScreen />} />
            <Route path="/workout" element={<WorkoutScreen />} />
            <Route path="/history" element={<HistoryScreen />} />
            <Route path="/settings" element={<SettingsScreen />} />
            
            {/* Fallback route: redirects any unknown URL back to Home */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>

      {!isWorkoutActive && (
        <nav className="bg-surface border-t border-border flex justify-around p-3 pb-6 sticky bottom-0 z-10 pb-safe">
          <NavItem
            icon={<Home />}
            label="Home"
            active={location.pathname === "/"}
            onClick={() => navigate("/")}
          />
          <NavItem
            icon={<History />}
            label="History"
            active={location.pathname === "/history"}
            onClick={() => navigate("/history")}
          />
          <NavItem
            icon={<Settings />}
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
      onClick={onClick}
      className={cn(
        "flex flex-col items-center justify-center w-16 h-12 transition-colors",
        active ? "text-primary" : "text-text-secondary hover:text-text-primary",
      )}
    >
      {icon}
      <span className="text-[10px] mt-1 font-medium">{label}</span>
    </button>
  );
}