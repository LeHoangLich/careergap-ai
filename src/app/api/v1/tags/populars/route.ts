import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export interface PopularTagItem {
  name: string;
  slug: string;
  category: "Skill and Title" | "Company";
}

export async function GET() {
  const [skills, companies] = await Promise.all([
    prisma.skillTag.findMany({
      select: { name: true, slug: true },
      orderBy: { popularity: "desc" },
      take: 50,
    }),
    prisma.company.findMany({
      where: { verificationStatus: "verified" },
      select: { name: true, slug: true },
      orderBy: { isTopEmployer: "desc" },
      take: 50,
    }),
  ]);

  const items: PopularTagItem[] = [
    ...skills.map((tag) => ({
      name: tag.name,
      slug: tag.slug,
      category: "Skill and Title" as const,
    })),
    ...companies.map((company) => ({
      name: company.name,
      slug: company.slug,
      category: "Company" as const,
    })),
  ];

  return NextResponse.json(items, { status: 200 });
}
