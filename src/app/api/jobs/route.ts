import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  filterSerializedJobs,
  serializeJobRecord,
  type SerializedJob,
} from "@/lib/job-filters";

export const dynamic = "force-dynamic";

function sanitizePublicJob(job: SerializedJob) {
  const {
    moderationReason: _moderationReason,
    flaggedKeywords: _flaggedKeywords,
    company,
    ...publicJob
  } = job;
  const {
    taxCode: _taxCode,
    ownerId: _ownerId,
    representativeName: _representativeName,
    rejectionReason: _rejectionReason,
    address: _address,
    verificationStatus: _verificationStatus,
    ...publicCompany
  } = company;

  return {
    ...publicJob,
    company: publicCompany,
  };
}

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

  const rawLimit = searchParams.get("limit");
  if (rawLimit !== null) {
    const parsedLimit = Number.parseInt(rawLimit, 10);
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(100, parsedLimit)
        : 20;
    const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const start = (page - 1) * limit;
    const pagedJobs = jobs.slice(start, start + limit).map(sanitizePublicJob);

    return NextResponse.json(
      {
        total: jobs.length,
        page,
        limit,
        jobs: pagedJobs,
      },
      { status: 200 },
    );
  }

  return NextResponse.json(
    {
      total: jobs.length,
      jobs: jobs.map(sanitizePublicJob),
    },
    { status: 200 },
  );
}
