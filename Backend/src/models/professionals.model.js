import { pool } from '../config/db.js';

async function insertSchedules(db, professionalId, schedules) {
  for (const schedule of schedules) {
    const result = await db.query(
      `INSERT INTO professional_schedules
         (professional_id, day_of_week, start_time, end_time)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [
        professionalId,
        schedule.day_of_week,
        schedule.start_time,
        schedule.end_time,
      ],
    );
    const scheduleId = result.rows[0].id;
    for (const pause of schedule.breaks) {
      await db.query(
        `INSERT INTO professional_breaks (schedule_id, start_time, end_time)
         VALUES ($1, $2, $3)`,
        [scheduleId, pause.start_time, pause.end_time],
      );
    }
  }
}

const model = {
  async findPublicByService(barbershopId, serviceId) {
    const { rows } = await pool.query(
      `SELECT p.id, u.name, p.photo_url, p.description
       FROM professionals p
       JOIN users u ON u.id = p.user_id
       JOIN professional_services ps ON ps.professional_id = p.id
       JOIN services s ON s.id = ps.service_id
       JOIN barbershops b ON b.id = p.barbershop_id
       WHERE p.barbershop_id = $1
         AND ps.service_id = $2
         AND p.active = TRUE
         AND s.active = TRUE
         AND b.active = TRUE
         AND b.owner_id IS NOT NULL
       ORDER BY u.name, p.id`,
      [barbershopId, serviceId],
    );
    return rows;
  },

  async findByUserId(userId) {
    const { rows } = await pool.query(
      `SELECT id, user_id, barbershop_id, active
       FROM professionals
       WHERE user_id = $1 AND active = TRUE`,
      [userId],
    );
    return rows[0] ?? null;
  },

  async findByOwnerId(ownerId) {
    const { rows } = await pool.query(
      `SELECT p.id, p.user_id, u.name, u.phone, p.photo_url, p.description,
              p.active, p.barbershop_id,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'id', s.id, 'name', s.name
                ) ORDER BY s.name)
                FROM professional_services ps
                JOIN services s ON s.id = ps.service_id
                WHERE ps.professional_id = p.id
              ), '[]'::json) AS services,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'id', schedule.id,
                  'day_of_week', schedule.day_of_week,
                  'start_time', to_char(schedule.start_time, 'HH24:MI'),
                  'end_time', to_char(schedule.end_time, 'HH24:MI'),
                  'breaks', COALESCE((
                    SELECT json_agg(json_build_object(
                      'start_time', to_char(pause.start_time, 'HH24:MI'),
                      'end_time', to_char(pause.end_time, 'HH24:MI')
                    ) ORDER BY pause.start_time)
                    FROM professional_breaks pause
                    WHERE pause.schedule_id = schedule.id
                  ), '[]'::json)
                ) ORDER BY schedule.day_of_week, schedule.start_time)
                FROM professional_schedules schedule
                WHERE schedule.professional_id = p.id
              ), '[]'::json) AS schedules
       FROM professionals p
       JOIN users u ON u.id = p.user_id
       JOIN barbershops b ON b.id = p.barbershop_id
       WHERE b.owner_id = $1
       ORDER BY u.name, p.id`,
      [ownerId],
    );
    return rows;
  },

  async hasServicesInBarbershop(barbershopId, serviceIds) {
    const { rows } = await pool.query(
      `SELECT count(*)::integer AS count
       FROM services
       WHERE barbershop_id = $1
         AND active = TRUE
         AND id = ANY($2::integer[])`,
      [barbershopId, serviceIds],
    );
    return rows[0].count === serviceIds.length;
  },

  async belongsToOwner(ownerId, professionalId) {
    const { rows } = await pool.query(
      `SELECT p.id
       FROM professionals p
       JOIN barbershops b ON b.id = p.barbershop_id
       WHERE p.id = $1 AND b.owner_id = $2`,
      [professionalId, ownerId],
    );
    return rows.length > 0;
  },

  async createForOwner(ownerId, data) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const shopResult = await client.query(
        `SELECT id FROM barbershops WHERE owner_id = $1 FOR UPDATE`,
        [ownerId],
      );
      if (!shopResult.rows[0]) {
        await client.query('ROLLBACK');
        return null;
      }

      const barbershopId = shopResult.rows[0].id;
      const userResult = await client.query(
        `INSERT INTO users (name, phone, password_hash, role)
         VALUES ($1, $2, $3, 'professional')
         RETURNING id`,
        [data.name, data.phone, data.passwordHash],
      );
      const professionalResult = await client.query(
        `INSERT INTO professionals (user_id, barbershop_id)
         VALUES ($1, $2)
         RETURNING id`,
        [userResult.rows[0].id, barbershopId],
      );
      const professionalId = professionalResult.rows[0].id;

      await client.query(
        `INSERT INTO professional_services (professional_id, service_id, barbershop_id)
         SELECT $1, service_id, $2
         FROM unnest($3::integer[]) AS service_ids(service_id)`,
        [professionalId, barbershopId, data.serviceIds],
      );
      await insertSchedules(client, professionalId, data.schedules);
      await client.query('COMMIT');
      return { id: professionalId, user_id: userResult.rows[0].id, barbershop_id: barbershopId };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original transaction error.
      }
      throw error;
    } finally {
      client.release();
    }
  },

  async updateForOwner(ownerId, professionalId, data) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: targetRows } = await client.query(
        `SELECT p.id, p.user_id
         FROM professionals p
         JOIN barbershops b ON b.id = p.barbershop_id
         WHERE p.id = $1 AND b.owner_id = $2
         FOR UPDATE OF p`,
        [professionalId, ownerId],
      );
      if (!targetRows[0]) {
        await client.query('ROLLBACK');
        return null;
      }

      const { user_id: userId } = targetRows[0];
      await client.query(
        `UPDATE users SET name = $1 WHERE id = $2`,
        [data.name, userId],
      );
      await client.query(
        `UPDATE professionals
         SET photo_url = $1, description = $2, active = $3, updated_at = now()
         WHERE id = $4`,
        [data.photoUrl, data.description, data.active, professionalId],
      );
      await client.query(
        `DELETE FROM professional_services WHERE professional_id = $1`,
        [professionalId],
      );
      await client.query(
        `INSERT INTO professional_services (professional_id, service_id, barbershop_id)
         SELECT $1, service_id, $2
         FROM unnest($3::integer[]) AS service_ids(service_id)`,
        [professionalId, data.barbershopId, data.serviceIds],
      );
      await client.query(
        `DELETE FROM professional_schedules WHERE professional_id = $1`,
        [professionalId],
      );
      await insertSchedules(client, professionalId, data.schedules);
      await client.query('COMMIT');
      return { id: professionalId, user_id: userId, barbershop_id: data.barbershopId };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original transaction error.
      }
      throw error;
    } finally {
      client.release();
    }
  },

  async findUnavailabilityByUserAndRange(userId, start, end) {
    const { rows } = await pool.query(
      `SELECT unavailability.id,
              to_char(unavailability.starts_at, 'YYYY-MM-DD"T"HH24:MI') AS starts_at,
              to_char(unavailability.ends_at, 'YYYY-MM-DD"T"HH24:MI') AS ends_at,
              unavailability.reason
       FROM professional_unavailability unavailability
       JOIN professionals p ON p.id = unavailability.professional_id
       WHERE p.user_id = $1
         AND unavailability.starts_at < $3::timestamp
         AND unavailability.ends_at > $2::timestamp
       ORDER BY unavailability.starts_at`,
      [userId, start, end],
    );
    return rows;
  },

  async createUnavailabilityForUser(userId, data) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: professionalRows } = await client.query(
        `SELECT id, barbershop_id FROM professionals
         WHERE user_id = $1 AND active = TRUE
         FOR UPDATE`,
        [userId],
      );
      if (!professionalRows[0]) {
        await client.query('ROLLBACK');
        return { reason: 'not_found' };
      }
      const professionalId = professionalRows[0].id;
      const barbershopId = professionalRows[0].barbershop_id;
      const { rows: conflictRows } = await client.query(
        `SELECT b.id
         FROM bookings b
         LEFT JOIN services s ON s.id = b.service_id
         WHERE b.barbershop_id = $2
           AND (b.professional_id = $1 OR b.professional_id IS NULL)
           AND b.status IN ('pending', 'confirmed', 'reschedule_proposed')
           AND (
             (
               (b.booking_date + b.booking_time) < $4::timestamp
               AND (b.booking_date + b.booking_time
                    + COALESCE(b.duration_minutes_snapshot, s.duration_minutes)
                      * INTERVAL '1 minute') > $3::timestamp
             )
             OR (
               b.proposed_booking_date IS NOT NULL
               AND (b.proposed_booking_date + b.proposed_booking_time) < $4::timestamp
               AND (b.proposed_booking_date + b.proposed_booking_time
                    + COALESCE(b.duration_minutes_snapshot, s.duration_minutes)
                      * INTERVAL '1 minute') > $3::timestamp
             )
           )
         LIMIT 1`,
        [professionalId, barbershopId, data.startsAt, data.endsAt],
      );
      if (conflictRows[0]) {
        await client.query('ROLLBACK');
        return { reason: 'booking_conflict' };
      }
      const { rows } = await client.query(
        `INSERT INTO professional_unavailability
           (professional_id, starts_at, ends_at, reason, created_by)
         VALUES ($1, $2::timestamp, $3::timestamp, $4, $5)
         RETURNING id,
           to_char(starts_at, 'YYYY-MM-DD"T"HH24:MI') AS starts_at,
           to_char(ends_at, 'YYYY-MM-DD"T"HH24:MI') AS ends_at,
           reason`,
        [professionalId, data.startsAt, data.endsAt, data.reason, userId],
      );
      await client.query('COMMIT');
      return { unavailability: rows[0] };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original transaction error.
      }
      throw error;
    } finally {
      client.release();
    }
  },

  async deleteUnavailabilityForUser(userId, unavailabilityId) {
    const { rows } = await pool.query(
      `DELETE FROM professional_unavailability unavailability
       USING professionals p
       WHERE unavailability.id = $1
         AND unavailability.professional_id = p.id
         AND p.user_id = $2
       RETURNING unavailability.id`,
      [unavailabilityId, userId],
    );
    return rows[0] || null;
  },
};

export default model;
