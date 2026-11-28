import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser, readAnonSessionId } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const completedActionsSchema = z.object({
  completedActions: z
    .array(z.string().trim().regex(/^\d+-\d+$/, "Invalid action key format."))
    .max(100, "Too many completed actions."),
});

async function resolveOwnershipWhere(id: string, request: Request) {
  const user = await getAuthenticatedUser(request);
  if (user) {
    return { id, userId: user.id };
  }

  const anonSessionId = await readAnonSessionId(request);
  if (anonSessionId) {
    return { id, userId: null, sessionId: anonSessionId };
  }

  return null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!id || !id.trim()) {
    return NextResponse.json(
      { error: "Analysis ID is required." },
      { status: 400 },
    );
  }

  const ownershipWhere = await resolveOwnershipWhere(id.trim(), request);
  if (!ownershipWhere) {
    return NextResponse.json(
      { error: "Authentication or active session required." },
      { status: 401 },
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

  const parsed = completedActionsSchema.safeParse(rawBody);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? "Invalid completedActions payload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const deduped = Array.from(new Set(parsed.data.completedActions));

  const updated = await prisma.careerGapAnalysis.updateMany({
    where: ownershipWhere,
    data: {
      completedActions: JSON.stringify(deduped),
    },
  });

  if (updated.count === 0) {
    return NextResponse.json(
      { error: "Analysis record not found." },
      { status: 404 },
    );
  }

  return NextResponse.json(
    { id: id.trim(), completedActions: deduped },
    { status: 200 },
  );
}

export async function DELETE(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!id || !id.trim()) {
    return NextResponse.json(
      { error: "Analysis ID is required." },
      { status: 400 },
    );
  }

  const ownershipWhere = await resolveOwnershipWhere(id.trim(), request);
  if (!ownershipWhere) {
    return NextResponse.json(
      { error: "Authentication or active session required." },
      { status: 401 },
    );
  }

  const deleted = await prisma.careerGapAnalysis.deleteMany({
    where: ownershipWhere,
  });

  if (deleted.count === 0) {
    return NextResponse.json(
      { error: "Analysis record not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, id: id.trim() }, { status: 200 });
}
