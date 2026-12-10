import { pool } from "../config/db.js";

const model = {
  async findUserByEmail(email) {
    const { rows } = await pool.query(
      `SELECT id, name, email, phone, address, password_hash, role
       FROM users
       WHERE lower(email) = $1`,
      [email]
    );
    return rows[0] || null;
  },

  async findUserByPhone(phone) {
    const { rows } = await pool.query(
      `SELECT id, name, email, phone, address, password_hash, role
       FROM users
       WHERE phone = $1`,
      [phone]
    );
    return rows[0] || null;
  },

  async findUserById(id) {
    const { rows } = await pool.query(
      `SELECT id, name, email, phone, address, role
       FROM users
       WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  },

  async updateClientProfile(id, fields) {
    const { rows } = await pool.query(
      `UPDATE users
       SET name = $2, address = $3
       WHERE id = $1 AND role = 'client'
       RETURNING id, name, email, phone, address, role`,
      [id, fields.name, fields.address]
    );
    return rows[0] || null;
  },

  async createUser(userData) {
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, phone, address, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, email, phone, address, role`,
      [
        userData.name,
        userData.email ?? null,
        userData.phone ?? null,
        userData.address ?? null,
        userData.password_hash,
        userData.role,
      ]
    );
    return rows[0];
  }
};

export default model;
