import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useAuthStore } from "../store";
import { db, mirrorToSQLite } from "../db";
import { Lock, User, Key, ArrowLeft, Eye, EyeOff, CheckCircle2, Fingerprint } from "lucide-react";
import { hashPassword } from "../lib/utils";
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
  const [generatedPasskey, setGeneratedPasskey] = useState("");
  const [resetUsername, setResetUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  const [biometricUser, setBiometricUser] = useState<string | null>(null);
  const [isVerifyingBiometric, setIsVerifyingBiometric] = useState(false);

  const { setUser } = useAuthStore();

  const handleVerifyPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanUsername = username.trim().toLowerCase();
    try {
      const userRecord = await db.users.where("username").equals(cleanUsername).first();
      if (userRecord && userRecord.passkey === passkey.trim().toUpperCase()) {
        setMode("reset");
      } else {
        setError("Invalid username or secret passkey");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Verification failed");
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmNewPassword) return setError("Passwords do not match");
    if (newPassword.length < 6) return setError("Password must be at least 6 characters");
    const cleanUsername = username.trim().toLowerCase();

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

        // Edge Case Mitigation: Invalidate stale biometric credentials in Keychain
        await disableBiometric();
        setBiometricUser(null);

        alert("Password updated successfully! Please sign in with your new password.");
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
    }
  };

  useEffect(() => {
    const user = getBiometricEnabledUser();
    setBiometricUser(user);
    
    // Auto-trigger biometric sign-in if enabled and on native mobile on launch
    if (user && Capacitor.isNativePlatform() && mode === "signin") {
      const timer = setTimeout(() => {
        handleBiometricLogin(user);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [mode]);

  const handleBiometricLogin = async (targetUser: string) => {
    setIsVerifyingBiometric(true);
    setError("");
    try {
      const result = await authenticateBiometric();
      if (result && result.username === targetUser) {
        const userRecord = await db.users.where("username").equals(result.username).first();
        if (userRecord) {
          setUser({
            username: userRecord.username,
            isPremium: userRecord.is_premium,
            trialStartDate: userRecord.created_at
          });
        } else {
          setError("User not found in local database.");
        }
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
    const cleanUsername = username.trim().toLowerCase();
    try {
      const userRecord = await db.users.where("username").equals(cleanUsername).first();
      const hashedInput = await hashPassword(password);
      if (userRecord && userRecord.password === hashedInput) {
        setUser({ username: userRecord.username, isPremium: userRecord.is_premium, trialStartDate: userRecord.created_at });
      } else {
        setError("Invalid username or password");
      }
    } catch (err: unknown) { 
      setError(err instanceof Error ? err.message : "Sign in error"); 
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) return setError("Passwords do not match");
    if (password.length < 6) return setError("Too short");
    const cleanUsername = username.trim().toLowerCase();

    try {
      const existing = await db.users.where("username").equals(cleanUsername).first();
      if (existing) return setError("User exists");

      const hashedPassword = await hashPassword(password);
      const newPasskey = generatePasskey();
      const newUserId = await db.users.add({ username: cleanUsername, password: hashedPassword, passkey: newPasskey, created_at: Date.now(), is_premium: false });
      
      if (Capacitor.isNativePlatform()) {
        const createdUser = await db.users.get(newUserId);
        if (createdUser) {
          await mirrorToSQLite("users", createdUser);
        }
      }

      setGeneratedPasskey(newPasskey);
      setMode("passkey");
    } catch (err: unknown) { 
      setError(err instanceof Error ? err.message : "Signup error"); 
    }
  };

  const inputClasses = "w-full bg-surface border border-border rounded-xl px-11 py-3 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all";

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md bg-surface rounded-3xl shadow-2xl border border-border p-8">
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-4"><Lock className="text-primary" size={32} /></div>
            <h1 className="text-2xl font-bold">
              {mode === "signin" && "Welcome Back"}
              {mode === "signup" && "Create Account"}
              {mode === "passkey" && "Account Created"}
              {mode === "forgot" && "Recover Password"}
              {mode === "reset" && "Set New Password"}
            </h1>
          </div>

          <AnimatePresence mode="wait">
            {mode === "signin" ? (
              <motion.form key="signin" onSubmit={handleSignIn} className="space-y-4">
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input type="text" required className={inputClasses} placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} />
                </div>
                 <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input type={showPassword ? "text" : "password"} required className={inputClasses} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <div className="flex justify-end text-xs">
                  <button 
                    type="button" 
                    onClick={() => { setMode("forgot"); setError(""); setPasskey(""); }} 
                    className="text-primary hover:underline font-semibold"
                  >
                    Forgot Password?
                  </button>
                </div>
                {error && <p className="text-error text-xs">{error}</p>}
                <button type="submit" className="w-full bg-primary text-white font-bold py-3 rounded-xl shadow-lg">Sign In</button>
                
                {biometricUser && (
                  <button 
                    type="button" 
                    onClick={() => handleBiometricLogin(biometricUser)} 
                    disabled={isVerifyingBiometric}
                    className="w-full flex items-center justify-center gap-3 bg-surface border border-border text-text-primary font-semibold py-3 rounded-xl shadow-sm hover:bg-background transition-all"
                  >
                    <Fingerprint className="text-primary animate-pulse" size={20} />
                    <span>Sign In with FaceID / TouchID</span>
                  </button>
                )}

                <button type="button" onClick={() => setMode("signup")} className="w-full text-sm text-primary text-center">Don't have an account? Sign Up</button>
              </motion.form>
            ) : mode === "signup" ? (
              <motion.form key="signup" onSubmit={handleSignUp} className="space-y-4">
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input type="text" required className={inputClasses} placeholder="Choose Username" value={username} onChange={(e) => setUsername(e.target.value)} />
                </div>
                <input type="password" required className={inputClasses} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
                <input type="password" required className={inputClasses} placeholder="Confirm Password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                {error && <p className="text-error text-xs">{error}</p>}
                <button type="submit" className="w-full bg-primary text-white font-bold py-3 rounded-xl">Sign Up</button>
                <button type="button" onClick={() => setMode("signin")} className="w-full text-sm text-text-secondary text-center">Back to Sign In</button>
              </motion.form>
            ) : mode === "passkey" ? (
              <motion.div key="passkey" className="space-y-6 text-center">
                <div className="bg-primary/5 p-6 rounded-2xl border border-primary/20">
                  <p className="text-xs uppercase font-bold mb-2">Your Secret Passkey</p>
                  <div className="font-mono text-xl font-bold text-primary break-all">{generatedPasskey}</div>
                </div>
                <button onClick={async () => {
                  const cleanUsername = username.trim().toLowerCase();
                  const userRecord = await db.users.where("username").equals(cleanUsername).first();
                  if (userRecord) setUser({ username: userRecord.username, isPremium: userRecord.is_premium, trialStartDate: userRecord.created_at });
                }} className="w-full bg-primary text-white font-bold py-3 rounded-xl">I've Stored It, Let's Go</button>
              </motion.div>
            ) : mode === "forgot" ? (
              <motion.form key="forgot" onSubmit={handleVerifyPasskey} className="space-y-4">
                <p className="text-xs text-text-secondary">Enter your username and the secret 16-character passkey generated during signup to reset your password.</p>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input 
                    type="text" 
                    required 
                    className={inputClasses} 
                    placeholder="Username" 
                    value={username} 
                    onChange={(e) => setUsername(e.target.value)} 
                  />
                </div>
                <div className="relative">
                  <Key className="absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input 
                    type="text" 
                    required 
                    className={inputClasses} 
                    placeholder="Secret Passkey" 
                    value={passkey} 
                    onChange={(e) => setPasskey(e.target.value)} 
                  />
                </div>
                {error && <p className="text-error text-xs">{error}</p>}
                <button type="submit" className="w-full bg-primary text-white font-bold py-3 rounded-xl shadow-lg">Verify Passkey</button>
                <button type="button" onClick={() => setMode("signin")} className="w-full text-sm text-text-secondary text-center">Back to Sign In</button>
              </motion.form>
            ) : (
              <motion.form key="reset" onSubmit={handleResetPassword} className="space-y-4">
                <p className="text-xs text-text-secondary">Passkey verified successfully. Choose a new password for your account.</p>
                <input 
                  type="password" 
                  required 
                  className={inputClasses} 
                  placeholder="New Password" 
                  value={newPassword} 
                  onChange={(e) => setNewPassword(e.target.value)} 
                />
                <input 
                  type="password" 
                  required 
                  className={inputClasses} 
                  placeholder="Confirm New Password" 
                  value={confirmNewPassword} 
                  onChange={(e) => setConfirmNewPassword(e.target.value)} 
                />
                {error && <p className="text-error text-xs">{error}</p>}
                <button type="submit" className="w-full bg-primary text-white font-bold py-3 rounded-xl shadow-lg">Update Password</button>
                <button type="button" onClick={() => setMode("signin")} className="w-full text-sm text-text-secondary text-center">Cancel</button>
              </motion.form>
            )}
          </AnimatePresence>
      </motion.div>

      {isVerifyingBiometric && !Capacitor.isNativePlatform() && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-surface rounded-3xl p-8 w-full max-w-xs shadow-2xl border border-border text-center flex flex-col items-center"
          >
            <div className="relative w-24 h-24 mb-6 flex items-center justify-center">
              <div className="absolute inset-0 bg-primary/10 rounded-full animate-ping"></div>
              <div className="relative bg-primary/20 p-6 rounded-full text-primary">
                <Fingerprint size={48} className="animate-pulse" />
              </div>
            </div>
            <h3 className="text-lg font-bold mb-1">Biometric Sign In</h3>
            <p className="text-sm text-text-secondary">Scanning Face / Fingerprint...</p>
          </motion.div>
        </div>
      )}
    </div>
  );
}