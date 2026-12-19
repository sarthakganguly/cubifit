import React, { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useUIStore, useAuthStore } from "../store";
import { Moon, Sun, Download, Upload, Database, Type, Palette, RotateCcw, ShieldOff, Settings2, Trash2, Fingerprint } from "lucide-react";
import { db, flushDatabase, mirrorToSQLite } from "../db";
import { cn } from "../lib/utils";
import { DEFAULT_THEME, COLOR_LABELS } from "../theme";
import MediaManager from "./MediaManager";
import { isBiometricAvailable, enableBiometric, disableBiometric, getBiometricEnabledUser } from "../lib/biometrics";
import { motion, AnimatePresence } from "motion/react";

export default function SettingsScreen() {
  const { t } = useTranslation();
  
  // Updated to specialized stores
  const { theme, toggleTheme, cardFontSize, setCardFontSize, customColors, setCustomColor, resetCustomColors, advancedMode, setAdvancedMode } = useUIStore();
  const { user, setPremium, logout } = useAuthStore();

  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [biometricError, setBiometricError] = useState("");

  useEffect(() => {
    async function checkBiometrics() {
      const available = await isBiometricAvailable();
      setBiometricSupported(available);
      const enabledUser = getBiometricEnabledUser();
      setBiometricEnabled(enabledUser === user?.username);
    }
    checkBiometrics();
  }, [user]);

  const handleBiometricToggle = async () => {
    if (biometricEnabled) {
      await disableBiometric();
      setBiometricEnabled(false);
    } else {
      setShowPasswordModal(true);
    }
  };

  const handleConfirmPassword = async () => {
    if (!user) return;
    setBiometricError("");
    try {
      await enableBiometric(user.username.trim().toLowerCase(), passwordInput);
      setBiometricEnabled(true);
      setShowPasswordModal(false);
      setPasswordInput("");
    } catch (err: any) {
      setBiometricError(err.message || "Failed to enable biometrics");
    }
  };

  const handleResetPremium = async () => {
    if (!user) return;
    try {
      const dbUser = await db.users.where("username").equals(user.username).first();
      if (dbUser) {
        await db.users.update(dbUser.id!, {
          is_premium: false,
          license_key: undefined,
        });
        const updated = await db.users.get(dbUser.id!);
        if (updated) {
          await mirrorToSQLite("users", updated);
        }
        setPremium(false);
        alert("Premium status reset!");
      }
    } catch (err) {
      console.error("Failed to reset premium", err);
    }
  };

  const handleExport = async () => {
    try {
      const logs = await db.workout_logs.toArray();
      const lists = await db.workout_lists.toArray();
      const listExercises = await db.workout_list_exercises.toArray();

      const data = {
        version: 1,
        exportDate: new Date().toISOString(),
        data: { workout_logs: logs, workout_lists: lists, workout_list_exercises: listExercises },
      };

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cubefit-backup-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      alert("Export failed.");
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const backup = JSON.parse(text);

      if (!backup || !backup.data) {
        alert("Invalid backup file format.");
        return;
      }

      const { workout_logs, workout_lists, workout_list_exercises } = backup.data;

      // Validate and sanitize workout_lists
      if (workout_lists && Array.isArray(workout_lists)) {
        const validLists = workout_lists.filter(
          (l) => l && typeof l.list_name === "string" && typeof l.created_at === "number"
        );
        if (validLists.length > 0) {
          await db.workout_lists.bulkPut(validLists);
          await mirrorToSQLite("workout_lists", validLists);
        }
      }

      // Validate and sanitize workout_list_exercises
      if (workout_list_exercises && Array.isArray(workout_list_exercises)) {
        const validListExs = workout_list_exercises.filter(
          (le) => le && typeof le.list_id === "number" && typeof le.exercise_id === "number" && typeof le.position === "number"
        );
        if (validListExs.length > 0) {
          await db.workout_list_exercises.bulkPut(validListExs);
          await mirrorToSQLite("workout_list_exercises", validListExs);
        }
      }

      // Validate and sanitize workout_logs
      if (workout_logs && Array.isArray(workout_logs)) {
        const validLogs = workout_logs.filter(
          (log) => log && typeof log.list_name === "string" && typeof log.start_time === "number" && typeof log.total_duration === "number"
        );
        if (validLogs.length > 0) {
          await db.workout_logs.bulkPut(validLogs);
          await mirrorToSQLite("workout_logs", validLogs);
        }
      }

      alert("Data imported successfully!");
    } catch (err) {
      console.error("Import failed", err);
      alert("Failed to import backup file. Ensure it is a valid Cubifit JSON export.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFlushDatabase = async () => {
    const confirm = window.confirm("Are you sure you want to flush the database? This will permanently delete all users, workout lists, and logs. This action cannot be undone.");
    if (!confirm) return;

    try {
      await flushDatabase();
      logout();
      window.location.reload();
    } catch (e) {
      alert("Failed to flush database.");
    }
  };

  return (
    <div className="flex flex-col h-full space-y-6">
      <h2 className="text-2xl font-bold">{t("app.settings")}</h2>

      <div className="bg-surface rounded-2xl border border-border overflow-hidden">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-4">Appearance</h3>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {theme === "dark" ? <Moon size={20} className="text-primary" /> : <Sun size={20} className="text-accent" />}
              <span className="font-medium">Theme</span>
            </div>
            <button onClick={toggleTheme} className="w-14 h-8 bg-border rounded-full relative transition-colors">
              <div className={cn("absolute top-1 left-1 w-6 h-6 bg-surface rounded-full shadow-sm transition-transform", theme === "dark" ? "translate-x-6" : "translate-x-0")}></div>
            </button>
          </div>

          <div className="flex items-center justify-between mt-6">
            <div className="flex items-center gap-3">
              <Type size={20} className="text-primary" />
              <span className="font-medium">Card Text Size</span>
            </div>
            <div className="flex bg-surface rounded-lg p-1 border border-border">
              {(["sm", "base", "lg"] as const).map((size) => (
                <button
                  key={size}
                  onClick={() => setCardFontSize(size)}
                  className={cn("px-3 py-1.5 rounded-md text-sm font-medium transition-colors", cardFontSize === size ? "bg-primary text-white" : "text-text-secondary hover:text-text-primary")}
                >
                  {size === "sm" ? "S" : size === "base" ? "M" : "L"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-4 border-b border-border">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-text-secondary uppercase tracking-wider flex items-center gap-2"><Palette size={16} /> Colors</h3>
            <button onClick={() => resetCustomColors(theme)} className="text-xs text-primary bg-primary/10 px-2 py-1 rounded-md">Reset</button>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {Object.entries(COLOR_LABELS).slice(0, 4).map(([key, label]) => {
              const value = customColors[theme]?.[key] || DEFAULT_THEME[theme][key as keyof typeof DEFAULT_THEME['light']];
              return (
                <div key={key} className="flex flex-col gap-1.5">
                  <label className="text-xs text-text-secondary">{label}</label>
                  <div className="flex items-center gap-2 bg-background p-1.5 rounded-lg border border-border">
                    <input type="color" value={value} onChange={(e) => setCustomColor(theme, key, e.target.value)} className="w-6 h-6 border-0 p-0 bg-transparent" />
                    <span className="text-[10px] font-mono uppercase">{value}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {biometricSupported && (
            <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Fingerprint size={20} className="text-primary" />
                <span className="font-medium">Biometric Login</span>
              </div>
              <button onClick={handleBiometricToggle} className="w-14 h-8 bg-border rounded-full relative transition-colors">
                <div className={cn("absolute top-1 left-1 w-6 h-6 bg-surface rounded-full shadow-sm transition-transform", biometricEnabled ? "translate-x-6 bg-primary" : "translate-x-0")}></div>
              </button>
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Settings2 size={20} className="text-primary" />
              <span className="font-medium">Advanced Mode</span>
            </div>
            <button onClick={() => setAdvancedMode(!advancedMode)} className="w-14 h-8 bg-border rounded-full relative transition-colors">
              <div className={cn("absolute top-1 left-1 w-6 h-6 bg-surface rounded-full shadow-sm transition-transform", advancedMode ? "translate-x-6 bg-primary" : "translate-x-0")}></div>
            </button>
          </div>
        </div>

        <div className="p-4">
          <h3 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-4">Data</h3>
          <div className="space-y-3">
            <button onClick={handleExport} className="w-full flex items-center gap-3 p-3 bg-background rounded-xl hover:bg-surface transition-colors border border-border">
              <Download size={20} className="text-text-secondary" /><span className="font-medium">Export Data</span>
            </button>
            <button onClick={() => fileInputRef.current?.click()} className="w-full flex items-center gap-3 p-3 bg-background rounded-xl hover:bg-surface transition-colors border border-border">
              <Upload size={20} className="text-text-secondary" /><span className="font-medium">Import Data</span>
            </button>
            <input type="file" ref={fileInputRef} accept=".json" onChange={handleImport} className="hidden" />
            <button onClick={handleFlushDatabase} className="w-full flex items-center gap-3 p-3 bg-error/5 rounded-xl hover:bg-error/10 transition-colors border border-error/10 text-error">
              <Trash2 size={20} /><span className="font-medium">Flush Database</span>
            </button>
            <button onClick={handleResetPremium} className="w-full flex items-center gap-3 p-3 bg-error/5 rounded-xl hover:bg-error/10 transition-colors border border-error/10 text-error">
              <ShieldOff size={20} /><span className="font-medium">Debug: Reset Premium</span>
            </button>
          </div>
          <p className="text-[10px] text-text-secondary mt-4 flex items-center gap-1">
            <Database size={12} /> Local-first: All data stays on this device.
          </p>
        </div>
      </div>
      {advancedMode && <MediaManager />}

      <AnimatePresence>
        {showPasswordModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border"
            >
              <h3 className="text-xl font-bold mb-2">Enable Biometrics</h3>
              <p className="text-sm text-text-secondary mb-4">Please confirm your account password to enable Face ID / Touch ID login on this device.</p>
              
              <input 
                type="password" 
                placeholder="Enter Password" 
                value={passwordInput} 
                onChange={(e) => setPasswordInput(e.target.value)} 
                className="w-full bg-background border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all mb-3 text-text-primary"
              />
              
              {biometricError && <p className="text-error text-xs mb-3">{biometricError}</p>}
              
              <div className="flex gap-3">
                <button 
                  onClick={() => { setShowPasswordModal(false); setPasswordInput(""); setBiometricError(""); }} 
                  className="flex-1 py-3 px-4 bg-surface text-text-primary rounded-xl font-bold hover:bg-border transition-colors border border-border"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleConfirmPassword} 
                  className="flex-1 py-3 px-4 bg-primary text-white rounded-xl font-bold hover:bg-primary/90 transition-colors shadow-lg"
                >
                  Confirm
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}