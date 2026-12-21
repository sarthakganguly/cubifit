import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useAuthStore, useUIStore } from "../store";
import { db, mirrorToSQLite } from "../db";
import { seedStarterRoutinesForUser } from "../lib/workoutLists";
import {
  Lock,
  User,
  Key,
  Eye,
  EyeOff,
  Fingerprint,
  Copy,
  Check,
  Dumbbell,
  Sun,
  Moon,
  ArrowRight,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { hashPassword, verifyPassword, hashPasskey, verifyPasskey } from "../lib/utils";
import { getBiometricEnabledUser, authenticateBiometric, disableBiometric } from "../lib/biometrics";
import { Capacitor } from "@capacitor/core";

type AuthMode = "signin" | "signup" | "passkey" | "forgot" | "reset";

export default function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passkey, setPasskey] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [generatedPasskey, setGeneratedPasskey] = useState("");
  const [copiedPasskey, setCopiedPasskey] = useState(false);
  const [passkeyConfirmed, setPasskeyConfirmed] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<number | null>(null);

  const [biometricUser, setBiometricUser] = useState<string | null>(null);
  const [isVerifyingBiometric, setIsVerifyingBiometric] = useState(false);
  const biometricAutoAttemptedRef = useRef(false);

  const { setUser } = useAuthStore();
  const { theme, toggleTheme } = useUIStore();

  // Default first-time devices with 0 local accounts straight to Sign Up
  useEffect(() => {
    let cancelled = false;
    db.users
      .count()
      .then((count) => {
        if (!cancelled && count === 0) {
          setMode("signup");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Android hardware back button handling within Auth modes
  useEffect(() => {
    const onAuthBack = () => {
      if (mode === "forgot" || mode === "reset" || mode === "signup") {
        setMode("signin");
        setError("");
      }
    };
    window.addEventListener("cubifit:authback", onAuthBack);
    return () => window.removeEventListener("cubifit:authback", onAuthBack);
  }, [mode]);

  // Auto-trigger native biometric login ONCE on initial mount
  useEffect(() => {
    const storedUser = getBiometricEnabledUser();
    setBiometricUser(storedUser);
    if (storedUser && Capacitor.isNativePlatform() && !biometricAutoAttemptedRef.current) {
      biometricAutoAttemptedRef.current = true;
      const timer = setTimeout(() => {
        handleBiometricLogin(storedUser);
      }, 450);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleVerifyPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername) return setError("Please enter a username.");
    setIsSubmitting(true);
    try {
      const userRecord = await db.users.where("username").equals(cleanUsername).first();
      if (userRecord && (await verifyPasskey(passkey, userRecord.passkey))) {
        setMode("reset");
      } else {
        setError("Invalid username or secret passkey");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    if (newPassword !== confirmNewPassword) return setError("Passwords do not match");
    if (newPassword.length < 6) return setError("Password must be at least 6 characters");
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername) return setError("Username is required");

    setIsSubmitting(true);
    try {
      const userRecord = await db.users.where("username").equals(cleanUsername).first();
      if (userRecord) {
        const hashedPassword = await hashPassword(newPassword);
        await db.users.update(userRecord.id!, { password: hashedPassword });

        if (Capacitor.isNativePlatform()) {
          const updated = await db.users.get(userRecord.id!);
          if (updated) {
            await mirrorToSQLite("users", updated);
          }
        }

        // Invalidate stale biometric credentials in Keystore/Keychain
        await disableBiometric();
        setBiometricUser(null);

        setNotice("Password updated successfully. Please sign in with your new password.");
        setMode("signin");
        setPassword("");
        setNewPassword("");
        setConfirmNewPassword("");
        setPasskey("");
      } else {
        setError("User not found");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Password reset failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBiometricLogin = async (targetUser: string) => {
    setIsVerifyingBiometric(true);
    setError("");
    try {
      const result = await authenticateBiometric();
      if (result && result.username === targetUser) {
        const userRecord = await db.users.where("username").equals(result.username).first();
        if (!userRecord || typeof userRecord.id !== "number") {
          setError("User not found in local database.");
          return;
        }
        if (!result.password || !(await verifyPassword(result.password, userRecord.password))) {
          await disableBiometric();
          setBiometricUser(null);
          setError("Saved biometric credentials expired. Please sign in with your password.");
          return;
        }
        setUser({
          id: userRecord.id,
          username: userRecord.username,
          isPremium: userRecord.is_premium,
          trialStartDate: userRecord.created_at,
        });
      }
    } catch (err) {
      console.error("Biometric authentication failed:", err);
      setError("Biometric login failed.");
    } finally {
      setIsVerifyingBiometric(false);
    }
  };

  const generatePasskey = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const randomBytes = new Uint8Array(16);
    crypto.getRandomValues(randomBytes);
    return Array.from(randomBytes, (b) => chars[b % chars.length]).join("");
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername) return setError("Please enter a valid username.");

    setIsSubmitting(true);
    try {
      const userRecord = await db.users.where("username").equals(cleanUsername).first();
      if (userRecord && typeof userRecord.id === "number" && (await verifyPassword(password, userRecord.password))) {
        setUser({
          id: userRecord.id,
          username: userRecord.username,
          isPremium: userRecord.is_premium,
          trialStartDate: userRecord.created_at,
        });
      } else {
        setError("Invalid username or password");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sign in error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername) return setError("Please enter a valid username (cannot be blank).");
    if (cleanUsername.length < 2) return setError("Username must be at least 2 characters.");
    if (password !== confirmPassword) return setError("Passwords do not match");
    if (password.length < 6) return setError("Password must be at least 6 characters");

    setIsSubmitting(true);
    try {
      const existing = await db.users.where("username").equals(cleanUsername).first();
      if (existing) return setError("That username is already taken on this device.");

      const hashedPassword = await hashPassword(password);
      const newPasskey = generatePasskey();
      const hashedPasskey = await hashPasskey(newPasskey);
      const newUserId = (await db.users.add({
        username: cleanUsername,
        password: hashedPassword,
        passkey: hashedPasskey,
        created_at: Date.now(),
        is_premium: false,
      })) as number;

      if (Capacitor.isNativePlatform()) {
        const createdUser = await db.users.get(newUserId);
        if (createdUser) {
          await mirrorToSQLite("users", createdUser);
        }
      }

      // Seed 2 curated starter routines owned strictly by this new user
      await seedStarterRoutinesForUser(newUserId);

      setPendingUserId(newUserId);
      setGeneratedPasskey(newPasskey);
      setCopiedPasskey(false);
      setPasskeyConfirmed(false);
      setMode("passkey");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Signup error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyPasskey = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(generatedPasskey);
        setCopiedPasskey(true);
        setTimeout(() => setCopiedPasskey(false), 2000);
      }
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const heroGradient =
    theme === "dark"
      ? "linear-gradient(135deg, #27150B 0%, #1C1917 65%, #3B1D0A 100%)"
      : "linear-gradient(135deg, #1D4ED8 0%, #2563EB 60%, #3B82F6 100%)";

  const heroCopy: Record<AuthMode, { title: string; subtitle: string; badge: string }> = {
    signin: {
      title: "Ready for your\nnext reset?",
      subtitle: "50 desk exercises · Your personal lists & history",
      badge: "5-Min Silent Desk Reset · Ready",
    },
    signup: {
      title: "Build your\n5-min habit",
      subtitle: "50 desk exercises · 2 starter routines included",
      badge: "100% Offline · Private Per User",
    },
    passkey: {
      title: "Save your\nrecovery key",
      subtitle: "Shown only once · Required for offline resets",
      badge: "Zero Cloud · Device-Only Account",
    },
    forgot: {
      title: "Recover your\naccount",
      subtitle: "Use your 16-character offline secret passkey",
      badge: "Offline Password Recovery",
    },
    reset: {
      title: "Choose a\nnew password",
      subtitle: "Passkey verified · Update your local credentials",
      badge: "PBKDF2 Protected",
    },
  };

  const inputClasses =
    "w-full bg-background border border-border rounded-xl px-11 py-3 text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all";

  return (
    <div className="min-h-dvh bg-background flex flex-col sm:items-center sm:justify-center sm:p-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full sm:max-w-md flex-1 sm:flex-initial flex flex-col sm:rounded-3xl sm:shadow-2xl sm:border sm:border-border overflow-hidden bg-surface"
      >
        {/* Design B — Kinetic Desk Momentum Hero Banner */}
        <div
          className="px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-9 text-white relative overflow-hidden"
          style={{ background: heroGradient }}
        >
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-xs">
                <Dumbbell size={18} className="transform -rotate-45 text-white" />
              </div>
              <span className="font-bold text-base tracking-wide">Cubifit</span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 transition-colors text-xs font-semibold text-white backdrop-blur-xs"
            >
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
              <span>{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold leading-tight whitespace-pre-line tracking-tight">
                {heroCopy[mode].title}
              </h1>
              <p className="text-xs text-white/85 mt-2 leading-relaxed">
                {heroCopy[mode].subtitle}
              </p>
            </div>

            {/* 5-Minute Desk Break Progress Ring */}
            <svg width="72" height="72" viewBox="0 0 64 64" className="shrink-0" aria-hidden="true">
              <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="6" />
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke={theme === "dark" ? "#F97316" : "#FDE68A"}
                strokeWidth="6"
                strokeDasharray="163"
                strokeDashoffset="42"
                strokeLinecap="round"
                transform="rotate(-90 32 32)"
              />
              <text x="32" y="37" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800">
                5m
              </text>
            </svg>
          </div>

          <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/15 text-xs font-semibold text-white backdrop-blur-xs">
            <span
              className="w-2 h-2 rounded-full"
              style={{ background: theme === "dark" ? "#F97316" : "#86EFAC" }}
            />
            <span>{heroCopy[mode].badge}</span>
          </div>
        </div>

        {/* Overlapping Rounded Form Sheet */}
        <div className="flex-1 -mt-5 rounded-t-3xl bg-surface px-6 pt-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] flex flex-col border-t border-border/60 relative z-10">
          {notice && (
            <div
              role="status"
              className="mb-4 p-3 rounded-xl bg-success/15 border border-success/30 text-success text-xs font-medium"
            >
              {notice}
            </div>
          )}

          <AnimatePresence mode="wait">
            {mode === "signin" ? (
              <motion.form
                key="signin"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                onSubmit={handleSignIn}
                className="space-y-4"
              >
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-base font-bold text-text-primary">Sign In</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signup");
                      setError("");
                      setNotice("");
                    }}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    Sign up free
                  </button>
                </div>

                <div className="relative">
                  <label htmlFor="signin-username" className="sr-only">
                    Username
                  </label>
                  <User
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
                    size={18}
                  />
                  <input
                    id="signin-username"
                    type="text"
                    required
                    autoComplete="username"
                    className={inputClasses}
                    placeholder="Username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>

                <div className="relative">
                  <label htmlFor="signin-password" className="sr-only">
                    Password
                  </label>
                  <Lock
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
                    size={18}
                  />
                  <input
                    id="signin-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    className={inputClasses}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary p-1.5"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setError("");
                      setNotice("");
                      setPasskey("");
                    }}
                    className="text-xs font-semibold text-text-secondary hover:text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>

                {error && (
                  <p role="alert" className="text-error text-xs font-medium">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 bg-primary text-[var(--primary-fg)] font-extrabold py-3.5 rounded-xl shadow-md hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60 text-sm"
                >
                  <span>{isSubmitting ? "Signing In..." : "Sign In & Train"}</span>
                  {!isSubmitting && <ArrowRight size={17} />}
                </button>

                {biometricUser && (
                  <button
                    type="button"
                    onClick={() => handleBiometricLogin(biometricUser)}
                    disabled={isVerifyingBiometric}
                    className="w-full flex items-center justify-center gap-2.5 bg-background border border-border text-text-primary font-semibold py-3 rounded-xl hover:bg-border/30 transition-all disabled:opacity-60 text-sm"
                  >
                    <Fingerprint className="text-primary" size={19} />
                    <span>{isVerifyingBiometric ? "Verifying..." : "Unlock with Biometrics"}</span>
                  </button>
                )}
              </motion.form>
            ) : mode === "signup" ? (
              <motion.form
                key="signup"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                onSubmit={handleSignUp}
                className="space-y-4"
              >
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-base font-bold text-text-primary">Create Local Account</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signin");
                      setError("");
                    }}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    Login instead
                  </button>
                </div>

                <div className="relative">
                  <label htmlFor="signup-username" className="sr-only">
                    Choose Username
                  </label>
                  <User
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
                    size={18}
                  />
                  <input
                    id="signup-username"
                    type="text"
                    required
                    autoComplete="username"
                    className={inputClasses}
                    placeholder="Choose username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>

                <div className="relative">
                  <label htmlFor="signup-password" className="sr-only">
                    Password
                  </label>
                  <Lock
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
                    size={18}
                  />
                  <input
                    id="signup-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    className={inputClasses}
                    placeholder="Password (min 6 chars)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary p-1.5"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                <div className="relative">
                  <label htmlFor="signup-confirm" className="sr-only">
                    Confirm Password
                  </label>
                  <Lock
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
                    size={18}
                  />
                  <input
                    id="signup-confirm"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    className={inputClasses}
                    placeholder="Confirm password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>

                {error && (
                  <p role="alert" className="text-error text-xs font-medium">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 bg-primary text-[var(--primary-fg)] font-extrabold py-3.5 rounded-xl shadow-md hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60 text-sm"
                >
                  <span>{isSubmitting ? "Creating Account..." : "Start My First Break"}</span>
                  {!isSubmitting && <ArrowRight size={17} />}
                </button>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-primary/10 text-primary text-xs font-semibold">
                    <ShieldCheck size={14} />
                    <span>Private per user</span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-primary/10 text-primary text-xs font-semibold">
                    <Zap size={14} />
                    <span>Zero cloud</span>
                  </div>
                </div>
              </motion.form>
            ) : mode === "passkey" ? (
              <motion.div
                key="passkey"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                className="space-y-4 text-center"
              >
                <div className="bg-primary/10 p-5 rounded-2xl border border-primary/25 space-y-3">
                  <p className="text-xs uppercase font-bold tracking-wider text-text-secondary">
                    Your 16-Character Secret Passkey
                  </p>
                  <div className="font-mono text-xl font-bold text-primary break-all select-all tracking-wider">
                    {generatedPasskey}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPasskey}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-surface border border-border text-xs font-semibold text-text-primary hover:bg-background"
                  >
                    {copiedPasskey ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                    <span>{copiedPasskey ? "Copied!" : "Copy Key"}</span>
                  </button>
                </div>

                <p className="text-xs text-text-secondary leading-relaxed">
                  Save this somewhere safe. Because Cubifit has zero cloud servers, this key is the only way to reset your password offline.
                </p>

                <label className="flex items-center gap-2.5 text-left text-xs text-text-primary cursor-pointer px-1">
                  <input
                    type="checkbox"
                    checked={passkeyConfirmed}
                    onChange={(e) => setPasskeyConfirmed(e.target.checked)}
                    className="w-4 h-4 accent-primary"
                  />
                  <span>I have copied or written down my recovery passkey.</span>
                </label>

                <button
                  type="button"
                  disabled={!passkeyConfirmed}
                  onClick={async () => {
                    const userRecord = pendingUserId
                      ? await db.users.get(pendingUserId)
                      : await db.users.where("username").equals(username.trim().toLowerCase()).first();
                    if (userRecord && typeof userRecord.id === "number") {
                      setUser({
                        id: userRecord.id,
                        username: userRecord.username,
                        isPremium: userRecord.is_premium,
                        trialStartDate: userRecord.created_at,
                      });
                    }
                  }}
                  className="w-full flex items-center justify-center gap-2 bg-primary text-[var(--primary-fg)] font-extrabold py-3.5 rounded-xl shadow-md disabled:opacity-50 text-sm"
                >
                  <span>Enter Cubifit</span>
                  <ArrowRight size={17} />
                </button>
              </motion.div>
            ) : mode === "forgot" ? (
              <motion.form
                key="forgot"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                onSubmit={handleVerifyPasskey}
                className="space-y-4"
              >
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-base font-bold text-text-primary">Verify Passkey</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signin");
                      setError("");
                    }}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    Back to Sign In
                  </button>
                </div>

                <div className="relative">
                  <label htmlFor="forgot-username" className="sr-only">
                    Username
                  </label>
                  <User
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
                    size={18}
                  />
                  <input
                    id="forgot-username"
                    type="text"
                    required
                    className={inputClasses}
                    placeholder="Username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>

                <div className="relative">
                  <label htmlFor="forgot-passkey" className="sr-only">
                    Secret Passkey
                  </label>
                  <Key
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
                    size={18}
                  />
                  <input
                    id="forgot-passkey"
                    type="text"
                    required
                    className={inputClasses}
                    placeholder="16-character secret passkey"
                    value={passkey}
                    onChange={(e) => setPasskey(e.target.value)}
                  />
                </div>

                {error && (
                  <p role="alert" className="text-error text-xs font-medium">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-primary text-[var(--primary-fg)] font-extrabold py-3.5 rounded-xl shadow-md disabled:opacity-60 text-sm"
                >
                  {isSubmitting ? "Verifying..." : "Verify Passkey"}
                </button>
              </motion.form>
            ) : (
              <motion.form
                key="reset"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                onSubmit={handleResetPassword}
                className="space-y-4"
              >
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-base font-bold text-text-primary">Set New Password</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signin");
                      setError("");
                    }}
                    className="text-xs font-bold text-text-secondary hover:text-primary"
                  >
                    Cancel
                  </button>
                </div>

                <div className="relative">
                  <label htmlFor="reset-password" className="sr-only">
                    New Password
                  </label>
                  <Lock
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
                    size={18}
                  />
                  <input
                    id="reset-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    className={inputClasses}
                    placeholder="New password (min 6 chars)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary p-1.5"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                <div className="relative">
                  <label htmlFor="reset-confirm" className="sr-only">
                    Confirm New Password
                  </label>
                  <Lock
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
                    size={18}
                  />
                  <input
                    id="reset-confirm"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    className={inputClasses}
                    placeholder="Confirm new password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                  />
                </div>

                {error && (
                  <p role="alert" className="text-error text-xs font-medium">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-primary text-[var(--primary-fg)] font-extrabold py-3.5 rounded-xl shadow-md disabled:opacity-60 text-sm"
                >
                  {isSubmitting ? "Updating..." : "Update Password"}
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
