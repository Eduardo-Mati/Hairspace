import { pool } from "../config/db.js";


const model = {
  async findProductById(id) {
    const { rows } = await pool.query(
      `SELECT id, barbershop_id, image_url, name, brand, price_cents, active
       FROM products
       WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  },
  async findAllActiveProductsByBarbershopId(barbershopId) {
    const { rows } = await pool.query(
      `SELECT id, barbershop_id, image_url, name, brand, price_cents, active
       FROM products
       WHERE barbershop_id = $1 AND active = true
       ORDER BY name, id`,
      [barbershopId]
    );
    return rows;
  }
};

export default model;