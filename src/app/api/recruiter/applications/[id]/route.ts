import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRecruiter } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

const statusSchema = z.object({
  status: z.enum(["pending", "reviewing", "shortlisted", "rejected"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireRecruiter(request);
  if ("response" in auth) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!id || !id.trim()) {
    return NextResponse.json(
      { error: "Application ID is required." },
      { status: 400 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 },
    );
  }

  const parsed = statusSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid status value." },
      { status: 400 },
    );
  }

  const existing = await prisma.jobApplication.findUnique({
    where: { id: id.trim() },
    select: {
      id: true,
      job: {
        select: { companyId: true },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Application not found." },
      { status: 404 },
    );
  }

  if (existing.job.companyId !== auth.user.companyId) {
    return NextResponse.json(
      { error: "Forbidden for this company." },
      { status: 403 },
    );
  }

  const updated = await prisma.jobApplication.update({
    where: { id: existing.id },
    data: { status: parsed.data.status },
    select: {
      id: true,
      jobId: true,
      status: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ application: updated }, { status: 200 });
}
