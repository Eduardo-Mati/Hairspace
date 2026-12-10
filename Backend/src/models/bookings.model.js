import crypto from 'node:crypto';
import { pool } from '../config/db.js';

const BOOKING_SELECT = `
  SELECT b.*,
         to_char(b.booking_date, 'YYYY-MM-DD') AS booking_date,
         to_char(b.booking_time, 'HH24:MI') AS booking_time,
         to_char(b.proposed_booking_date, 'YYYY-MM-DD') AS proposed_booking_date,
         to_char(b.proposed_booking_time, 'HH24:MI') AS proposed_booking_time,
         s.name AS service_name,
         p.id AS professional_id,
         u.name AS professional_name,
         bs.name AS barbershop_name,
         bs.timezone AS barbershop_timezone,
         COALESCE((
           SELECT json_agg(json_build_object(
             'id', e.id,
             'event_type', e.event_type,
             'from_status', e.from_status,
             'to_status', e.to_status,
             'details', e.details,
             'created_at', e.created_at
           ) ORDER BY e.created_at)
           FROM booking_events e
           WHERE e.booking_id = b.id
         ), '[]'::json) AS events
  FROM bookings b
  JOIN services s ON s.id = b.service_id
  JOIN barbershops bs ON bs.id = b.barbershop_id
  LEFT JOIN professionals p ON p.id = b.professional_id
  LEFT JOIN users u ON u.id = p.user_id
`;

const SLOT_SELECT = `
  WITH selected_service AS (
    SELECT s.duration_minutes
    FROM services s
    JOIN barbershops bs ON bs.id = s.barbershop_id
    JOIN professional_services ps ON ps.service_id = s.id
    JOIN professionals p ON p.id = ps.professional_id
    WHERE s.id = $2
      AND s.barbershop_id = $1
      AND s.active = TRUE
      AND bs.active = TRUE
      AND p.id = $3
      AND p.barbershop_id = $1
      AND p.active = TRUE
  ),
  schedule_slots AS (
    SELECT DISTINCT
           ps.professional_id,
           (ps.start_time + slots.slot_number * INTERVAL '30 minutes')::time AS slot_time,
           selected_service.duration_minutes,
           bs.timezone
    FROM selected_service
    JOIN professional_schedules ps ON TRUE
    JOIN professionals p ON p.id = ps.professional_id
    JOIN barbershops bs ON bs.id = p.barbershop_id
    CROSS JOIN LATERAL generate_series(
      0,
      FLOOR(
        (EXTRACT(EPOCH FROM (ps.end_time - ps.start_time)) / 60
          - selected_service.duration_minutes) / 30
      )::integer
    ) AS slots(slot_number)
    WHERE ps.day_of_week = EXTRACT(DOW FROM $4::date)
      AND p.id = $3
      AND p.barbershop_id = $1
      AND p.active = TRUE
  )
  SELECT to_char(candidate.slot_time, 'HH24:MI') AS time,
         candidate.professional_id,
         NOT EXISTS (
           SELECT 1
           FROM professional_breaks breaks
           JOIN professional_schedules break_schedule
             ON break_schedule.id = breaks.schedule_id
           WHERE break_schedule.professional_id = candidate.professional_id
             AND break_schedule.day_of_week = EXTRACT(DOW FROM $4::date)
             AND breaks.start_time < (
               candidate.slot_time + candidate.duration_minutes * INTERVAL '1 minute'
             )::time
             AND breaks.end_time > candidate.slot_time
         )
         AND NOT EXISTS (
           SELECT 1
           FROM professional_unavailability unavailability
           WHERE unavailability.professional_id = candidate.professional_id
             AND unavailability.starts_at < (
               $4::date + candidate.slot_time
                 + candidate.duration_minutes * INTERVAL '1 minute'
             )
             AND unavailability.ends_at > ($4::date + candidate.slot_time)
         )
         AND NOT EXISTS (
           SELECT 1
           FROM bookings b
           LEFT JOIN services booked_service ON booked_service.id = b.service_id
           WHERE b.barbershop_id = $1
             AND ($5::integer IS NULL OR b.id <> $5)
             AND b.status IN ('pending', 'confirmed', 'reschedule_proposed')
             AND (
               (
                 b.booking_date = $4::date
                 AND (
                   b.professional_id = candidate.professional_id
                   OR b.professional_id IS NULL
                 )
                 AND b.booking_time < (
                   candidate.slot_time + candidate.duration_minutes * INTERVAL '1 minute'
                 )::time
                 AND (
                   b.booking_time
                     + COALESCE(
                       b.duration_minutes_snapshot,
                       booked_service.duration_minutes
                     ) * INTERVAL '1 minute'
                 )::time > candidate.slot_time
               )
               OR (
                 b.professional_id = candidate.professional_id
                 AND b.status = 'reschedule_proposed'
                 AND b.proposed_booking_date = $4::date
                 AND b.proposed_booking_time < (
                   candidate.slot_time + candidate.duration_minutes * INTERVAL '1 minute'
                 )::time
                 AND (
                   b.proposed_booking_time
                     + COALESCE(
                       b.duration_minutes_snapshot,
                       booked_service.duration_minutes
                     ) * INTERVAL '1 minute'
                 )::time > candidate.slot_time
               )
             )
         )
         AND (($4::date + candidate.slot_time) AT TIME ZONE candidate.timezone)
             > CURRENT_TIMESTAMP AS available
  FROM schedule_slots candidate
  ORDER BY candidate.slot_time
`;

function getScopePredicate(scope, userId) {
  if (scope === 'admin') {
    return { clause: 'bs.owner_id = $2', values: [userId] };
  }
  if (scope === 'professional') {
    return { clause: 'p.user_id = $2', values: [userId] };
  }
  return { clause: 'b.client_user_id = $2', values: [userId] };
}

async function fetchScopedBooking(db, bookingId, scope, userId, lock = false) {
  const predicate = getScopePredicate(scope, userId);
  const result = await db.query(
    `${BOOKING_SELECT}
     WHERE b.id = $1 AND ${predicate.clause}
     ${lock ? 'FOR UPDATE OF b' : ''}`,
    [bookingId, ...predicate.values],
  );
  return result.rows[0] ?? null;
}

async function fetchBookingById(db, bookingId) {
  const result = await db.query(
    `${BOOKING_SELECT} WHERE b.id = $1`,
    [bookingId],
  );
  return result.rows[0] ?? null;
}

async function lockBookingDates(client, barbershopId, dates) {
  const uniqueDates = [...new Set(dates.filter(Boolean))].sort();
  for (const date of uniqueDates) {
    await client.query(
      'SELECT pg_advisory_xact_lock($1::integer, hashtext($2::text))',
      [barbershopId, date],
    );
  }
}

async function findSlots(db, params) {
  const result = await db.query(SLOT_SELECT, [
    params.barbershopId,
    params.serviceId,
    params.professionalId,
    params.date,
    params.excludeBookingId ?? null,
  ]);
  return result.rows;
}

async function addEvent(
  db,
  bookingId,
  actorUserId,
  eventType,
  fromStatus,
  toStatus,
  details = {},
) {
  await db.query(
    `INSERT INTO booking_events
       (booking_id, actor_user_id, event_type, from_status, to_status, details)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      bookingId,
      actorUserId,
      eventType,
      fromStatus,
      toStatus,
      JSON.stringify(details),
    ],
  );
}

async function finishTransaction(client, shouldCommit) {
  await client.query(shouldCommit ? 'COMMIT' : 'ROLLBACK');
}

async function updateBookingAction({
  bookingId,
  userId,
  scope,
  action,
  proposedDate,
  proposedTime,
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const initial = await fetchScopedBooking(client, bookingId, scope, userId);
    if (!initial) {
      await finishTransaction(client, false);
      return { reason: 'not_found' };
    }

    await lockBookingDates(client, initial.barbershop_id, [
      initial.booking_date,
      proposedDate,
    ]);

    const booking = await fetchScopedBooking(client, bookingId, scope, userId, true);
    if (!booking) {
      await finishTransaction(client, false);
      return { reason: 'not_found' };
    }

    const allowed = {
      confirm: ['pending'],
      reject: ['pending'],
      propose: ['pending', 'confirmed'],
      complete: ['confirmed'],
    };
    if (!allowed[action].includes(booking.status)) {
      await finishTransaction(client, false);
      return { reason: 'invalid_transition' };
    }

    if (action === 'propose') {
      const slots = await findSlots(client, {
        barbershopId: booking.barbershop_id,
        serviceId: booking.service_id,
        professionalId: booking.professional_id,
        date: proposedDate,
        excludeBookingId: booking.id,
      });
      if (!slots.some((slot) => slot.time === proposedTime && slot.available)) {
        await finishTransaction(client, false);
        return { reason: 'slot_unavailable' };
      }
    }

    if (action === 'complete') {
      const ended = await client.query(
        `SELECT (
           ($1::date + $2::time
             + $3::integer * INTERVAL '1 minute') AT TIME ZONE $4
         ) <= CURRENT_TIMESTAMP AS ended`,
        [
          booking.booking_date,
          booking.booking_time,
          booking.duration_minutes_snapshot,
          booking.barbershop_timezone,
        ],
      );
      if (!ended.rows[0].ended) {
        await finishTransaction(client, false);
        return { reason: 'appointment_not_ended' };
      }
    }

    const status = {
      confirm: 'confirmed',
      reject: 'rejected',
      propose: 'reschedule_proposed',
      complete: 'completed',
    }[action];
    const eventType = {
      confirm: 'confirmed',
      reject: 'rejected',
      propose: 'reschedule_proposed',
      complete: 'completed',
    }[action];
    await client.query(
      `UPDATE bookings
       SET status = $2,
           proposed_booking_date = $3,
           proposed_booking_time = $4,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [
        booking.id,
        status,
        action === 'propose' ? proposedDate : null,
        action === 'propose' ? proposedTime : null,
      ],
    );
    await addEvent(client, booking.id, userId, eventType, booking.status, status, {
      previous_status: booking.status,
      proposed_date: action === 'propose' ? proposedDate : null,
      proposed_time: action === 'propose' ? proposedTime : null,
    });
    await finishTransaction(client, true);
    return { booking: await fetchBookingById(pool, booking.id) };
  } catch (error) {
    try {
      await finishTransaction(client, false);
    } catch {
      // Preserve the original transaction error.
    }
    throw error;
  } finally {
    client.release();
  }
}

async function resolveClientProposal(bookingId, userId, accept) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const initial = await fetchScopedBooking(client, bookingId, 'client', userId);
    if (!initial) {
      await finishTransaction(client, false);
      return { reason: 'not_found' };
    }
    if (initial.status !== 'reschedule_proposed') {
      await finishTransaction(client, false);
      return { reason: 'invalid_transition' };
    }

    await lockBookingDates(client, initial.barbershop_id, [
      initial.booking_date,
      initial.proposed_booking_date,
    ]);
    const booking = await fetchScopedBooking(client, bookingId, 'client', userId, true);
    if (!booking || booking.status !== 'reschedule_proposed') {
      await finishTransaction(client, false);
      return { reason: booking ? 'invalid_transition' : 'not_found' };
    }

    if (accept) {
      const slots = await findSlots(client, {
        barbershopId: booking.barbershop_id,
        serviceId: booking.service_id,
        professionalId: booking.professional_id,
        date: booking.proposed_booking_date,
        excludeBookingId: booking.id,
      });
      if (!slots.some(
        (slot) => slot.time === booking.proposed_booking_time && slot.available,
      )) {
        await finishTransaction(client, false);
        return { reason: 'slot_unavailable' };
      }
    }

    const eventType = accept ? 'reschedule_accepted' : 'reschedule_rejected';
    const nextStatus = accept ? 'confirmed' : 'rejected';
    await client.query(
      `UPDATE bookings
       SET booking_date = CASE WHEN $2 THEN proposed_booking_date ELSE booking_date END,
           booking_time = CASE WHEN $2 THEN proposed_booking_time ELSE booking_time END,
           status = CASE WHEN $2 THEN 'confirmed' ELSE 'rejected' END,
           proposed_booking_date = NULL,
           proposed_booking_time = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [booking.id, accept],
    );
    await addEvent(
      client,
      booking.id,
      userId,
      eventType,
      booking.status,
      nextStatus,
      {
      proposed_date: booking.proposed_booking_date,
      proposed_time: booking.proposed_booking_time,
      },
    );
    await finishTransaction(client, true);
    return { booking: await fetchBookingById(pool, booking.id) };
  } catch (error) {
    try {
      await finishTransaction(client, false);
    } catch {
      // Preserve the original transaction error.
    }
    throw error;
  } finally {
    client.release();
  }
}

async function cancelClientBooking(bookingId, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const initial = await fetchScopedBooking(client, bookingId, 'client', userId);
    if (!initial) {
      await finishTransaction(client, false);
      return { reason: 'not_found' };
    }
    await lockBookingDates(client, initial.barbershop_id, [
      initial.booking_date,
      initial.proposed_booking_date,
    ]);
    const booking = await fetchScopedBooking(client, bookingId, 'client', userId, true);
    if (!booking) {
      await finishTransaction(client, false);
      return { reason: 'not_found' };
    }
    if (!['pending', 'confirmed', 'reschedule_proposed'].includes(booking.status)) {
      await finishTransaction(client, false);
      return { reason: 'invalid_transition' };
    }

    const future = await client.query(
      `SELECT (
         ($1::date + $2::time) AT TIME ZONE $3
       ) > CURRENT_TIMESTAMP AS future`,
      [booking.booking_date, booking.booking_time, booking.barbershop_timezone],
    );
    if (!future.rows[0].future) {
      await finishTransaction(client, false);
      return { reason: 'cancellation_deadline_passed' };
    }

    await client.query(
      `UPDATE bookings
       SET status = 'cancelled',
           proposed_booking_date = NULL,
           proposed_booking_time = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [booking.id],
    );
    await addEvent(
      client,
      booking.id,
      userId,
      'cancelled',
      booking.status,
      'cancelled',
    );
    await finishTransaction(client, true);
    return { booking: await fetchBookingById(pool, booking.id) };
  } catch (error) {
    try {
      await finishTransaction(client, false);
    } catch {
      // Preserve the original transaction error.
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function findAvailableSlots({
  barbershopId,
  serviceId,
  professionalId,
  date,
}) {
  return findSlots(pool, { barbershopId, serviceId, professionalId, date });
}

export async function createBooking({
  barbershopId,
  serviceId,
  professionalId,
  clientUserId,
  clientName,
  clientPhone,
  date,
  time,
  location,
  homeAddress,
  routeDistanceMeters,
  homeFeeCents,
  priceCents,
  durationMinutes,
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockBookingDates(client, barbershopId, [date]);
    const slots = await findSlots(client, {
      barbershopId,
      serviceId,
      professionalId,
      date,
    });
    if (!slots.some((slot) => slot.time === time && slot.available)) {
      await finishTransaction(client, false);
      return null;
    }

    const code = crypto.randomBytes(6).toString('hex');
    const result = await client.query(
      `INSERT INTO bookings (
         barbershop_id, service_id, client_user_id, professional_id,
         client_name, client_phone, confirmation_code, booking_date,
         booking_time, location, status, price_cents_snapshot,
         duration_minutes_snapshot, home_address, travel_distance_meters,
         home_fee_cents
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending',
               $11, $12, $13, $14, $15)
       RETURNING id`,
      [
        barbershopId,
        serviceId,
        clientUserId,
        professionalId,
        clientName,
        clientPhone,
        code,
        date,
        time,
        location,
        priceCents,
        durationMinutes,
        homeAddress,
        routeDistanceMeters,
        homeFeeCents,
      ],
    );
    const bookingId = result.rows[0].id;
    await addEvent(
      client,
      bookingId,
      clientUserId,
      'created',
      null,
      'pending',
      { location, service_id: serviceId, professional_id: professionalId },
    );
    await finishTransaction(client, true);
    return fetchBookingById(pool, bookingId);
  } catch (error) {
    try {
      await finishTransaction(client, false);
    } catch {
      // Preserve the original transaction error.
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function findBookingByIdAndCode(id, code) {
  const result = await pool.query(
    `${BOOKING_SELECT}
     WHERE b.id = $1 AND b.confirmation_code = $2`,
    [id, code],
  );
  return result.rows[0] ?? null;
}

export async function findClientBookings(userId) {
  const result = await pool.query(
    `${BOOKING_SELECT}
     WHERE b.client_user_id = $1
     ORDER BY b.booking_date DESC, b.booking_time DESC`,
    [userId],
  );
  return result.rows;
}

export async function findBookingsByOwnerIdAndDate(ownerId, date) {
  const result = await pool.query(
    `${BOOKING_SELECT}
     WHERE bs.owner_id = $1
       AND (b.booking_date = $2::date OR b.proposed_booking_date = $2::date)
     ORDER BY b.booking_time, b.id`,
    [ownerId, date],
  );
  return result.rows;
}

export async function findBookingsByOwnerIdInRange(ownerId, startDate, endDate) {
  const result = await pool.query(
    `${BOOKING_SELECT}
     WHERE bs.owner_id = $1
       AND (
         (b.booking_date >= $2::date AND b.booking_date < $3::date)
         OR (b.proposed_booking_date >= $2::date AND b.proposed_booking_date < $3::date)
       )
     ORDER BY b.booking_date, b.booking_time, b.id`,
    [ownerId, startDate, endDate],
  );
  return result.rows;
}

export async function findBookingsByProfessionalUserIdAndDate(userId, date) {
  const result = await pool.query(
    `${BOOKING_SELECT}
     WHERE p.user_id = $1
       AND (b.booking_date = $2::date OR b.proposed_booking_date = $2::date)
     ORDER BY b.booking_time, b.id`,
    [userId, date],
  );
  return result.rows;
}

export async function findBookingsByProfessionalUserIdInRange(userId, startDate, endDate) {
  const result = await pool.query(
    `${BOOKING_SELECT}
     WHERE p.user_id = $1
       AND (
         (b.booking_date >= $2::date AND b.booking_date < $3::date)
         OR (b.proposed_booking_date >= $2::date AND b.proposed_booking_date < $3::date)
       )
     ORDER BY b.booking_date, b.booking_time, b.id`,
    [userId, startDate, endDate],
  );
  return result.rows;
}

export async function findEarningsForOwner(ownerId, startDate, endDate) {
  const result = await pool.query(
    `SELECT COALESCE(SUM(b.price_cents_snapshot), 0)::integer AS total_cents,
            count(*)::integer AS completed_count
     FROM bookings b
     JOIN barbershops bs ON bs.id = b.barbershop_id
     WHERE bs.owner_id = $1
       AND b.status = 'completed'
       AND b.booking_date >= $2::date
       AND b.booking_date < $3::date
       AND b.price_cents_snapshot IS NOT NULL`,
    [ownerId, startDate, endDate],
  );
  return result.rows[0];
}

export async function findEarningsForProfessional(userId, startDate, endDate) {
  const result = await pool.query(
    `SELECT COALESCE(SUM(b.price_cents_snapshot), 0)::integer AS total_cents,
            count(*)::integer AS completed_count
     FROM bookings b
     JOIN professionals p ON p.id = b.professional_id
     WHERE p.user_id = $1
       AND b.status = 'completed'
       AND b.booking_date >= $2::date
       AND b.booking_date < $3::date
       AND b.price_cents_snapshot IS NOT NULL`,
    [userId, startDate, endDate],
  );
  return result.rows[0];
}

export async function updateBookingForAdmin(params) {
  return updateBookingAction({ ...params, scope: 'admin' });
}

export async function updateBookingForProfessional(params) {
  return updateBookingAction({ ...params, scope: 'professional' });
}

export async function respondToReschedule(bookingId, userId, accept) {
  return resolveClientProposal(bookingId, userId, accept);
}

export async function cancelBookingForClient(bookingId, userId) {
  return cancelClientBooking(bookingId, userId);
}

const bookingsModel = {
  cancelBookingForClient,
  createBooking,
  findAvailableSlots,
  findBookingByIdAndCode,
  findBookingsByOwnerIdAndDate,
  findBookingsByOwnerIdInRange,
  findBookingsByProfessionalUserIdAndDate,
  findBookingsByProfessionalUserIdInRange,
  findEarningsForOwner,
  findEarningsForProfessional,
  findClientBookings,
  respondToReschedule,
  updateBookingForAdmin,
  updateBookingForProfessional,
};

export default bookingsModel;
