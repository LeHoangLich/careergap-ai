import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request?: Request) {
  const url = request ? new URL(request.url) : null;
  const rawPage = Number.parseInt(url?.searchParams.get("page") ?? "1", 10);
  const rawLimit = Number.parseInt(url?.searchParams.get("limit") ?? "100", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 100;
  const skip = (page - 1) * limit;

  const where = { verificationStatus: "verified" as const };
  const [companies, total] = await Promise.all([
    prisma.company.findMany({
      where,
      select: { id: true, name: true, slug: true },
      orderBy: { name: "asc" },
      skip,
      take: limit,
    }),
    prisma.company.count({ where }),
  ]);
  companies.sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json(
    {
      companies,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
    { status: 200 },
  );
}
