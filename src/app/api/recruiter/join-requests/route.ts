import { NextResponse } from "next/server";
import { requireRecruiter } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await requireRecruiter(request);
  if ("response" in auth) {
    return auth.response;
  }

  const company = await prisma.company.findUnique({
    where: { id: auth.user.companyId },
    select: { id: true, ownerId: true },
  });

  if (!company) {
    return NextResponse.json({ error: "Company not found." }, { status: 404 });
  }

  if (company.ownerId !== auth.user.id) {
    return NextResponse.json(
      { error: "Only the company owner can view join requests." },
      { status: 403 },
    );
  }

  const joinRequests = await prisma.companyJoinRequest.findMany({
    where: { companyId: company.id },
    orderBy: { createdAt: "desc" },
    include: {
      requester: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
        },
      },
    },
  });

  return NextResponse.json({ joinRequests }, { status: 200 });
}
