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

  return NextResponse.json(
    {
      total: jobs.length,
      jobs: jobs.map(sanitizePublicJob),
    },
    { status: 200 },
  );
}
