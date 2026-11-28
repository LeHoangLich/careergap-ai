"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { HIDE_BANNER_COOKIE, type Locale } from "@/lib/i18n";
import {
  buildHideBannerCookieString,
  readCookieValue,
} from "@/lib/ui-helpers";
import { useLanguage } from "@/components/LanguageProvider";

export const ANNOUNCEMENT_COPY: Record<
  Locale,
  { badge: string; message: string; fullText: string; dismissLabel: string }
> = {
  en: {
    badge: "NEW",
    message:
      "AI Skill Gap Analyzer 2.0 is live — Upload your CV & get a personalized IT Roadmap!",
    fullText:
      "NEW · AI Skill Gap Analyzer 2.0 is live — Upload your CV & get a personalized IT Roadmap!",
    dismissLabel: "Dismiss announcement banner",
  },
  vi: {
    badge: "MỚI",
    message:
      "Ra mắt AI Phân tích Lỗ hổng Kỹ năng 2.0 — Tải CV & nhận Lộ trình học IT cá nhân hóa!",
    fullText:
      "MỚI · Ra mắt AI Phân tích Lỗ hổng Kỹ năng 2.0 — Tải CV & nhận Lộ trình học IT cá nhân hóa!",
    dismissLabel: "Đóng thanh thông báo",
  },
};

export interface AnnouncementBannerProps {
  initialHidden?: boolean;
}

export function AnnouncementBanner({
  initialHidden = false,
}: AnnouncementBannerProps) {
  const { locale } = useLanguage();
  const [hidden, setHidden] = useState<boolean>(initialHidden);

  useEffect(() => {
    if (typeof document !== "undefined") {
      const isDismissed =
        readCookieValue(document.cookie, HIDE_BANNER_COOKIE) === "true";
      if (isDismissed) {
        setHidden(true);
      }
    }
  }, []);

  if (hidden) {
    return null;
  }

  const copy = ANNOUNCEMENT_COPY[locale];

  const handleDismiss = () => {
    if (typeof document !== "undefined") {
      document.cookie = buildHideBannerCookieString();
    }
    setHidden(true);
  };

  return (
    <div
      role="region"
      aria-label="Announcement"
      className="relative z-40 bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 text-white"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <div className="hidden sm:block sm:w-6" aria-hidden="true" />
        <Link
          href="/career-gap"
          className="group flex flex-1 items-center justify-center gap-2 text-center text-xs font-medium text-white/95 transition-colors hover:text-white sm:text-sm"
        >
          <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-950 shadow-xs">
            {copy.badge}
          </span>
          <span className="text-white/75" aria-hidden="true">
            ·
          </span>
          <span className="underline-offset-4 group-hover:underline">
            {copy.message}
          </span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-300 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={copy.dismissLabel}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-white/15 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/60"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
