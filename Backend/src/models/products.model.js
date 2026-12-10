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
  },
  async findAdminProducts(ownerId) {
    const { rows } = await pool.query(
      `SELECT p.id, p.barbershop_id, p.image_url, p.name, p.brand,
              p.price_cents, p.active
       FROM products p
       JOIN barbershops b ON b.id = p.barbershop_id
       WHERE b.owner_id = $1
       ORDER BY p.name, p.id`,
      [ownerId]
    );
    return rows;
  },
  async createForOwner(ownerId, product) {
    const { rows } = await pool.query(
      `INSERT INTO products (
         barbershop_id, image_url, name, brand, price_cents
       )
       SELECT b.id, $2, $3, $4, $5
       FROM barbershops b
       WHERE b.owner_id = $1
       RETURNING id, barbershop_id, image_url, name, brand, price_cents, active`,
      [
        ownerId,
        product.image_url,
        product.name,
        product.brand,
        product.price_cents,
      ]
    );
    return rows[0] || null;
  },
  async updateForOwner(ownerId, productId, fields) {
    const columns = {
      image_url: "image_url",
      name: "name",
      brand: "brand",
      price_cents: "price_cents",
      active: "active",
    };
    const updates = Object.entries(fields).filter(([field]) => columns[field]);
    if (updates.length === 0) return null;

    const values = updates.map(([, value]) => value);
    const setClause = updates
      .map(([field], index) => `${columns[field]} = $${index + 1}`)
      .join(", ");
    values.push(productId, ownerId);
    const { rows } = await pool.query(
      `UPDATE products p
       SET ${setClause}
       FROM barbershops b
       WHERE p.id = $${values.length - 1}
         AND p.barbershop_id = b.id
         AND b.owner_id = $${values.length}
       RETURNING p.id, p.barbershop_id, p.image_url, p.name, p.brand,
                 p.price_cents, p.active`,
      values
    );
    return rows[0] || null;
  }
};

export default model;