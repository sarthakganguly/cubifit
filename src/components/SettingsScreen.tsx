import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useUIStore, useAuthStore } from "../store";
import {
  Moon,
  Sun,
  Download,
  Upload,
  Database,
  Type,
  Palette,
  ShieldOff,
  Settings2,
  Trash2,
  Fingerprint,
  LogOut,
  Volume2,
  VolumeX,
  Timer,
  User,
} from "lucide-react";
import { db, flushDatabase, mirrorToSQLite } from "../db";
import { cn } from "../lib/utils";
import { DEFAULT_THEME, COLOR_LABELS, getContrastRatio } from "../theme";
import MediaManager from "./MediaManager";
import {
  isBiometricAvailable,
  enableBiometric,
  disableBiometric,
  getBiometricEnabledUser,
} from "../lib/biometrics";
import { exportBackup, importBackupData } from "../lib/backup";
import { motion, AnimatePresence } from "motion/react";
import { Toast, ToastMessage } from "./Toast";

const EDITABLE_COLOR_KEYS = [
  "--bg-color",
  "--surface-color",
  "--primary-color",
  "--text-primary-color",
] as const;

export default function SettingsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const {
    theme,
    toggleTheme,
    cardFontSize,
    setCardFontSize,
    customColors,
    setCustomColor,
    resetCustomColors,
    advancedMode,
    setAdvancedMode,
    soundEnabled,
    setSoundEnabled,
    transitionBufferSec,
    setTransitionBufferSec,
  } = useUIStore();
  const { user, setPremium, logout } = useAuthStore();

  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showFlushConfirm, setShowFlushConfirm] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [biometricError, setBiometricError] = useState("");
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (text: string, variant: ToastMessage["variant"] = "info") => {
    setToast({ id: Date.now(), text, variant });
  };

  useEffect(() => {
    async function checkBiometrics() {
      const available = await isBiometricAvailable();
      setBiometricSupported(available);
      const enabledUser = getBiometricEnabledUser();
      setBiometricEnabled(enabledUser === user?.username);
    }
    checkBiometrics();
  }, [user]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowPasswordModal(false);
        setShowLogoutConfirm(false);
        setShowFlushConfirm(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleBiometricToggle = async () => {
    if (biometricEnabled) {
      await disableBiometric();
      setBiometricEnabled(false);
      showToast("Biometric login disabled.", "info");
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
      showToast("Biometric login enabled!", "success");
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
        showToast("Premium status reset.", "info");
      }
    } catch (err) {
      console.error("Failed to reset premium", err);
    }
  };

  const handleExport = async () => {
    if (!user?.id) return;
    try {
      const result = await exportBackup(user.id);
      if (result.isNative && result.path) {
        showToast(`Backup saved to Documents: ${result.filename}`, "success");
      } else {
        showToast(`Backup downloaded: ${result.filename}`, "success");
      }
    } catch (e: any) {
      console.error("Export failed", e);
      showToast("Export failed: " + (e.message || "Unknown error"), "error");
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;

    try {
      const text = await file.text();
      const stats = await importBackupData(text, user.id);
      showToast(`Imported ${stats.listsImported} workouts & ${stats.logsImported} logs.`, "success");
    } catch (err: any) {
      console.error("Import failed", err);
      showToast(err.message || "Failed to import backup file.", "error");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFlushConfirmed = async () => {
    try {
      await flushDatabase();
      logout();
      window.location.reload();
    } catch {
      showToast("Failed to flush database.", "error");
    }
  };

  const currentText =
    customColors[theme]?.["--text-primary-color"] || DEFAULT_THEME[theme]["--text-primary-color"];
  const currentBg =
    customColors[theme]?.["--bg-color"] || DEFAULT_THEME[theme]["--bg-color"];
  const currentSurface =
    customColors[theme]?.["--surface-color"] || DEFAULT_THEME[theme]["--surface-color"];
  const bgContrast = getContrastRatio(currentText, currentBg);
  const surfaceContrast = getContrastRatio(currentText, currentSurface);
  const minContrast = Math.min(bgContrast, surfaceContrast);

  return (
    <div className="flex flex-col h-full space-y-5 pb-6">
      <h2 className="text-2xl font-bold">{t("app.settings")}</h2>

      {/* Account Card */}
      {user && (
        <div className="bg-surface rounded-2xl border border-border p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
              <User size={20} />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-sm truncate">{user.username}</p>
              <p className="text-[11px] text-text-secondary">Personal local account</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowLogoutConfirm(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-error/10 border border-error/25 text-error text-xs font-bold hover:bg-error hover:text-white transition-colors shrink-0"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      )}

      <div className="bg-surface rounded-2xl border border-border overflow-hidden">
        {/* Workout Execution Settings */}
        <div className="p-4 border-b border-border space-y-5">
          <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Workout</h3>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {soundEnabled ? (
                <Volume2 size={20} className="text-primary" />
              ) : (
                <VolumeX size={20} className="text-text-secondary" />
              )}
              <div>
                <span className="font-medium text-sm block">Interval Audio Chimes</span>
                <span className="text-[11px] text-text-secondary">Play chime on web when a timer finishes</span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              aria-label="Interval audio chimes"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={cn(
                "w-14 h-8 rounded-full relative transition-colors border",
                soundEnabled ? "bg-primary border-primary" : "bg-background border-border",
              )}
            >
              <div
                className={cn(
                  "absolute top-1 left-1 w-5.5 h-5.5 bg-surface rounded-full shadow-sm transition-transform",
                  soundEnabled ? "translate-x-6" : "translate-x-0",
                )}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Timer size={20} className="text-primary" />
              <div>
                <span className="font-medium text-sm block">Get Ready Buffer</span>
                <span className="text-[11px] text-text-secondary">Countdown between exercises</span>
              </div>
            </div>
            <div className="flex bg-background rounded-lg p-1 border border-border">
              {[0, 3, 5, 10].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setTransitionBufferSec(sec)}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-bold transition-colors",
                    transitionBufferSec === sec
                      ? "bg-primary text-[var(--primary-fg)]"
                      : "text-text-secondary hover:text-text-primary",
                  )}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Appearance */}
        <div className="p-4 border-b border-border space-y-5">
          <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Appearance</h3>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {theme === "dark" ? (
                <Moon size={20} className="text-primary" />
              ) : (
                <Sun size={20} className="text-accent" />
              )}
              <span className="font-medium text-sm">Dark Mode</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={theme === "dark"}
              aria-label="Dark mode"
              onClick={toggleTheme}
              className={cn(
                "w-14 h-8 rounded-full relative transition-colors border",
                theme === "dark" ? "bg-primary border-primary" : "bg-background border-border",
              )}
            >
              <div
                className={cn(
                  "absolute top-1 left-1 w-5.5 h-5.5 bg-surface rounded-full shadow-sm transition-transform",
                  theme === "dark" ? "translate-x-6" : "translate-x-0",
                )}
              />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Type size={20} className="text-primary" />
              <span className="font-medium text-sm">Card Text Size</span>
            </div>
            <div className="flex bg-background rounded-lg p-1 border border-border">
              {(["sm", "base", "lg"] as const).map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setCardFontSize(size)}
                  className={cn(
                    "px-3 py-1 rounded-md text-xs font-bold transition-colors",
                    cardFontSize === size
                      ? "bg-primary text-[var(--primary-fg)]"
                      : "text-text-secondary hover:text-text-primary",
                  )}
                >
                  {size === "sm" ? "S" : size === "base" ? "M" : "L"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Colors */}
        <div className="p-4 border-b border-border">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider flex items-center gap-2">
              <Palette size={15} /> Colors
            </h3>
            <button
              type="button"
              onClick={() => {
                resetCustomColors(theme);
                showToast("Theme colors reset to default.", "info");
              }}
              className="text-xs font-bold px-3 py-1 rounded-lg bg-[#0F172A] text-white border border-white/20 hover:opacity-90 transition-opacity shadow-sm"
            >
              Reset
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {EDITABLE_COLOR_KEYS.map((key) => {
              const value =
                customColors[theme]?.[key] || DEFAULT_THEME[theme][key];
              const label = COLOR_LABELS[key] || key;
              return (
                <div key={key} className="flex flex-col gap-1.5">
                  <label htmlFor={`color-${key}`} className="text-xs text-text-secondary">
                    {label}
                  </label>
                  <div className="flex items-center gap-2 bg-background p-1.5 rounded-lg border border-border">
                    <input
                      id={`color-${key}`}
                      type="color"
                      value={value}
                      onChange={(e) => setCustomColor(theme, key, e.target.value)}
                      className="w-6 h-6 border-0 p-0 bg-transparent cursor-pointer"
                    />
                    <span className="text-[11px] font-mono uppercase">{value}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {minContrast < 4.5 && (
            <div
              role="alert"
              className="mt-3 p-2.5 rounded-lg bg-warning/15 border border-warning/30 text-warning text-xs font-medium"
            >
              Low Contrast ({minContrast}:1): Text/background combination is below WCAG AA (4.5:1). Tap Reset to restore defaults.
            </div>
          )}

          {biometricSupported && (
            <div className="mt-5 pt-4 border-t border-border flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Fingerprint size={20} className="text-primary" />
                <span className="font-medium text-sm">Biometric Login</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={biometricEnabled}
                aria-label="Biometric login"
                onClick={handleBiometricToggle}
                className={cn(
                  "w-14 h-8 rounded-full relative transition-colors border",
                  biometricEnabled ? "bg-primary border-primary" : "bg-background border-border",
                )}
              >
                <div
                  className={cn(
                    "absolute top-1 left-1 w-5.5 h-5.5 bg-surface rounded-full shadow-sm transition-transform",
                    biometricEnabled ? "translate-x-6" : "translate-x-0",
                  )}
                />
              </button>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-border flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Settings2 size={20} className="text-primary" />
              <span className="font-medium text-sm">Advanced Media Manager</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={advancedMode}
              aria-label="Advanced media manager"
              onClick={() => setAdvancedMode(!advancedMode)}
              className={cn(
                "w-14 h-8 rounded-full relative transition-colors border",
                advancedMode ? "bg-primary border-primary" : "bg-background border-border",
              )}
            >
              <div
                className={cn(
                  "absolute top-1 left-1 w-5.5 h-5.5 bg-surface rounded-full shadow-sm transition-transform",
                  advancedMode ? "translate-x-6" : "translate-x-0",
                )}
              />
            </button>
          </div>
        </div>

        {/* Data */}
        <div className="p-4">
          <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-3">
            My Data Backup
          </h3>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="w-full flex items-center gap-3 p-3 bg-background rounded-xl hover:bg-border/30 transition-colors border border-border text-sm"
            >
              <Download size={18} className="text-text-secondary" />
              <span className="font-medium">Export My Data</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center gap-3 p-3 bg-background rounded-xl hover:bg-border/30 transition-colors border border-border text-sm"
            >
              <Upload size={18} className="text-text-secondary" />
              <span className="font-medium">Import Data into My Account</span>
            </button>
            <input type="file" ref={fileInputRef} accept=".json" onChange={handleImport} className="hidden" />
            <button
              type="button"
              onClick={() => setShowFlushConfirm(true)}
              className="w-full flex items-center gap-3 p-3 bg-error/10 rounded-xl hover:bg-error/15 transition-colors border border-error/25 text-error text-sm"
            >
              <Trash2 size={18} />
              <span className="font-medium">Flush Entire Device Database</span>
            </button>
            {import.meta.env.DEV && (
              <button
                type="button"
                onClick={handleResetPremium}
                className="w-full flex items-center gap-3 p-3 bg-error/10 rounded-xl hover:bg-error/15 transition-colors border border-error/25 text-error text-sm"
              >
                <ShieldOff size={18} />
                <span className="font-medium">Debug: Reset Premium</span>
              </button>
            )}
          </div>
          <p className="text-[11px] text-text-secondary mt-3 flex items-center gap-1.5">
            <Database size={12} /> Local-first: Lists and history are strictly private to your account on this device.
          </p>
        </div>
      </div>

      {advancedMode && <MediaManager />}

      {/* Biometric Password Modal */}
      <AnimatePresence>
        {showPasswordModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="biometric-modal-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border"
            >
              <h3 id="biometric-modal-title" className="text-xl font-bold mb-2">
                Enable Biometrics
              </h3>
              <p className="text-sm text-text-secondary mb-4">
                Confirm your password to enable Face ID / Fingerprint login for this account.
              </p>
              <label htmlFor="biometric-password" className="sr-only">Password</label>
              <input
                id="biometric-password"
                type="password"
                placeholder="Enter Password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full bg-background border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all mb-3 text-text-primary"
              />
              {biometricError && (
                <p role="alert" className="text-error text-xs mb-3 font-medium">
                  {biometricError}
                </p>
              )}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordModal(false);
                    setPasswordInput("");
                    setBiometricError("");
                  }}
                  className="flex-1 py-3 px-4 bg-background text-text-primary rounded-xl font-bold border border-border text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPassword}
                  className="flex-1 py-3 px-4 bg-primary text-[var(--primary-fg)] rounded-xl font-bold shadow-lg text-sm"
                >
                  Confirm
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Sign Out Confirm Modal */}
      <AnimatePresence>
        {showLogoutConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="logout-modal-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border text-center"
            >
              <h3 id="logout-modal-title" className="text-xl font-bold mb-2">
                Sign Out?
              </h3>
              <p className="text-sm text-text-secondary mb-6">
                Your saved lists and history remain safely stored under{" "}
                <strong className="text-text-primary">{user?.username}</strong>.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 py-3 px-4 bg-background border border-border text-text-primary rounded-xl font-bold text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLogoutConfirm(false);
                    logout();
                    navigate("/");
                  }}
                  className="flex-1 py-3 px-4 bg-error text-white rounded-xl font-bold text-sm"
                >
                  Sign Out
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Flush Database Confirm Modal */}
      <AnimatePresence>
        {showFlushConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="flush-modal-title"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-border text-center"
            >
              <h3 id="flush-modal-title" className="text-xl font-bold mb-2">
                Flush Device Database?
              </h3>
              <p className="text-sm text-text-secondary mb-6">
                This permanently deletes ALL local accounts, workout lists, and logs on this device. This cannot be undone.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowFlushConfirm(false)}
                  className="flex-1 py-3 px-4 bg-background border border-border text-text-primary rounded-xl font-bold text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleFlushConfirmed}
                  className="flex-1 py-3 px-4 bg-error text-white rounded-xl font-bold text-sm"
                >
                  Flush All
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
