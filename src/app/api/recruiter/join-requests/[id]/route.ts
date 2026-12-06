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
      requester: {
        select: { id: true, accountStatus: true, deletedAt: true },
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

  if (existing.status !== "pending") {
    return NextResponse.json(
      { error: "Join request has already been reviewed." },
      { status: 409 },
    );
  }

  const { decision } = parsed.data;

  if (
    decision === "approve" &&
    (existing.requester.deletedAt || existing.requester.accountStatus === "suspended")
  ) {
    return NextResponse.json(
      { error: "Cannot approve join request for a suspended or deactivated account." },
      { status: 409 },
    );
  }

  const joinRequest =
    decision === "approve"
      ? await prisma.$transaction(async (tx) => {
          const updatedCount = await tx.companyJoinRequest.updateMany({
            where: { id: existing.id, status: "pending" },
            data: {
              status: "approved",
              reviewedById: auth.user.id,
            },
          });

          if (updatedCount.count === 0) {
            return null;
          }

          const userUpdate = await tx.user.updateMany({
            where: {
              id: existing.requesterId,
              deletedAt: null,
              accountStatus: { not: "suspended" },
            },
            data: {
              companyId: existing.company.id,
              accountStatus: "active",
            },
          });

          if (userUpdate.count === 0) {
            throw new Error("REQUESTER_UNAVAILABLE");
          }

          return tx.companyJoinRequest.findUnique({
            where: { id: existing.id },
          });
        }).catch((err: unknown) => {
          if (err instanceof Error && err.message === "REQUESTER_UNAVAILABLE") {
            return "REQUESTER_UNAVAILABLE" as const;
          }
          throw err;
        })
      : await prisma.$transaction(async (tx) => {
          const updatedCount = await tx.companyJoinRequest.updateMany({
            where: { id: existing.id, status: "pending" },
            data: {
              status: "rejected",
              reviewedById: auth.user.id,
            },
          });
          if (updatedCount.count === 0) {
            return null;
          }
          return tx.companyJoinRequest.findUnique({
            where: { id: existing.id },
          });
        });

  if (joinRequest === "REQUESTER_UNAVAILABLE") {
    return NextResponse.json(
      { error: "Cannot approve join request for a suspended or deactivated account." },
      { status: 409 },
    );
  }

  if (!joinRequest) {
    return NextResponse.json(
      { error: "Join request has already been reviewed." },
      { status: 409 },
    );
  }

  return NextResponse.json({ joinRequest }, { status: 200 });
}
