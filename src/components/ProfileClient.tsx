"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Plus, Sparkles, User, X } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

export interface ProfileClientProps {
  initialUser: {
    id: string;
    email: string;
    name: string;
    role: string;
    phone: string | null;
    skills: string[];
  };
  popularSkills: string[];
}

export function ProfileClient({ initialUser, popularSkills }: ProfileClientProps) {
  const { locale } = useLanguage();
  const isVi = locale === "vi";

  const [name, setName] = useState(initialUser.name);
  const [phone, setPhone] = useState(initialUser.phone ?? "");
  const [skills, setSkills] = useState<string[]>(initialUser.skills);
  const [skillInput, setSkillInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedOk, setSavedOk] = useState(false);

  const addSkill = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (skills.some((s) => s.toLowerCase() === clean.toLowerCase())) return;
    if (skills.length >= 50) return;
    setSkills((prev) => [...prev, clean]);
    setSkillInput("");
    setSavedOk(false);
  };

  const removeSkill = (target: string) => {
    setSkills((prev) => prev.filter((s) => s !== target));
    setSavedOk(false);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setSavedOk(false);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim() || null,
          skills,
        }),
      });
      const data = (await res.json()) as {
        user?: {
          id: string;
          email: string;
          name: string;
          role: string;
          companyId: string | null;
          skills: string[];
        };
        error?: string;
      };
      if (!res.ok || !data.user) {
        setError(
          data.error ??
            (isVi ? "Không thể cập nhật hồ sơ." : "Failed to update profile."),
        );
        return;
      }
      setSkills(data.user.skills);
      setSavedOk(true);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("cg-auth-changed", { detail: data.user }),
        );
      }
    } catch {
      setError(isVi ? "Không thể lưu hồ sơ." : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="space-y-6 rounded-2xl border border-line bg-card p-6 shadow-2xs sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <User className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-ink">{initialUser.email}</h2>
            <p className="text-xs uppercase tracking-wider text-muted">
              {initialUser.role}
            </p>
          </div>
        </div>
        <Link
          href="/career-gap"
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{isVi ? "Mở AI Career Gap Studio" : "Open Career Gap Studio"}</span>
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-xs font-medium text-danger-ink"
        >
          {error}
        </div>
      )}

      {savedOk && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />
          <span>
            {isVi
              ? "Đã lưu hồ sơ! Kỹ năng mặc định sẽ tự động điền khi bạn mở Career Gap Studio."
              : "Profile saved! Your default skills will pre-fill in Career Gap Studio."}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="profile-name" className="block text-xs font-bold text-body">
            {isVi ? "Họ và tên" : "Full Name"} *
          </label>
          <input
            id="profile-name"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink"
          />
        </div>
        <div>
          <label htmlFor="profile-phone" className="block text-xs font-bold text-body">
            {isVi ? "Số điện thoại" : "Phone Number"}
          </label>
          <input
            id="profile-phone"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0901234567"
            className="mt-1.5 h-10 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink"
          />
        </div>
      </div>

      <div className="space-y-3">
        <label htmlFor="profile-skill-input" className="block text-xs font-bold text-body">
          {isVi ? "Kỹ năng mặc định của bạn" : "Your Default Skills"} ({skills.length}/50)
        </label>

        <div className="flex gap-2">
          <input
            id="profile-skill-input"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addSkill(skillInput);
              }
            }}
            placeholder={
              isVi ? "Thêm kỹ năng (VD: TypeScript, Docker)..." : "Add a skill (e.g. TypeScript, Docker)..."
            }
            className="h-10 flex-1 rounded-xl border border-line-strong bg-card px-3 text-sm text-ink"
          />
          <button
            type="button"
            onClick={() => addSkill(skillInput)}
            className="inline-flex items-center gap-1 rounded-xl border border-line-strong bg-surface px-4 text-xs font-bold text-ink hover:bg-chip"
          >
            <Plus className="h-4 w-4" />
            <span>{isVi ? "Thêm" : "Add"}</span>
          </button>
        </div>

        {skills.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700"
              >
                <span>{skill}</span>
                <button
                  type="button"
                  onClick={() => removeSkill(skill)}
                  aria-label={
                    isVi ? `Xóa kỹ năng ${skill}` : `Remove ${skill}`
                  }
                  className="text-brand-600 hover:text-danger"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        {popularSkills.length > 0 && (
          <div className="pt-1">
            <p className="mb-1.5 text-[11px] font-semibold text-muted">
              {isVi ? "Gợi ý phổ biến:" : "Popular suggestions:"}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {popularSkills
                .filter((p) => !skills.some((s) => s.toLowerCase() === p.toLowerCase()))
                .slice(0, 12)
                .map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => addSkill(tag)}
                    className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-body hover:border-brand-300 hover:text-brand-700"
                  >
                    + {tag}
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-end border-t border-line pt-4">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{isVi ? "Lưu hồ sơ" : "Save Profile"}</span>
        </button>
      </div>
    </form>
  );
}
