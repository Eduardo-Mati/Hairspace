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
};

export default model;
