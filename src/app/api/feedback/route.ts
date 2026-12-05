import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { consumeFeedbackRateLimit, extractClientIp } from "@/lib/rate-limit";

const feedbackSchema = z.object({
  topic: z
    .string()
    .trim()
    .min(1, "Topic is required.")
    .max(120, "Topic must be at most 120 characters."),
  email: z.string().trim().email("Please provide a valid email address."),
  rating: z.number().int().min(1).max(5).default(5),
  detail: z
    .string()
    .trim()
    .min(5, "Feedback detail must be between 5 and 1000 characters.")
    .max(1000, "Feedback detail must be between 5 and 1000 characters."),
});

export async function POST(request: Request) {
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

  const parsed = feedbackSchema.safeParse(rawBody);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? "Invalid feedback submission.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const rate = await consumeFeedbackRateLimit({
    ip: extractClientIp(request),
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Too many feedback submissions today. Please try again later.",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const record = await prisma.feedback.create({
    data: {
      topic: parsed.data.topic,
      email: parsed.data.email,
      rating: parsed.data.rating,
      detail: parsed.data.detail,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      feedbackId: record.id,
    },
    { status: 201 },
  );
}
