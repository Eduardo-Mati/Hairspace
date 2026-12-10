import bcrypt from 'bcrypt';
import barbershopsModel from '../models/barbershops.model.js';
import bookingsModel from '../models/bookings.model.js';
import model from '../models/professionals.model.js';
import { notifyBookingChange } from '../services/booking-notification.service.js';

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function getUserId(req) {
  const id = Number(req.user?.id ?? req.user?.sub);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function normalizePhone(value) {
  if (typeof value !== 'string' || !/^[0-9()\s.-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, '');
  return /^\d{10,11}$/.test(digits) ? digits : null;
}

function minutes(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    return null;
  }
  const [hours, mins] = value.split(':').map(Number);
  return hours * 60 + mins;
}

function validDate(value) {
  const match = typeof value === 'string'
    ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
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
  const match = typeof month === 'string' ? /^(\d{4})-(\d{2})$/.exec(month) : null;
  if (!match) return null;
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) return null;
  const next = new Date(Date.UTC(year, monthNumber, 1));
  return {
    start: `${match[1]}-${match[2]}-01`,
    end: [
      next.getUTCFullYear(),
      String(next.getUTCMonth() + 1).padStart(2, '0'),
      '01',
    ].join('-'),
  };
}

function parseSchedules(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 14) return null;
  const parsed = [];

  for (const entry of value) {
    const day = entry?.day_of_week;
    const start = minutes(entry?.start_time);
    const end = minutes(entry?.end_time);
    if (
      !Number.isInteger(day) || day < 0 || day > 6
      || start === null || end === null || start >= end
      || start % 30 !== 0 || end % 30 !== 0
      || !Array.isArray(entry.breaks ?? [])
    ) {
      return null;
    }

    const breaks = (entry.breaks ?? []).map((pause) => {
      const breakStart = minutes(pause?.start_time);
      const breakEnd = minutes(pause?.end_time);
      return {
        start_time: pause?.start_time,
        end_time: pause?.end_time,
        start: breakStart,
        end: breakEnd,
      };
    });
    if (breaks.some((pause) => (
      pause.start === null
      || pause.end === null
      || pause.start >= pause.end
      || pause.start < start
      || pause.end > end
    ))) {
      return null;
    }
    breaks.sort((left, right) => left.start - right.start);
    if (breaks.some((pause, index) => index > 0 && breaks[index - 1].end > pause.start)) {
      return null;
    }

    parsed.push({
      day_of_week: day,
      start_time: entry.start_time,
      end_time: entry.end_time,
      start,
      end,
      breaks: breaks.map(({ start_time, end_time }) => ({ start_time, end_time })),
    });
  }

  parsed.sort((left, right) => (
    left.day_of_week - right.day_of_week || left.start - right.start
  ));
  if (parsed.some((entry, index) => (
    index > 0
    && parsed[index - 1].day_of_week === entry.day_of_week
    && parsed[index - 1].end > entry.start
  ))) {
    return null;
  }
  return parsed.map(({ day_of_week, start_time, end_time, breaks }) => ({
    day_of_week,
    start_time,
    end_time,
    breaks,
  }));
}

export async function listBarbershopProfessionals(req, res, next) {
  try {
    const barbershopId = parseId(req.params.id);
    const serviceId = parseId(req.query.service_id);
    if (!barbershopId || !serviceId) {
      return res.status(400).json({ message: 'Informe barbearia e serviço válidos.' });
    }

    const barbershop = await barbershopsModel.findActiveByIdWithServices(barbershopId);
    if (!barbershop) {
      return res.status(404).json({ message: 'Barbearia não encontrada.' });
    }
    if (!barbershop.services.some((service) => service.id === serviceId)) {
      return res.status(404).json({ message: 'Serviço não encontrado nesta barbearia.' });
    }
    res.json(await model.findPublicByService(barbershopId, serviceId));
  } catch (error) {
    next(error);
  }
}

export async function listAdminProfessionals(req, res, next) {
  try {
    const ownerId = getUserId(req);
    if (!ownerId) {
      return res.status(401).json({ message: 'Token sem identificador de usuário válido.' });
    }
    res.json(await model.findByOwnerId(ownerId));
  } catch (error) {
    next(error);
  }
}

export async function createAdminProfessional(req, res, next) {
  try {
    const ownerId = getUserId(req);
    if (!ownerId) {
      return res.status(401).json({ message: 'Token sem identificador de usuário válido.' });
    }

    const body = req.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const phone = normalizePhone(body.phone);
    const password = body.password;
    const serviceIds = Array.isArray(body.service_ids)
      ? body.service_ids.map(parseId)
      : null;
    const schedules = parseSchedules(body.schedules);
    if (
      !name || name.length > 120 || !phone
      || typeof password !== 'string'
      || Buffer.byteLength(password, 'utf8') < 8
      || Buffer.byteLength(password, 'utf8') > 72
      || !Array.isArray(serviceIds)
      || serviceIds.length === 0
      || serviceIds.some((id) => !id)
      || new Set(serviceIds).size !== serviceIds.length
      || !schedules
    ) {
      return res.status(400).json({
        message: 'Informe nome, telefone, senha, serviços e horários válidos.',
      });
    }

    const barbershop = await barbershopsModel.findByOwnerId(ownerId);
    if (!barbershop) {
      return res.status(404).json({ message: 'Barbearia não encontrada.' });
    }
    if (!await model.hasServicesInBarbershop(barbershop.id, serviceIds)) {
      return res.status(400).json({
        message: 'Os serviços devem estar ativos e pertencer à sua barbearia.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const professional = await model.createForOwner(ownerId, {
      name,
      phone,
      passwordHash,
      serviceIds,
      schedules,
    });
    if (!professional) {
      return res.status(404).json({ message: 'Barbearia não encontrada.' });
    }
    res.status(201).json(professional);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'Este telefone já está cadastrado.' });
    }
    next(error);
  }
}

export async function patchAdminProfessional(req, res, next) {
  try {
    const ownerId = getUserId(req);
    const professionalId = parseId(req.params.id);
    const body = req.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const serviceIds = Array.isArray(body.service_ids)
      ? body.service_ids.map(parseId)
      : null;
    const schedules = parseSchedules(body.schedules);
    const photoUrl = body.photo_url === null || body.photo_url === ''
      ? null
      : body.photo_url;
    const description = body.description === null || body.description === ''
      ? null
      : body.description;
    let validPhotoUrl = photoUrl === null;
    if (typeof photoUrl === 'string' && photoUrl.length <= 2048) {
      try {
        const url = new URL(photoUrl);
        validPhotoUrl = ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname);
      } catch {
        validPhotoUrl = false;
      }
    }

    if (
      !ownerId || !professionalId || !name || name.length > 120
      || !validPhotoUrl
      || (description !== null && (typeof description !== 'string' || description.trim().length > 1000))
      || typeof body.active !== 'boolean'
      || !Array.isArray(serviceIds) || serviceIds.length === 0
      || serviceIds.some((id) => !id)
      || new Set(serviceIds).size !== serviceIds.length
      || !schedules
    ) {
      return res.status(400).json({ message: 'Informe os dados válidos do profissional.' });
    }

    const barbershop = await barbershopsModel.findByOwnerId(ownerId);
    if (!barbershop) {
      return res.status(404).json({ message: 'Barbearia não encontrada.' });
    }
    if (!await model.belongsToOwner(ownerId, professionalId)) {
      return res.status(404).json({ message: 'Profissional não encontrado nesta barbearia.' });
    }
    if (!await model.hasServicesInBarbershop(barbershop.id, serviceIds)) {
      return res.status(400).json({
        message: 'Os serviços devem estar ativos e pertencer à sua barbearia.',
      });
    }
    const updated = await model.updateForOwner(ownerId, professionalId, {
      name,
      photoUrl,
      description: description?.trim() || null,
      active: body.active,
      serviceIds,
      schedules,
      barbershopId: barbershop.id,
    });
    if (!updated) {
      return res.status(404).json({ message: 'Profissional não encontrado nesta barbearia.' });
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
}

export async function listProfessionalBookings(req, res, next) {
  try {
    const userId = getUserId(req);
    const date = req.query.date;
    const monthRange = getMonthRange(req.query.month);
    if (!userId) {
      return res.status(400).json({ message: 'Informe uma data válida no formato AAAA-MM-DD.' });
    }
    if (validDate(date) && !req.query.month) {
      return res.json(
        await bookingsModel.findBookingsByProfessionalUserIdAndDate(userId, date),
      );
    }
    if (!monthRange || date) {
      return res.status(400).json({ message: 'Informe date=AAAA-MM-DD ou month=AAAA-MM.' });
    }
    const bookings = await bookingsModel.findBookingsByProfessionalUserIdInRange(
      userId,
      monthRange.start,
      monthRange.end,
    );
    res.json(bookings);
  } catch (error) {
    next(error);
  }
}

export async function getProfessionalEarnings(req, res, next) {
  try {
    const userId = getUserId(req);
    const monthRange = getMonthRange(req.query.month);
    if (!userId || !monthRange) {
      return res.status(400).json({ message: 'Informe o mês no formato AAAA-MM.' });
    }
    const earnings = await bookingsModel.findEarningsForProfessional(
      userId,
      monthRange.start,
      monthRange.end,
    );
    res.json({ month: req.query.month, ...earnings });
  } catch (error) {
    next(error);
  }
}

export async function patchProfessionalBooking(req, res, next) {
  try {
    const userId = getUserId(req);
    const bookingId = parseId(req.params.id);
    const { status, proposed_date: proposedDate, proposed_time: proposedTime } = req.body ?? {};
    const actions = {
      confirmed: 'confirm',
      rejected: 'reject',
      reschedule_proposed: 'propose',
      completed: 'complete',
    };
    if (!userId || !bookingId || !actions[status]) {
      return res.status(400).json({ message: 'Ação ou identificador da reserva inválido.' });
    }
    if (
      status === 'reschedule_proposed'
      && (
        typeof proposedDate !== 'string'
        || !validDate(proposedDate)
        || typeof proposedTime !== 'string'
        || !/^([01]\d|2[0-3]):[0-5]\d$/.test(proposedTime)
      )
    ) {
      return res.status(400).json({ message: 'Informe a nova data e o novo horário.' });
    }

    const result = await bookingsModel.updateBookingForProfessional({
      bookingId,
      userId,
      action: actions[status],
      proposedDate,
      proposedTime,
    });
    if (result.reason === 'not_found') {
      return res.status(404).json({ message: 'Agendamento não encontrado.' });
    }
    if (result.reason === 'slot_unavailable') {
      return res.status(409).json({ message: 'O novo horário não está disponível.' });
    }
    if (result.reason === 'appointment_not_ended') {
      return res.status(409).json({ message: 'O atendimento ainda não terminou.' });
    }
    if (result.reason) {
      return res.status(409).json({ message: 'A reserva não permite essa alteração.' });
    }
    await notifyBookingChange(result.booking, `booking_${status}`);
    res.json(result.booking);
  } catch (error) {
    next(error);
  }
}

function parseLocalDateTime(value) {
  const match = typeof value === 'string'
    ? /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
    : null;
  if (!match || !validDate(match[1])) return null;
  return {
    date: match[1],
    minutes: Number(match[2]) * 60 + Number(match[3]),
    sql: `${match[1]} ${match[2]}:${match[3]}:00`,
  };
}

export async function listProfessionalUnavailability(req, res, next) {
  try {
    const userId = getUserId(req);
    const range = getMonthRange(req.query.month);
    if (!userId || !range) {
      return res.status(400).json({ message: 'Informe o mês no formato AAAA-MM.' });
    }
    res.json(await model.findUnavailabilityByUserAndRange(
      userId,
      range.start,
      range.end,
    ));
  } catch (error) {
    next(error);
  }
}

export async function createProfessionalUnavailability(req, res, next) {
  try {
    const userId = getUserId(req);
    const body = req.body ?? {};
    const startsAt = parseLocalDateTime(body.starts_at);
    const endsAt = parseLocalDateTime(body.ends_at);
    const reason = body.reason === undefined || body.reason === ''
      ? null
      : typeof body.reason === 'string' && body.reason.trim().length <= 240
        ? body.reason.trim()
        : undefined;
    if (
      !userId || !startsAt || !endsAt
      || startsAt.sql >= endsAt.sql
      || reason === undefined
    ) {
      return res.status(400).json({ message: 'Informe um intervalo e motivo válidos.' });
    }
    const result = await model.createUnavailabilityForUser(userId, {
      startsAt: startsAt.sql,
      endsAt: endsAt.sql,
      reason,
    });
    if (result.reason === 'not_found') {
      return res.status(404).json({ message: 'Perfil profissional não encontrado.' });
    }
    if (result.reason === 'booking_conflict') {
      return res.status(409).json({
        message: 'O intervalo coincide com um agendamento ativo e não pode ser bloqueado.',
      });
    }
    res.status(201).json(result.unavailability);
  } catch (error) {
    next(error);
  }
}

export async function deleteProfessionalUnavailability(req, res, next) {
  try {
    const userId = getUserId(req);
    const unavailabilityId = parseId(req.params.id);
    if (!userId || !unavailabilityId) {
      return res.status(400).json({ message: 'Identificador inválido.' });
    }
    const deleted = await model.deleteUnavailabilityForUser(userId, unavailabilityId);
    if (!deleted) return res.status(404).json({ message: 'Bloqueio não encontrado.' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
