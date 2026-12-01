import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  const [verifications, auditLogs, recruiters] = await Promise.all([
    prisma.companyVerificationRequest.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        companyId: true,
        submittedById: true,
        documentName: true,
        documentMime: true,
        status: true,
        rejectionReason: true,
        reviewedAt: true,
        createdAt: true,
        company: {
          select: {
            id: true,
            name: true,
            slug: true,
            taxCode: true,
            address: true,
            city: true,
            website: true,
            representativeName: true,
            verificationStatus: true,
            ownerId: true,
          },
        },
        submittedBy: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            accountStatus: true,
          },
        },
      },
    }),
    prisma.adminAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        admin: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.user.findMany({
      where: { role: "recruiter" },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        accountStatus: true,
        suspendedReason: true,
        company: {
          select: {
            id: true,
            name: true,
            taxCode: true,
            verificationStatus: true,
          },
        },
      },
    }),
  ]);

  return NextResponse.json({ verifications, auditLogs, recruiters });
}
