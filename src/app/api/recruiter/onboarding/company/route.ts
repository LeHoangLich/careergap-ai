import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { formatSeoQuery } from "@/lib/seo-query";

const companyOnboardingSchema = z.object({
  name: z.string().trim().min(2).max(120),
  taxCode: z
    .string()
    .trim()
    .regex(
      /^\d{10}(-\d{3})?$/,
      "Invalid tax code format (10 digits or 10-3 digits).",
    ),
  address: z.string().trim().min(5).max(250),
  city: z
    .enum(["Ho Chi Minh", "Ha Noi", "Da Nang", "Remote"])
    .default("Ho Chi Minh"),
  companySize: z.string().trim().min(1).max(60),
  website: z
    .string()
    .trim()
    .url()
    .refine((val) => /^https?:\/\//i.test(val), {
      message: "Website URL must use http:// or https://.",
    })
    .optional()
    .or(z.literal("")),
  representativeName: z.string().trim().min(2).max(100),
  industry: z.string().trim().min(2).max(80).default("Software & Technology"),
});

function buildCompanySlug(name: string): string {
  const base = formatSeoQuery(name) || "company";
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base}-${suffix}`;
}

function buildLogoText(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  const letters = name.replace(/[^a-zA-Z0-9]/g, "");
  return (letters.slice(0, 2) || "CO").toUpperCase();
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if ("response" in auth) {
    return auth.response;
  }

  const { user } = auth;
  if (user.role !== "recruiter") {
    return NextResponse.json(
      { error: "Recruiter role is required." },
      { status: 403 },
    );
  }

  if (user.accountStatus === "registered") {
    return NextResponse.json(
      { error: "Please verify your email before declaring a company." },
      { status: 403 },
    );
  }

  if (user.accountStatus === "suspended") {
    return NextResponse.json(
      { error: "Your account is suspended." },
      { status: 403 },
    );
  }

  if (user.companyId) {
    return NextResponse.json(
      { error: "You are already linked to a company." },
      { status: 409 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = companyOnboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid company details.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const existingCompany = await prisma.company.findUnique({
    where: { taxCode: data.taxCode },
    select: { id: true, name: true, ownerId: true },
  });

  if (existingCompany) {
    if (existingCompany.ownerId === user.id) {
      return NextResponse.json(
        { error: "You already own this company." },
        { status: 409 },
      );
    }
    const joinRequest = await prisma.companyJoinRequest.upsert({
      where: {
        companyId_requesterId: {
          companyId: existingCompany.id,
          requesterId: user.id,
        },
      },
      update: { status: "pending", reviewedById: null },
      create: {
        companyId: existingCompany.id,
        requesterId: user.id,
        status: "pending",
      },
    });

    return NextResponse.json(
      {
        mode: "join_request_created",
        joinRequest,
        company: { id: existingCompany.id, name: existingCompany.name },
      },
      { status: 200 },
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        slug: buildCompanySlug(data.name),
        logoText: buildLogoText(data.name),
        name: data.name,
        taxCode: data.taxCode,
        address: data.address,
        city: data.city,
        companySize: data.companySize,
        website: data.website || null,
        representativeName: data.representativeName,
        industry: data.industry,
        description: `${data.name} (${data.industry}) — ${data.address}`,
        ownerId: user.id,
        verificationStatus: "unverified",
        isTopEmployer: false,
      },
    });

    await tx.user.update({
      where: { id: user.id },
      data: { companyId: company.id },
    });

    return company;
  });

  return NextResponse.json(
    { mode: "company_created", company: created },
    { status: 201 },
  );
}
