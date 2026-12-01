import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { User } from "lucide-react";
import { ProfileClient } from "@/components/ProfileClient";
import { getAuthenticatedUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Profile | CareerGap AI",
  description: "Manage your account details and default IT skills for AI career gap analysis.",
};

export default async function ProfilePage() {
  const [user, cookieStore, skillTags] = await Promise.all([
    getAuthenticatedUser(),
    cookies(),
    prisma.skillTag.findMany({
      orderBy: { popularity: "desc" },
      take: 20,
      select: { name: true },
    }),
  ]);
  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const isVi = locale === "vi";

  return (
    <div className="min-h-screen bg-surface pb-16">
      <section className="border-b border-brand-800 bg-brand-700 py-10 text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            <User className="h-3.5 w-3.5 text-accent-400" />
            {isVi ? "Hồ sơ cá nhân" : "Account Profile"}
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {isVi ? "Thông tin & Kỹ năng Mặc định" : "Profile & Default Skills"}
          </h1>
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-4xl px-4 sm:px-6 lg:px-8">
        {!user ? (
          <div className="rounded-2xl border border-line bg-card p-8 text-center shadow-2xs">
            <p className="text-sm font-semibold text-ink">
              {isVi
                ? "Vui lòng đăng nhập để xem và chỉnh sửa hồ sơ cá nhân."
                : "Please sign in to view and edit your profile."}
            </p>
            <Link
              href="/career-gap"
              className="mt-4 inline-flex rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
            >
              {isVi ? "Quay lại Career Gap Studio" : "Back to Career Gap Studio"}
            </Link>
          </div>
        ) : (
          <ProfileClient
            initialUser={user}
            popularSkills={skillTags.map((t) => t.name)}
          />
        )}
      </div>
    </div>
  );
}
