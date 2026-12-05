"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useModalA11y } from "@/lib/use-modal-a11y";
import {
  AlertCircle,
  Loader2,
  LogIn,
  MailCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { DemoUser } from "@/components/Navbar";

export interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (user: DemoUser) => void;
}

type AuthMode = "login" | "register";
type AccountRole = "candidate" | "recruiter";

export function AuthModal({
  isOpen,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<AuthMode>("login");
  const [role, setRole] = useState<AccountRole>("candidate");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<{
    email: string;
    devVerificationUrl?: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalA11y(isOpen, dialogRef);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, busy, onClose]);

  if (!isOpen) {
    return null;
  }

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setVerifyNotice(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);

    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const body =
        mode === "register"
          ? {
              name,
              email,
              password,
              role,
              ...(role === "recruiter" ? { phone } : {}),
            }
          : { email, password };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = (await response.json().catch(() => null)) as {
        user?: DemoUser;
        error?: string;
        requiresEmailVerification?: boolean;
        devVerificationUrl?: string;
      } | null;

      if (!response.ok || !data?.user) {
        setError(data?.error ?? t.auth.genericError);
        return;
      }

      if (data.requiresEmailVerification) {
        setVerifyNotice({
          email: data.user.email,
          devVerificationUrl: data.devVerificationUrl,
        });
        return;
      }

      onAuthenticated(data.user);
    } catch {
      setError(t.auth.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleDemoSignIn = async (demoRole: AccountRole) => {
    if (busy) return;
    setError(null);
    setBusy(true);

    try {
      const response = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: demoRole }),
      });
      const data = (await response.json().catch(() => null)) as {
        user?: DemoUser;
        error?: string;
      } | null;

      if (!response.ok || !data?.user) {
        setError(data?.error ?? t.auth.genericError);
        return;
      }

      onAuthenticated(data.user);
    } catch {
      setError(t.auth.genericError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={() => !busy && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(event) => event.stopPropagation()}
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-card p-6 text-ink shadow-2xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
              CareerGap AI
            </span>
            <h2
              id="auth-modal-title"
              className="mt-1.5 text-xl font-bold text-ink"
            >
              {mode === "login" ? t.auth.signInTab : t.auth.registerTab}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={t.auth.closeLabel}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-chip hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {verifyNotice ? (
          <div className="mt-5 space-y-4 rounded-xl border border-brand-200 bg-brand-50/60 p-4 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-100 text-brand-700">
              <MailCheck className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-ink">
              {t.auth.verifyEmailNotice}
            </p>
            <p className="text-xs font-semibold text-brand-700">
              {verifyNotice.email}
            </p>
            {verifyNotice.devVerificationUrl && (
              <Link
                href={verifyNotice.devVerificationUrl}
                onClick={onClose}
                className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-brand-700 px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
              >
                {t.auth.verifyEmailDevLink}
              </Link>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-line-strong bg-card px-4 text-xs font-semibold text-ink transition-colors hover:bg-chip"
            >
              {t.auth.closeLabel}
            </button>
          </div>
        ) : (
          <>
            <div
              role="tablist"
              className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-chip p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                onClick={() => switchMode("login")}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition-all sm:text-sm ${
                  mode === "login"
                    ? "bg-card text-brand-700 shadow-xs"
                    : "text-body hover:text-ink"
                }`}
              >
                {t.auth.signInTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                onClick={() => switchMode("register")}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition-all sm:text-sm ${
                  mode === "register"
                    ? "bg-card text-brand-700 shadow-xs"
                    : "text-body hover:text-ink"
                }`}
              >
                {t.auth.registerTab}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger-ink"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {mode === "register" && (
                <>
                  <div>
                    <span className="block text-xs font-semibold uppercase tracking-wider text-body">
                      {t.auth.roleLabel}
                    </span>
                    <div
                      role="group"
                      aria-label={t.auth.roleLabel}
                      className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl bg-chip p-1"
                    >
                      <button
                        type="button"
                        aria-pressed={role === "candidate"}
                        onClick={() => setRole("candidate")}
                        className={`rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                          role === "candidate"
                            ? "bg-card text-brand-700 shadow-xs"
                            : "text-body hover:text-ink"
                        }`}
                      >
                        {t.auth.candidateRole}
                      </button>
                      <button
                        type="button"
                        aria-pressed={role === "recruiter"}
                        onClick={() => setRole("recruiter")}
                        className={`rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                          role === "recruiter"
                            ? "bg-card text-brand-700 shadow-xs"
                            : "text-body hover:text-ink"
                        }`}
                      >
                        {t.auth.recruiterRole}
                      </button>
                    </div>
                  </div>

                  {role === "recruiter" && (
                    <div>
                      <label
                        htmlFor="auth-phone"
                        className="block text-xs font-semibold uppercase tracking-wider text-body"
                      >
                        {t.auth.phoneLabel}
                      </label>
                      <input
                        id="auth-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={t.auth.phonePlaceholder}
                        className="mt-1.5 h-11 w-full rounded-xl border border-line-strong bg-card px-3.5 text-sm text-ink placeholder:text-muted focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-semibold uppercase tracking-wider text-body"
                    >
                      {t.auth.nameLabel}
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t.auth.namePlaceholder}
                      className="mt-1.5 h-11 w-full rounded-xl border border-line-strong bg-card px-3.5 text-sm text-ink placeholder:text-muted focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2"
                    />
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold uppercase tracking-wider text-body"
                >
                  {t.auth.emailLabel}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.auth.emailPlaceholder}
                  className="mt-1.5 h-11 w-full rounded-xl border border-line-strong bg-card px-3.5 text-sm text-ink placeholder:text-muted focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-body"
                >
                  {t.auth.passwordLabel}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={mode === "register" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.auth.passwordPlaceholder}
                  className="mt-1.5 h-11 w-full rounded-xl border border-line-strong bg-card px-3.5 text-sm text-ink placeholder:text-muted focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2"
                />
                {mode === "register" && role === "recruiter" && (
                  <p className="mt-1 text-xs text-muted">
                    {t.auth.passwordStrengthHint}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800 disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : mode === "login" ? (
                  <LogIn className="h-4 w-4 text-white" />
                ) : (
                  <UserPlus className="h-4 w-4 text-white" />
                )}
                <span>
                  {mode === "login" ? t.auth.signInBtn : t.auth.registerBtn}
                </span>
              </button>
            </form>

            <div className="my-4 flex items-center gap-3 text-xs text-muted">
              <div className="h-px flex-1 bg-line" />
              <span className="uppercase">{t.auth.orDivider}</span>
              <div className="h-px flex-1 bg-line" />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleDemoSignIn("candidate")}
                disabled={busy}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 text-xs font-bold text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-700" />
                <span>{t.auth.demoBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => handleDemoSignIn("recruiter")}
                disabled={busy}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 text-xs font-bold text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-700" />
                <span>{t.auth.demoRecruiterBtn}</span>
              </button>
            </div>

            <p className="mt-4 text-center text-xs text-muted">
              {mode === "login" ? t.auth.noAccount : t.auth.hasAccount}{" "}
              <button
                type="button"
                onClick={() => switchMode(mode === "login" ? "register" : "login")}
                className="font-semibold text-brand-700 hover:text-brand-800 hover:underline"
              >
                {mode === "login" ? t.auth.registerTab : t.auth.signInTab}
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
