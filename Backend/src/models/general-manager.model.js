import { pool } from "../config/db.js";

const SHOP_FIELDS = `
  b.id, b.name, b.address, b.business_type, b.logo_url, b.latitude,
  b.longitude, b.primary_color, b.accent_color, b.active, b.owner_id
`;

const model = {
  async findAllBarbershops() {
    const { rows } = await pool.query(
      `SELECT ${SHOP_FIELDS}
       FROM barbershops b
       ORDER BY b.name, b.id`
    );
    return rows;
  },

  async findAdminCandidates(barbershopId = null) {
    const { rows } = await pool.query(
      `SELECT u.id, b.id AS assigned_barbershop_id
       FROM users u
       LEFT JOIN barbershops b ON b.owner_id = u.id
       WHERE u.role = 'admin'
         AND (b.id IS NULL OR b.id = $1)
       ORDER BY u.name, u.id`,
      [barbershopId]
    );
    return rows;
  },

  async isAssignableAdmin(adminId, exceptBarbershopId = null) {
    const { rows } = await pool.query(
      `SELECT u.id
       FROM users u
       WHERE u.id = $1
         AND u.role = 'admin'
         AND NOT EXISTS (
           SELECT 1 FROM barbershops b
           WHERE b.owner_id = u.id
             AND ($2::integer IS NULL OR b.id <> $2)
         )`,
      [adminId, exceptBarbershopId]
    );
    return rows.length > 0;
  },

  async createBarbershop(shop) {
    const { rows } = await pool.query(
      `INSERT INTO barbershops (
         owner_id, name, address, business_type, logo_url, latitude,
         longitude, primary_color, accent_color, active
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, name, address, business_type, logo_url, latitude,
                 longitude, primary_color, accent_color, active, owner_id`,
      [
        shop.owner_id,
        shop.name,
        shop.address,
        shop.business_type,
        shop.logo_url,
        shop.latitude,
        shop.longitude,
        shop.primary_color,
        shop.accent_color,
        shop.active,
      ]
    );
    return rows[0] || null;
  },

  async updateBarbershop(barbershopId, fields) {
    const columns = {
      owner_id: "owner_id",
      name: "name",
      address: "address",
      business_type: "business_type",
      logo_url: "logo_url",
      latitude: "latitude",
      longitude: "longitude",
      primary_color: "primary_color",
      accent_color: "accent_color",
      active: "active",
    };
    const updates = Object.entries(fields).filter(([field]) => columns[field]);
    if (updates.length === 0) return null;

    const values = updates.map(([, value]) => value);
    const setClause = updates
      .map(([field], index) => `${columns[field]} = $${index + 1}`)
      .join(", ");
    values.push(barbershopId);
    const { rows } = await pool.query(
      `UPDATE barbershops b
       SET ${setClause}
       WHERE b.id = $${values.length}
       RETURNING b.id, b.name, b.address, b.business_type, b.logo_url,
                 b.latitude, b.longitude, b.primary_color, b.accent_color,
                 b.active, b.owner_id`,
      values
    );
    return rows[0] || null;
  },
};

export default model;
