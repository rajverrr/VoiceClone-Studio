"use client";

import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isSupabaseConfigured, supabase } from "../../lib/supabase";
import { BrandMark } from "../BrandMark";

export type AuthScreenMode = "signin" | "signup" | "forgot" | "reset";

interface AuthScreenProps {
  defaultMode?: AuthScreenMode;
  redirectAfter?: string;
}

export function AuthScreen({
  defaultMode = "signin",
  redirectAfter = "/studio",
}: AuthScreenProps) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthScreenMode>(defaultMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const client = supabase;
    if (!client) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === "signin") {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push(redirectAfter);
      } else if (mode === "signup") {
        const origin =
          typeof window !== "undefined"
            ? window.location.origin
            : process.env.NEXT_PUBLIC_SITE_URL || "https://voiceclone-studio-one.vercel.app";
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${origin}/studio`,
          },
        });
        if (error) throw error;
        if (data.session) {
          router.push(redirectAfter);
        } else {
          setSuccessMsg(
            "Verification email sent. Check your inbox to confirm your account, then sign in.",
          );
        }
      } else if (mode === "forgot") {
        const origin =
          typeof window !== "undefined"
            ? window.location.origin
            : process.env.NEXT_PUBLIC_SITE_URL || "https://voiceclone-studio-one.vercel.app";
        const redirectTo = `${origin}/reset-password`;
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        setSuccessMsg("Password reset instructions sent to your email address.");
      } else if (mode === "reset") {
        if (password.length < 6) {
          throw new Error("Password must be at least 6 characters.");
        }
        if (password !== confirmPassword) {
          throw new Error("Passwords do not match.");
        }
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        setSuccessMsg("Password updated successfully. Redirecting to Studio…");
        window.setTimeout(() => router.push("/studio"), 1200);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] lg:grid-cols-12">
      {/* Left Form Column */}
      <div className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:col-span-6 lg:px-16">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <BrandMark className="h-5 w-7" />
            <span className="text-[18px] font-bold tracking-[-0.04em]">voiceclone-studio.</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Home
          </Link>
        </div>

        <div className="mx-auto my-10 w-full max-w-md">
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#FF4800]">
            {mode === "signin"
              ? "WELCOME BACK"
              : mode === "signup"
                ? "60 SECONDS FREE TRIAL"
                : mode === "forgot"
                  ? "ACCOUNT RECOVERY"
                  : "SET NEW PASSWORD"}
          </div>

          <h1 className="mt-2.5 text-4xl font-bold tracking-[-0.04em] sm:text-5xl">
            {mode === "signin" && (
              <>
                Sign in to <span className="font-serif-editorial italic font-normal text-[#FF4800]">Studio.</span>
              </>
            )}
            {mode === "signup" && (
              <>
                Create your <span className="font-serif-editorial italic font-normal text-[#FF4800]">Account.</span>
              </>
            )}
            {mode === "forgot" && (
              <>
                Reset <span className="font-serif-editorial italic font-normal text-[#FF4800]">Password.</span>
              </>
            )}
            {mode === "reset" && (
              <>
                Update <span className="font-serif-editorial italic font-normal text-[#FF4800]">Credentials.</span>
              </>
            )}
          </h1>

          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            {mode === "signin" && "Access your saved voice profiles, narration projects, and 24 kHz audio history."}
            {mode === "signup" && "Every new account includes 60 free seconds to test accent-exact voice synthesis."}
            {mode === "forgot" && "Enter your registered email and we will send a secure password reset link."}
            {mode === "reset" && "Choose a new strong password for your VoiceClone-Studio account."}
          </p>

          {(mode === "signin" || mode === "signup") && (
            <div className="mt-6 grid grid-cols-2 rounded-xl border border-[var(--border-light)] bg-[var(--bg-secondary)] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`rounded-lg py-2 transition-colors ${
                  mode === "signin"
                    ? "bg-[#141414] text-[#FAF7F2]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`rounded-lg py-2 transition-colors ${
                  mode === "signup"
                    ? "bg-[#141414] text-[#FAF7F2]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {!isSupabaseConfigured && (
            <div className="mt-4 rounded-xl border border-[#FF4800] bg-[#FF4800]/10 p-3 text-xs">
              Supabase environment variables are missing in <code>.env.local</code>.
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode !== "reset" && (
              <div>
                <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com…"
                  className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus-visible:border-[#111111] focus-visible:outline-none"
                />
              </div>
            )}

            {mode !== "forgot" && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="auth-password" className="text-xs font-medium text-[var(--text-secondary)]">
                    {mode === "reset" ? "New Password" : "Password"}
                  </label>
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot");
                        setErrorMsg(null);
                        setSuccessMsg(null);
                      }}
                      className="text-xs font-medium text-[#FF4800] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPass ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters…"
                    className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3.5 py-2.5 pr-10 text-sm text-[var(--text-primary)] focus-visible:border-[#111111] focus-visible:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === "reset" && (
              <div>
                <label htmlFor="auth-confirm" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Confirm New Password
                </label>
                <input
                  id="auth-confirm"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password…"
                  className="w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus-visible:border-[#111111] focus-visible:outline-none"
                />
              </div>
            )}

            {errorMsg && (
              <div role="alert" className="rounded-xl border border-[#D64545] bg-[#D64545]/10 px-3.5 py-2.5 text-xs text-[#D64545]">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div role="status" className="flex items-start gap-2 rounded-xl border border-[#27865A] bg-[#27865A]/10 px-3.5 py-2.5 text-xs text-[#27865A]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !isSupabaseConfigured}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF4800] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#E63F00] disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading
                ? "Please wait…"
                : mode === "signin"
                  ? "Sign In to Studio"
                  : mode === "signup"
                    ? "Create Account & Claim 60s Free"
                    : mode === "forgot"
                      ? "Send Reset Email"
                      : "Update Password"}
            </button>

            {(mode === "forgot" || mode === "reset") && (
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="w-full text-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Back to Sign In
              </button>
            )}
          </form>
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <ShieldCheck className="h-4 w-4 text-[#FF4800]" aria-hidden="true" />
          <span>Isolated Supabase Auth &amp; row-level secured audio storage.</span>
        </div>
      </div>

      {/* Right Monochrome Editorial Column */}
      <div className="relative hidden overflow-hidden bg-[#141414] lg:col-span-6 lg:block">
        <Image
          src="/images/creator-headphones.jpg"
          alt="Studio headphones editorial monochrome photograph"
          fill
          priority
          sizes="50vw"
          className="object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/25 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 text-[#FAF7F2]">
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FF4800]">
            SYNTHETIC VOICE OPERATING SYSTEM
          </div>
          <p className="mt-3 max-w-md text-2xl font-semibold leading-snug tracking-tight">
            Record once. Preserve your natural accent. Render studio narration on demand.
          </p>
        </div>
      </div>
    </div>
  );
}
