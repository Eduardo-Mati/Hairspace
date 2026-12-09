import { pool } from "../config/db.js";

const ADMIN_FIELDS = `
  id,
  owner_id,
  name,
  address,
  business_type,
  logo_url,
  latitude,
  longitude,
  primary_color,
  accent_color,
  timezone,
  home_rate_cents_per_km,
  home_min_fee_cents,
  home_max_distance_meters,
  active
`;

const model = {
  async findAllActive() {
    const { rows } = await pool.query(
      `SELECT id, name, business_type, logo_url, latitude, longitude,
              primary_color, accent_color
       FROM barbershops
       WHERE active = true AND owner_id IS NOT NULL
       ORDER BY name, id`
    );
    return rows;
  },

  async findActiveById(id) {
    const { rows } = await pool.query(
      `SELECT id, name, address, business_type, logo_url, latitude, longitude,
              primary_color, accent_color, timezone,
              home_rate_cents_per_km, home_min_fee_cents, home_max_distance_meters
       FROM barbershops
       WHERE id = $1 AND active = true AND owner_id IS NOT NULL`,
      [id]
    );
    return rows[0] || null;
  },

  async findActiveByIdWithServices(id) {
    const { rows } = await pool.query(
      `SELECT b.id, b.name, b.address, b.business_type, b.logo_url,
             b.latitude, b.longitude,
              b.primary_color, b.accent_color,
              COALESCE(
                json_agg(
                  json_build_object(
                    'id', s.id,
                    'icon', s.icon,
                    'name', s.name,
                    'description', s.description,
                    'price_cents', s.price_cents,
                    'duration_minutes', s.duration_minutes
                  ) ORDER BY s.name
                ) FILTER (WHERE s.id IS NOT NULL),
                '[]'::json
              ) AS services
       FROM barbershops b
       LEFT JOIN services s ON s.barbershop_id = b.id AND s.active = true
       WHERE b.id = $1
         AND b.active = true
         AND b.owner_id IS NOT NULL
       GROUP BY b.id`,
      [id]
    );
    return rows[0] || null;
  },

  async findByOwnerId(ownerId) {
    const { rows } = await pool.query(
      `SELECT ${ADMIN_FIELDS}
       FROM barbershops
       WHERE owner_id = $1`,
      [ownerId]
    );
    return rows[0] || null;
  },

  async updateByOwnerId(ownerId, fields) {
    const columns = {
      name: "name",
      primary_color: "primary_color",
      accent_color: "accent_color",
      home_rate_cents_per_km: "home_rate_cents_per_km",
      home_min_fee_cents: "home_min_fee_cents",
      home_max_distance_meters: "home_max_distance_meters",
    };
    const updates = Object.entries(fields).filter(([field]) => columns[field]);
    if (updates.length === 0) return null;

    const values = updates.map(([, value]) => value);
    const setClause = updates
      .map(([field], index) => `${columns[field]} = $${index + 1}`)
      .join(", ");
    values.push(ownerId);

    const { rows } = await pool.query(
      `UPDATE barbershops
       SET ${setClause}
       WHERE owner_id = $${values.length}
       RETURNING ${ADMIN_FIELDS}`,
      values
    );
    return rows[0] || null;
  },
};

export default model;
