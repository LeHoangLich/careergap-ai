import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const companies = await prisma.company.findMany({
    select: { id: true, name: true, slug: true },
  });
  companies.sort((a, b) => a.name.localeCompare(b.name));
  return NextResponse.json({ companies }, { status: 200 });
}
