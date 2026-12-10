import { pool } from "../config/db.js";


const model = {
  async findServiceById(id) {
    const { rows } = await pool.query(
      `SELECT id, barbershop_id, icon, name, description, price_cents, duration_minutes, active
       FROM services
       WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  },

  async findAllActiveServices(){

    const {rows} = await pool.query(
      `SELECT s.id, s.barbershop_id, s.icon, s.name, s.description,
              s.price_cents, s.duration_minutes, s.active
       FROM services s
       JOIN barbershops b ON b.id = s.barbershop_id
       WHERE s.active = true AND b.active = true`
    );
    return rows;
  },

  async findAdminServices(ownerId) {
    const { rows } = await pool.query(
      `SELECT s.id, s.barbershop_id, s.icon, s.name, s.description,
              s.price_cents, s.duration_minutes, s.active
       FROM services s
       JOIN barbershops b ON b.id = s.barbershop_id
       WHERE b.owner_id = $1
       ORDER BY s.name, s.id`,
      [ownerId]
    );
    return rows;
  },

  async createForOwner(ownerId, service) {
    const { rows } = await pool.query(
      `INSERT INTO services (
         barbershop_id, icon, name, description, price_cents, duration_minutes
       )
       SELECT b.id, $2, $3, $4, $5, $6
       FROM barbershops b
       WHERE b.owner_id = $1
       RETURNING id, barbershop_id, icon, name, description,
                 price_cents, duration_minutes, active`,
      [
        ownerId,
        service.icon,
        service.name,
        service.description,
        service.price_cents,
        service.duration_minutes,
      ]
    );
    return rows[0] || null;
  },

  async updateForOwner(ownerId, serviceId, fields) {
    const columns = {
      icon: "icon",
      name: "name",
      description: "description",
      price_cents: "price_cents",
      duration_minutes: "duration_minutes",
      active: "active",
    };
    const updates = Object.entries(fields).filter(([field]) => columns[field]);
    if (updates.length === 0) return null;

    const values = updates.map(([, value]) => value);
    const setClause = updates
      .map(([field], index) => `${columns[field]} = $${index + 1}`)
      .join(", ");
    values.push(serviceId, ownerId);
    const { rows } = await pool.query(
      `UPDATE services s
       SET ${setClause}
       FROM barbershops b
       WHERE s.id = $${values.length - 1}
         AND s.barbershop_id = b.id
         AND b.owner_id = $${values.length}
       RETURNING s.id, s.barbershop_id, s.icon, s.name, s.description,
                 s.price_cents, s.duration_minutes, s.active`,
      values
    );
    return rows[0] || null;
  },
};

export default model;