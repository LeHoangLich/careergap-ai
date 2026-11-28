"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Cpu, LogIn, LogOut, Menu, Sparkles, X } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { getUserInitials } from "@/lib/ui-helpers";

export interface DemoUser {
  id: string;
  email: string;
  name: string;
  skills: string[];
}

export function Navbar() {
  const { locale, setLocale, t } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState<DemoUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadDemoUser() {
      try {
        const response = await fetch("/api/auth/demo", {
          method: "GET",
          cache: "no-store",
        });
        if (!response.ok) {
          return;
        }
        const data = (await response.json()) as { user?: DemoUser | null };
        if (active) {
          setUser(data.user ?? null);
        }
      } catch {
        // Ignore network errors on passive mount check
      } finally {
        if (active) {
          setAuthReady(true);
        }
      }
    }

    void loadDemoUser();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const emitAuthChange = (nextUser: DemoUser | null) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("cg-auth-changed", { detail: nextUser }),
      );
    }
  };

  const handleDemoSignIn = async () => {
    if (authBusy) {
      return;
    }
    setAuthBusy(true);
    try {
      const response = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (response.ok) {
        const data = (await response.json()) as { user?: DemoUser | null };
        const signedInUser = data.user ?? null;
        setUser(signedInUser);
        emitAuthChange(signedInUser);
        router.refresh();
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (authBusy) {
      return;
    }
    setAuthBusy(true);
    try {
      const response = await fetch("/api/auth/demo", {
        method: "DELETE",
      });
      if (response.ok) {
        setUser(null);
        emitAuthChange(null);
        router.refresh();
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const navItems = [
    { href: "/it-jobs", label: t.nav.jobs, hot: false },
    { href: "/career-gap", label: t.nav.careerGap, hot: true },
    { href: "/companies", label: t.nav.companies, hot: false },
    { href: "/blog", label: t.nav.blog, hot: false },
  ];

  const isActivePath = (href: string) =>
    pathname === href || (pathname ? pathname.startsWith(`${href}/`) : false);

  const demoSignInLabel =
    locale === "vi" ? "Đăng nhập Demo" : "Demo Sign In";

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800 bg-[#0F172A] text-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: Logo + Desktop Nav */}
        <div className="flex items-center gap-6 lg:gap-8">
          <Link
            href="/"
            className="group inline-flex items-center gap-2.5 focus:outline-none"
          >
            <span className=" relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-500 shadow-inner ring-1 ring-white/15 transition-transform group-hover:scale-105">
              <Cpu className="h-4.5 w-4.5 text-white" />
              <Sparkles className="absolute -top-1 -right-1 h-3.5 w-3.5 text-emerald-400" />
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-lg font-bold tracking-tight text-white">
                CareerGap
              </span>
              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-400 ring-1 ring-inset ring-emerald-500/40">
                AI
              </span>
            </span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-1 md:flex lg:gap-2"
          >
            {navItems.map((item) => {
              const active = isActivePath(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-slate-800/90 text-white"
                      : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.hot && (
                    <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide text-slate-950">
                      HOT
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Demo Auth + Language Toggle + Mobile Hamburger */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Desktop Auth Control */}
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <div className="flex items-center gap-2 rounded-full border border-slate-700/90 bg-slate-800/80 py-1 pr-2.5 pl-1.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-emerald-500 text-xs font-bold text-white">
                  {getUserInitials(user.name)}
                </span>
                <span className="max-w-[140px] truncate text-xs font-medium text-slate-100">
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authBusy}
                  className="ml-1 inline-flex items-center gap-1 rounded-full bg-slate-700/80 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.nav.signOut}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleDemoSignIn}
                disabled={authBusy || !authReady}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-500 disabled:opacity-60 sm:text-sm"
              >
                <LogIn className="h-4 w-4 text-emerald-300" />
                <span>{demoSignInLabel}</span>
              </button>
            )}
          </div>

          {/* Bilingual Toggle EN | VI */}
          <div
            role="group"
            aria-label="Language selector"
            className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900/90 p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              onClick={() => setLocale("en")}
              aria-pressed={locale === "en"}
              className={`rounded-md px-2 py-1 transition-colors ${
                locale === "en"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              EN
            </button>
            <span className="px-0.5 text-slate-700" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => setLocale("vi")}
              aria-pressed={locale === "vi"}
              className={`rounded-md px-2 py-1 transition-colors ${
                locale === "vi"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              VI
            </button>
          </div>

          {/* Mobile Menu Trigger (< 768px) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label="Toggle navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/70 text-slate-200 transition-colors hover:bg-slate-800 hover:text-white md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer (< 768px) */}
      {mobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-t border-slate-800 bg-[#0F172A] px-4 pt-3 pb-5 md:hidden"
        >
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {navItems.map((item) => {
              const active = isActivePath(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-slate-800 text-white"
                      : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.hot && (
                    <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-950">
                      HOT
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 border-t border-slate-800 pt-4">
            {user ? (
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-emerald-500 text-xs font-bold text-white">
                    {getUserInitials(user.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {user.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.nav.signOut}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleDemoSignIn}
                disabled={authBusy || !authReady}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-500 disabled:opacity-60"
              >
                <LogIn className="h-4 w-4 text-emerald-300" />
                <span>{demoSignInLabel}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
