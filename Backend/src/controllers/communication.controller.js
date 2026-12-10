import communicationModel from "../models/communication.model.js";

function currentUserId(req) {
  const id = Number(req.user?.id ?? req.user?.sub);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function listNotifications(req, res, next) {
  try {
    const userId = currentUserId(req);
    if (!userId) return res.status(401).json({ message: "Autenticação necessária." });
    res.json(await communicationModel.findNotifications(userId));
  } catch (error) {
    next(error);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const userId = currentUserId(req);
    const notificationId = Number(req.params.id);
    if (!userId) return res.status(401).json({ message: "Autenticação necessária." });
    if (!Number.isSafeInteger(notificationId) || notificationId < 1) {
      return res.status(400).json({ message: "Notificação inválida." });
    }
    const notification = await communicationModel.markNotificationRead(
      notificationId,
      userId,
    );
    if (!notification) return res.status(404).json({ message: "Notificação não encontrada." });
    res.json(notification);
  } catch (error) {
    next(error);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    const userId = currentUserId(req);
    if (!userId) return res.status(401).json({ message: "Autenticação necessária." });
    await communicationModel.markAllNotificationsRead(userId);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}

export async function listBookingMessages(req, res, next) {
  try {
    const userId = currentUserId(req);
    const bookingId = Number(req.params.bookingId);
    if (!userId) return res.status(401).json({ message: "Autenticação necessária." });
    if (!Number.isSafeInteger(bookingId) || bookingId < 1) {
      return res.status(400).json({ message: "Reserva inválida." });
    }
    const participant = await communicationModel.findMessageParticipant(bookingId, userId);
    if (!participant) return res.status(404).json({ message: "Conversa não encontrada." });
    res.json(await communicationModel.listMessages(bookingId));
  } catch (error) {
    next(error);
  }
}

export async function postBookingMessage(req, res, next) {
  try {
    const userId = currentUserId(req);
    const bookingId = Number(req.params.bookingId);
    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    if (!userId) return res.status(401).json({ message: "Autenticação necessária." });
    if (!Number.isSafeInteger(bookingId) || bookingId < 1) {
      return res.status(400).json({ message: "Reserva inválida." });
    }
    if (body.length < 1 || body.length > 2000) {
      return res.status(400).json({ message: "A mensagem deve ter entre 1 e 2000 caracteres." });
    }
    const participant = await communicationModel.findMessageParticipant(bookingId, userId);
    if (!participant) return res.status(404).json({ message: "Conversa não encontrada." });
    if (["cancelled", "completed", "rejected"].includes(participant.status)) {
      return res.status(409).json({ message: "Esta conversa está encerrada." });
    }
    res.status(201).json(await communicationModel.addMessage(bookingId, userId, body));
  } catch (error) {
    next(error);
  }
}
