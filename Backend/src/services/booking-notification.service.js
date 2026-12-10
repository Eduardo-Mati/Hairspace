import communicationModel from "../models/communication.model.js";
import { sendNotificationEmail } from "./resend-email.service.js";

const STATUS_LABELS = {
  pending: "aguardando confirmação",
  confirmed: "confirmada",
  rejected: "recusada",
  reschedule_proposed: "com proposta de remarcação",
  cancelled: "cancelada",
  completed: "concluída",
};

export async function notifyBookingChange(booking, type, details = {}) {
  if (!booking?.id) return;

  const participant = await communicationModel.findMessageParticipant(
    booking.id,
    booking.client_user_id,
  );
  if (!participant) return;

  const recipientIds = new Set([
    participant.client_user_id,
    participant.professional_user_id,
  ].filter(Boolean));

  const date = booking.booking_date
    ? String(booking.booking_date).slice(0, 10)
    : "";
  const time = booking.booking_time ? String(booking.booking_time).slice(0, 5) : "";
  const statusText = STATUS_LABELS[booking.status] || booking.status;
  const title = `Agendamento ${statusText}`;
  const body = [
    `Seu agendamento ficou ${statusText}.`,
    date && time ? `Data: ${date} às ${time}.` : null,
    details.message || null,
  ].filter(Boolean).join(" ");

  for (const userId of recipientIds) {
    const notification = await communicationModel.createNotification({
      userId,
      bookingId: booking.id,
      type,
      title,
      body,
    });
    await sendNotificationEmail(notification).catch(() => undefined);
  }
}
