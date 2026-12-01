"use client";

import React, { useState } from "react";
import { Lock, Send } from "lucide-react";
import { ApplyJobModal } from "@/components/ApplyJobModal";
import { useLanguage } from "@/components/LanguageProvider";

export interface JobApplyButtonProps {
  job: {
    id: string;
    slug: string;
    title: string;
    companyName: string;
  };
  isActive: boolean;
}

export function JobApplyButton({ job, isActive }: JobApplyButtonProps) {
  const { t } = useLanguage();
  const [modalOpen, setModalOpen] = useState(false);

  if (!isActive) {
    return (
      <button
        type="button"
        disabled
        className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white/70"
      >
        <Lock className="h-4 w-4" />
        <span>{t.applications.jobClosed}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-900 shadow-lg transition-colors hover:bg-brand-50"
      >
        <Send className="h-4 w-4" />
        <span>{t.applications.applyNow}</span>
      </button>

      <ApplyJobModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        job={job}
      />
    </>
  );
}
