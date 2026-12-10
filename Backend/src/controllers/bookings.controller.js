import bookingsModel from '../models/bookings.model.js';
import barbershopsModel from '../models/barbershops.model.js';
import professionalsModel from '../models/professionals.model.js';
import servicesModel from '../models/services.model.js';
import usersModel from '../models/users.model.js';
import { estimateHomeService } from '../services/home-estimate.service.js';
import { notifyBookingChange } from '../services/booking-notification.service.js';

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function getUserId(req) {
  const id = Number(req.user?.id ?? req.user?.sub);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function isValidDate(value) {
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

function mapTransitionResult(result, res) {
  if (result.reason === 'not_found') {
    return res.status(404).json({ message: 'Agendamento não encontrado.' });
  }
  if (result.reason === 'slot_unavailable') {
    return res.status(409).json({ message: 'O novo horário não está disponível.' });
  }
  if (result.reason === 'cancellation_deadline_passed') {
    return res.status(409).json({ message: 'O horário do atendimento já começou.' });
  }
  if (result.reason) {
    return res.status(409).json({ message: 'A reserva não permite essa alteração.' });
  }
  return res.json(result.booking);
}

export async function postBooking(req, res, next) {
  try {
    const userId = getUserId(req);
    const {
      date,
      time,
      location,
      barbershop_id: barbershopIdInput,
      service_id: serviceIdInput,
      professional_id: professionalIdInput,
      home_address: homeAddressInput,
    } = req.body ?? {};
    const barbershopId = parseId(barbershopIdInput);
    const serviceId = parseId(serviceIdInput);
    const professionalId = parseId(professionalIdInput);

    if (!userId || !barbershopId || !serviceId || !professionalId) {
      return res.status(400).json({
        message: 'Informe barbearia, serviço e profissional válidos.',
      });
    }
    if (
      !isValidDate(date)
      || typeof time !== 'string'
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    ) {
      return res.status(400).json({ message: 'Informe uma data e horário válidos.' });
    }
    if (!['barbershop', 'home'].includes(location)) {
      return res.status(400).json({ message: 'Local de atendimento inválido.' });
    }

    const user = await usersModel.findUserById(userId);
    if (!user || user.role !== 'client' || !user.phone) {
      return res.status(401).json({ message: 'A conta do cliente não está disponível.' });
    }

    const barbershop = await barbershopsModel.findActiveById(barbershopId);
    if (!barbershop) {
      return res.status(404).json({ message: 'Barbearia não encontrada.' });
    }
    const service = await servicesModel.findServiceById(serviceId);
    if (!service || !service.active || service.barbershop_id !== barbershopId) {
      return res.status(400).json({
        message: 'O serviço não existe, está inativo ou não pertence à barbearia informada.',
      });
    }
    const professionals = await professionalsModel.findPublicByService(
      barbershopId,
      serviceId,
    );
    if (!professionals.some((professional) => professional.id === professionalId)) {
      return res.status(400).json({
        message: 'O profissional não atende esse serviço nesta barbearia.',
      });
    }

    let homeAddress = null;
    let routeDistanceMeters = null;
    let homeFeeCents = 0;
    if (location === 'home') {
      homeAddress = typeof homeAddressInput === 'string'
        ? homeAddressInput.trim()
        : user.address?.trim();
      if (!homeAddress || homeAddress.length > 500) {
        return res.status(400).json({ message: 'Informe um endereço válido para atendimento.' });
      }
      const estimate = await estimateHomeService(barbershop, homeAddress);
      routeDistanceMeters = estimate.distance_meters;
      homeFeeCents = estimate.home_fee_cents;
    }

    const booking = await bookingsModel.createBooking({
      barbershopId,
      serviceId,
      professionalId,
      clientUserId: userId,
      clientName: user.name,
      clientPhone: user.phone,
      date,
      time,
      location,
      homeAddress,
      routeDistanceMeters,
      homeFeeCents,
      priceCents: service.price_cents,
      durationMinutes: service.duration_minutes,
    });
    if (!booking) {
      return res.status(409).json({ message: 'O horário não está mais disponível.' });
    }
    await notifyBookingChange(booking, 'booking_created');
    res.status(201).json(booking);
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    next(error);
  }
}

export async function getAvailableSlots(req, res, next) {
  try {
    const barbershopId = parseId(req.query.barbershop_id);
    const serviceId = parseId(req.query.service_id);
    const professionalId = parseId(req.query.professional_id);
    const { date } = req.query;
    if (!barbershopId || !serviceId || !professionalId || !isValidDate(date)) {
      return res.status(400).json({
        message: 'Informe barbershop_id, service_id, professional_id e uma data válida.',
      });
    }

    const barbershop = await barbershopsModel.findActiveById(barbershopId);
    if (!barbershop) {
      return res.status(404).json({ message: 'Barbearia não encontrada.' });
    }
    const service = await servicesModel.findServiceById(serviceId);
    if (!service || !service.active || service.barbershop_id !== barbershopId) {
      return res.status(400).json({ message: 'Serviço inválido para essa barbearia.' });
    }
    const professionals = await professionalsModel.findPublicByService(
      barbershopId,
      serviceId,
    );
    if (!professionals.some((professional) => professional.id === professionalId)) {
      return res.status(400).json({ message: 'Profissional inválido para esse serviço.' });
    }

    const slots = await bookingsModel.findAvailableSlots({
      barbershopId,
      serviceId,
      professionalId,
      date,
    });
    const times = slots.map((slot) => slot.time);
    const available = slots
      .filter((slot) => slot.available)
      .map((slot) => slot.time);
    res.json({
      date,
      professional_id: professionalId,
      slots: times,
      available,
      taken: times.filter((slot) => !available.includes(slot)),
    });
  } catch (error) {
    next(error);
  }
}

export async function postHomeEstimate(req, res, next) {
  try {
    const barbershopId = parseId(req.body?.barbershop_id);
    const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
    if (!barbershopId || !address || address.length > 500) {
      return res.status(400).json({ message: 'Informe barbearia e endereço válidos.' });
    }
    const barbershop = await barbershopsModel.findActiveById(barbershopId);
    if (!barbershop) {
      return res.status(404).json({ message: 'Barbearia não encontrada.' });
    }
    const estimate = await estimateHomeService(barbershop, address);
    res.json(estimate);
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    next(error);
  }
}

export async function getBooking(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const { code } = req.query;
    if (!id || typeof code !== 'string' || !code) {
      return res.status(400).json({
        message: 'Informe um identificador e código de confirmação válidos.',
      });
    }
    const booking = await bookingsModel.findBookingByIdAndCode(id, code);
    if (!booking) {
      return res.status(404).json({ message: 'Agendamento não encontrado.' });
    }
    res.json(booking);
  } catch (error) {
    next(error);
  }
}

export async function listClientBookings(req, res, next) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ message: 'Token sem identificador de usuário válido.' });
    }
    res.json(await bookingsModel.findClientBookings(userId));
  } catch (error) {
    next(error);
  }
}

export async function patchClientBooking(req, res, next) {
  try {
    const userId = getUserId(req);
    const bookingId = parseId(req.params.id);
    if (!userId || !bookingId) {
      return res.status(400).json({ message: 'Identificador de reserva inválido.' });
    }
    const result = await bookingsModel.cancelBookingForClient(bookingId, userId);
    if (!result.reason && result.booking) {
      await notifyBookingChange(result.booking, 'booking_cancelled');
    }
    return mapTransitionResult(result, res);
  } catch (error) {
    next(error);
  }
}

export async function postClientRescheduleResponse(req, res, next) {
  try {
    const userId = getUserId(req);
    const bookingId = parseId(req.params.id);
    const { accept } = req.body ?? {};
    if (!userId || !bookingId || typeof accept !== 'boolean') {
      return res.status(400).json({ message: 'Informe uma resposta válida à remarcação.' });
    }
    const result = await bookingsModel.respondToReschedule(bookingId, userId, accept);
    if (!result.reason && result.booking) {
      await notifyBookingChange(
        result.booking,
        accept ? 'reschedule_accepted' : 'reschedule_rejected',
      );
    }
    return mapTransitionResult(result, res);
  } catch (error) {
    next(error);
  }
}
