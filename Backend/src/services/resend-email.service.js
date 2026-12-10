import communicationModel from "../models/communication.model.js";

export async function sendNotificationEmail(notification) {
  const recipient = await communicationModel.findUserForEmail(notification.user_id);
  if (!recipient?.email) {
    await communicationModel.updateEmailStatus(
      notification.id,
      "not_requested",
    );
    return { status: "not_requested" };
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    await communicationModel.updateEmailStatus(
      notification.id,
      "not_requested",
    );
    return { status: "not_requested" };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipient.email],
        subject: notification.title,
        text: notification.body,
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    if (!response.ok) {
      const detail = await response.text();
      await communicationModel.updateEmailStatus(
        notification.id,
        "failed",
        `Resend respondeu ${response.status}: ${detail.slice(0, 500)}`,
      );
      return { status: "failed" };
    }

    await communicationModel.updateEmailStatus(notification.id, "sent");
    return { status: "sent" };
  } catch (error) {
    await communicationModel.updateEmailStatus(
      notification.id,
      "failed",
      error instanceof Error ? error.message : "Falha ao enviar e-mail.",
    );
    return { status: "failed" };
  }
}
