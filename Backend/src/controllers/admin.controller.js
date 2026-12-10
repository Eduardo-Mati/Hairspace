import bookingsModel from "../models/bookings.model.js";
import barbershopsModel from "../models/barbershops.model.js";
import { notifyBookingChange } from "../services/booking-notification.service.js";

const STATUS_ACTIONS = {
  confirmed: "confirm",
  rejected: "reject",
  reschedule_proposed: "propose",
  completed: "complete",
};
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function getUserId(req) {
  const id = Number(req.user?.id ?? req.user?.sub);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validDate(date) {
  const match = typeof date === "string"
    ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
    : null;
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day;
}

function getMonthRange(month) {
  const match = typeof month === "string" ? /^(\d{4})-(\d{2})$/.exec(month) : null;
  if (!match) return null;
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) return null;
  const start = `${match[1]}-${match[2]}-01`;
  const next = new Date(Date.UTC(year, monthNumber, 1));
  const end = [
    next.getUTCFullYear(),
    String(next.getUTCMonth() + 1).padStart(2, "0"),
    "01",
  ].join("-");
  return { start, end };
}

export async function getAdminBarbershop(req, res, next) {
  try {
    const ownerId = getUserId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Token sem identificador de usuário válido." });
    }

    const barbershop = await barbershopsModel.findByOwnerId(ownerId);
    if (!barbershop) {
      return res.status(404).json({ message: "Barbearia não encontrada." });
    }
    res.json(barbershop);
  } catch (err) {
    next(err);
  }
}

export async function patchAdminBarbershop(req, res, next) {
  try {
    const ownerId = getUserId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Token sem identificador de usuário válido." });
    }

    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body)
      ? req.body
      : {};
    const fields = {};

    if (Object.hasOwn(body, "name")) {
      if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120) {
        return res.status(400).json({ message: "Nome inválido." });
      }
      fields.name = body.name.trim();
    }

    for (const field of ["primary_color", "accent_color"]) {
      if (Object.hasOwn(body, field)) {
        if (typeof body[field] !== "string" || !COLOR_PATTERN.test(body[field])) {
          return res.status(400).json({ message: `Cor inválida em ${field}; use #RRGGBB.` });
        }
        fields[field] = body[field];
      }
    }

    const homeRates = [
      ["home_rate_cents_per_km", 0, 100000],
      ["home_min_fee_cents", 0, 1000000],
      ["home_max_distance_meters", 1, 100000],
    ];
    for (const [field, minimum, maximum] of homeRates) {
      if (Object.hasOwn(body, field)) {
        if (
          !Number.isSafeInteger(body[field])
          || body[field] < minimum
          || body[field] > maximum
        ) {
          return res.status(400).json({ message: `Valor inválido em ${field}.` });
        }
        fields[field] = body[field];
      }
    }

    if (Object.keys(fields).length === 0) {
      return res.status(400).json({
        message: "Informe ao menos um campo permitido para atualizar a barbearia.",
      });
    }

    const barbershop = await barbershopsModel.updateByOwnerId(ownerId, fields);
    if (!barbershop) {
      return res.status(404).json({ message: "Barbearia não encontrada." });
    }
    res.json(barbershop);
  } catch (err) {
    next(err);
  }
}

export async function listAdminBookings(req, res, next) {
  try {
    const ownerId = getUserId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Token sem identificador de usuário válido." });
    }
    const monthRange = getMonthRange(req.query.month);
    if (validDate(req.query.date) && !req.query.month) {
      const bookings = await bookingsModel.findBookingsByOwnerIdAndDate(
        ownerId,
        req.query.date,
      );
      return res.json(bookings);
    }
    if (!monthRange || req.query.date) {
      return res.status(400).json({
        message: "Informe date=AAAA-MM-DD ou month=AAAA-MM.",
      });
    }

    const bookings = await bookingsModel.findBookingsByOwnerIdInRange(
      ownerId,
      monthRange.start,
      monthRange.end,
    );
    res.json(bookings);
  } catch (err) {
    next(err);
  }
}

export async function getAdminEarnings(req, res, next) {
  try {
    const ownerId = getUserId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Token sem identificador de usuário válido." });
    }
    const monthRange = getMonthRange(req.query.month);
    if (!monthRange) {
      return res.status(400).json({ message: "Informe o mês no formato AAAA-MM." });
    }
    const earnings = await bookingsModel.findEarningsForOwner(
      ownerId,
      monthRange.start,
      monthRange.end,
    );
    res.json({ month: req.query.month, ...earnings });
  } catch (err) {
    next(err);
  }
}

export async function patchAdminBookingStatus(req, res, next) {
  try {
    const ownerId = getUserId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Token sem identificador de usuário válido." });
    }

    const bookingId = Number(req.params.id);
    if (!Number.isSafeInteger(bookingId) || bookingId < 1) {
      return res.status(400).json({ message: "Identificador de reserva inválido." });
    }

    const {
      status,
      proposed_date: proposedDate,
      proposed_time: proposedTime,
    } = req.body ?? {};
    if (!STATUS_ACTIONS[status]) {
      return res.status(400).json({ message: "Status inválido." });
    }
    if (
      status === "reschedule_proposed"
      && (
        !validDate(proposedDate)
        || typeof proposedTime !== "string"
        || !/^([01]\d|2[0-3]):[0-5]\d$/.test(proposedTime)
      )
    ) {
      return res.status(400).json({ message: "Informe a nova data e o novo horário." });
    }

    const result = await bookingsModel.updateBookingForAdmin({
      bookingId,
      userId: ownerId,
      action: STATUS_ACTIONS[status],
      proposedDate,
      proposedTime,
    });
    if (result.reason === "not_found") {
      return res.status(404).json({ message: "Agendamento não encontrado." });
    }
    if (result.reason === "slot_unavailable") {
      return res.status(409).json({ message: "O novo horário não está disponível." });
    }
    if (result.reason === "appointment_not_ended") {
      return res.status(409).json({ message: "O atendimento ainda não terminou." });
    }
    if (result.reason) {
      return res.status(409).json({ message: "A reserva não permite essa alteração." });
    }
    await notifyBookingChange(result.booking, `booking_${status}`);
    res.json(result.booking);
  } catch (err) {
    next(err);
  }
}
