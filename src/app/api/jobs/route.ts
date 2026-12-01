import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { filterSerializedJobs, serializeJobRecord } from "@/lib/job-filters";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawQuery =
    searchParams.get("q")?.trim() ||
    searchParams.get("skill")?.trim() ||
    "";
  const cityParam = searchParams.get("city");
  const levelParam = searchParams.get("level");

  const records = await prisma.job.findMany({
    where: { isActive: true, moderationStatus: "approved" },
    include: { company: true },
    orderBy: [{ isHot: "desc" }, { createdAt: "desc" }],
  });

  const serializedJobs = records.map(serializeJobRecord);
  const jobs = filterSerializedJobs(serializedJobs, {
    q: rawQuery,
    city: cityParam,
    level: levelParam,
  });

  return NextResponse.json(
    {
      total: jobs.length,
      jobs,
    },
    { status: 200 },
  );
}
