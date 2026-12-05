import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { consumeJobReportRateLimit, extractClientIp } from "@/lib/rate-limit";

const reportJobSchema = z.object({
  reason: z.string().trim().min(3, "Reason must be at least 3 characters.").max(120),
  detail: z.string().trim().max(1000).optional().default(""),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const auth = await requireAuthenticatedUser(request);
  if ("response" in auth) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = reportJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request payload.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { slug } = await params;
  const job = await prisma.job.findUnique({
    where: { slug },
    select: { id: true },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const rate = await consumeJobReportRateLimit({
    userId: auth.user.id,
    ip: extractClientIp(request),
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Daily job report limit reached. Please try again later.",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const report = await prisma.jobReport.create({
    data: {
      jobId: job.id,
      reporterId: auth.user.id,
      reason: parsed.data.reason,
      detail: parsed.data.detail,
      status: "pending",
    },
  });

  return NextResponse.json({ report }, { status: 201 });
}
