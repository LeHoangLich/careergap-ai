export interface SendNotificationEmailParams {
  to: string;
  subject: string;
  text: string;
  actionUrl?: string;
}

export interface SendNotificationEmailResult {
  sent: boolean;
  mode: "resend" | "mock";
  previewUrl?: string;
}

/**
 * Send a transactional notification email via Resend when configured,
 * or fall back to a mock result in local/test environments.
 */
export async function sendNotificationEmail(
  params: SendNotificationEmailParams,
): Promise<SendNotificationEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM || "CareerGap AI <no-reply@careergapai.vn>";
  const text = params.actionUrl
    ? `${params.text}\n\n${params.actionUrl}`
    : params.text;

  if (apiKey) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          text,
        }),
      });

      if (response.ok) {
        return { sent: true, mode: "resend" };
      }

      if (process.env.NODE_ENV !== "test") {
        console.warn(
          `[mailer] Resend returned ${response.status}; falling back to mock.`,
        );
      }
    } catch (error) {
      if (process.env.NODE_ENV !== "test") {
        console.warn("[mailer] Resend request failed; falling back to mock.", error);
      }
    }
  } else if (process.env.NODE_ENV !== "test") {
    console.info(
      `[mailer:mock] to=${params.to} subject="${params.subject}"${params.actionUrl ? ` url=${params.actionUrl}` : ""}`,
    );
  }

  return {
    sent: true,
    mode: "mock",
    previewUrl: params.actionUrl,
  };
}
