import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Lexend } from "next/font/google";
import {
  HIDE_BANNER_COOKIE,
  LOCALE_COOKIE,
  parseLocaleCookie,
} from "@/lib/i18n";
import { LanguageProvider } from "@/components/LanguageProvider";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FeedbackWidget } from "@/components/FeedbackWidget";
import "./globals.css";

const lexend = Lexend({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-lexend",
});

export const metadata: Metadata = {
  title: "CareerGap AI | Top IT Jobs & AI Skill Gap Analyzer",
  description:
    "Discover top IT jobs in Vietnam, analyze your CV skill gaps with AI, and get a personalized learning roadmap.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialLocale = parseLocaleCookie(
    cookieStore.get(LOCALE_COOKIE)?.value,
  );
  const initialBannerHidden =
    cookieStore.get(HIDE_BANNER_COOKIE)?.value === "true";

  return (
    <html lang={initialLocale} className={lexend.variable}>
      <body
        className={`${lexend.className} min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased`}
      >
        <LanguageProvider initialLocale={initialLocale}>
          <AnnouncementBanner initialHidden={initialBannerHidden} />
          <Navbar />
          <main className="min-h-screen bg-slate-50">{children}</main>
          <Footer />
          <FeedbackWidget />
        </LanguageProvider>
      </body>
    </html>
  );
}
