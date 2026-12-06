"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogIn, LogOut, Menu, X } from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { useLanguage } from "@/components/LanguageProvider";
import { getUserInitials } from "@/lib/ui-helpers";

export interface DemoUser {
  id: string;
  email: string;
  name: string;
  role: "candidate" | "recruiter" | "admin";
  companyId: string | null;
  skills: string[];
}

export function Navbar() {
  const { locale, setLocale, t } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState<DemoUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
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
    const handleAuthChanged = (event: Event) => {
      const custom = event as CustomEvent<DemoUser | null | undefined>;
      if (custom.detail && typeof custom.detail === "object" && "id" in custom.detail) {
        setUser((prev) => ({ ...(prev ?? ({} as DemoUser)), ...custom.detail }));
      } else {
        void loadDemoUser();
      }
    };
    window.addEventListener("cg-auth-changed", handleAuthChanged);
    return () => {
      active = false;
      window.removeEventListener("cg-auth-changed", handleAuthChanged);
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

  const handleAuthenticated = (signedInUser: DemoUser) => {
    setUser(signedInUser);
    emitAuthChange(signedInUser);
    setAuthModalOpen(false);
    setMobileMenuOpen(false);
    router.refresh();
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
    ...(user?.role === "candidate"
      ? [{ href: "/my-applications", label: t.nav.myApplications, hot: false }]
      : []),
    ...(user?.role === "recruiter"
      ? [{ href: "/recruiter", label: t.nav.recruiterPortal, hot: false }]
      : []),
    ...(user?.role === "admin"
      ? [{ href: "/admin/verifications", label: t.nav.adminPanel, hot: false }]
      : []),
  ];

  const isActivePath = (href: string) =>
    pathname === href || (pathname ? pathname.startsWith(`${href}/`) : false);

  return (
    <header className="sticky top-0 z-40 border-b border-brand-800 bg-brand-700 text-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: Logo + Desktop Nav */}
        <div className="flex items-center gap-6 lg:gap-8">
          <Link
            href="/"
            className="group inline-flex items-center gap-2.5 focus:outline-none"
          >
            <span className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-card shadow-inner ring-1 ring-white/15 transition-transform group-hover:scale-105">
              <img
                src="/brand-logo.jpg"
                alt="CareerGap AI"
                className="h-full w-full object-cover"
              />
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-lg font-bold tracking-tight text-white">
                CareerGap
              </span>
              <span className="rounded-md bg-accent-500 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wider text-brand-950">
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
                      ? "bg-white/15 text-white"
                      : "text-white/80 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.hot && (
                    <span className="rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide text-white">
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
              <div className="flex items-center gap-2 rounded-full border border-brand-800 bg-brand-800/80 py-1 pr-2.5 pl-1.5">
                <Link
                  href="/profile"
                  className="flex items-center gap-2 rounded-full transition-opacity hover:opacity-85"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-900 text-xs font-bold text-white ring-1 ring-accent-400/60">
                    {getUserInitials(user.name)}
                  </span>
                  <span className="max-w-[140px] truncate text-xs font-medium text-white">
                    {user.name}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authBusy}
                  className="ml-1 inline-flex items-center gap-1 rounded-full bg-brand-700 px-2.5 py-1 text-xs font-medium text-white/90 transition-colors hover:bg-danger hover:text-white disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.nav.signOut}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                disabled={authBusy || !authReady}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent-500 px-3.5 py-2 text-xs font-semibold text-brand-950 shadow-xs transition-colors hover:bg-accent-400 disabled:opacity-60 sm:text-sm"
              >
                <LogIn className="h-4 w-4 text-brand-950" />
                <span>{t.nav.signIn}</span>
              </button>
            )}
          </div>

          {/* Bilingual Toggle EN | VI */}
          <div
            role="group"
            aria-label="Language selector"
            className="inline-flex items-center rounded-lg border border-brand-800 bg-brand-900/80 p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              onClick={() => setLocale("en")}
              aria-pressed={locale === "en"}
              className={`rounded-md px-2 py-1 transition-colors ${
                locale === "en"
                  ? "bg-card text-brand-700 shadow-xs"
                  : "text-white/75 hover:text-white"
              }`}
            >
              EN
            </button>
            <span className="px-0.5 text-white/30" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => setLocale("vi")}
              aria-pressed={locale === "vi"}
              className={`rounded-md px-2 py-1 transition-colors ${
                locale === "vi"
                  ? "bg-card text-brand-700 shadow-xs"
                  : "text-white/75 hover:text-white"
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
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-brand-800 bg-brand-800 text-white transition-colors hover:bg-brand-900 md:hidden"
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
          className="border-t border-brand-800 bg-brand-800 px-4 pt-3 pb-5 md:hidden"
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
                      ? "bg-white/15 text-white"
                      : "text-white/80 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.hot && (
                    <span className="rounded-full bg-danger px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                      HOT
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 border-t border-brand-700 pt-4">
            {user ? (
              <div className="flex items-center justify-between rounded-xl border border-brand-700 bg-brand-900/70 p-3">
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-90"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white ring-1 ring-accent-400/60">
                    {getUserInitials(user.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-white/75">
                      {user.email}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-brand-700 bg-brand-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-danger disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.nav.signOut}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAuthModalOpen(true);
                }}
                disabled={authBusy || !authReady}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent-500 px-4 py-2.5 text-sm font-semibold text-brand-950 shadow-xs transition-colors hover:bg-accent-400 disabled:opacity-60"
              >
                <LogIn className="h-4 w-4 text-brand-950" />
                <span>{t.nav.signIn}</span>
              </button>
            )}
          </div>
        </div>
      )}

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </header>
  );
}
