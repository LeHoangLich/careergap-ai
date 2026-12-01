import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRecruiter } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

const decisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireRecruiter(request);
  if ("response" in auth) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid decision. Expected 'approve' or 'reject'." },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const existing = await prisma.companyJoinRequest.findUnique({
    where: { id },
    include: {
      company: {
        select: { id: true, ownerId: true },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Join request not found." },
      { status: 404 },
    );
  }

  if (existing.company.ownerId !== auth.user.id) {
    return NextResponse.json(
      { error: "Only the company owner can review join requests." },
      { status: 403 },
    );
  }

  const { decision } = parsed.data;

  const joinRequest =
    decision === "approve"
      ? await prisma.$transaction(async (tx) => {
          const updated = await tx.companyJoinRequest.update({
            where: { id: existing.id },
            data: {
              status: "approved",
              reviewedById: auth.user.id,
            },
          });

          await tx.user.update({
            where: { id: existing.requesterId },
            data: {
              companyId: existing.company.id,
              accountStatus: "active",
            },
          });

          return updated;
        })
      : await prisma.companyJoinRequest.update({
          where: { id: existing.id },
          data: {
            status: "rejected",
            reviewedById: auth.user.id,
          },
        });

  return NextResponse.json({ joinRequest }, { status: 200 });
}
