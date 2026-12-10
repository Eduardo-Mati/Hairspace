import { pool } from "../config/db.js";

const communicationModel = {
  async findNotifications(userId) {
    const { rows } = await pool.query(
      `SELECT id, booking_id, type, title, body, read_at, email_status,
              created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 100`,
      [userId],
    );
    return rows;
  },

  async markNotificationRead(notificationId, userId) {
    const { rows } = await pool.query(
      `UPDATE notifications
       SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
       WHERE id = $1 AND user_id = $2
       RETURNING id, booking_id, type, title, body, read_at, email_status, created_at`,
      [notificationId, userId],
    );
    return rows[0] ?? null;
  },

  async markAllNotificationsRead(userId) {
    await pool.query(
      `UPDATE notifications
       SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
       WHERE user_id = $1 AND read_at IS NULL`,
      [userId],
    );
  },

  async createNotification({ userId, bookingId, type, title, body }) {
    const { rows } = await pool.query(
      `INSERT INTO notifications
         (user_id, booking_id, type, title, body)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, user_id, booking_id, type, title, body,
                 read_at, email_status, created_at`,
      [userId, bookingId, type, title, body],
    );
    return rows[0];
  },

  async updateEmailStatus(notificationId, status, error = null) {
    await pool.query(
      `UPDATE notifications
       SET email_status = $2, email_error = $3
       WHERE id = $1`,
      [notificationId, status, error],
    );
  },

  async findMessageParticipant(bookingId, userId) {
    const { rows } = await pool.query(
      `SELECT b.id, b.status,
              b.client_user_id,
              p.user_id AS professional_user_id,
              bs.owner_id AS admin_user_id
       FROM bookings b
       JOIN barbershops bs ON bs.id = b.barbershop_id
       LEFT JOIN professionals p ON p.id = b.professional_id
       WHERE b.id = $1
         AND (
           b.client_user_id = $2
           OR p.user_id = $2
           OR bs.owner_id = $2
         )`,
      [bookingId, userId],
    );
    return rows[0] ?? null;
  },

  async listMessages(bookingId) {
    const { rows } = await pool.query(
      `SELECT m.id, m.booking_id, m.sender_user_id, m.body, m.created_at,
              u.name AS sender_name, u.role AS sender_role
       FROM booking_messages m
       JOIN users u ON u.id = m.sender_user_id
       WHERE m.booking_id = $1
       ORDER BY m.created_at ASC, m.id ASC`,
      [bookingId],
    );
    return rows;
  },

  async addMessage(bookingId, senderUserId, body) {
    const { rows } = await pool.query(
      `INSERT INTO booking_messages (booking_id, sender_user_id, body)
       VALUES ($1, $2, $3)
       RETURNING id, booking_id, sender_user_id, body, created_at`,
      [bookingId, senderUserId, body],
    );
    return rows[0];
  },

  async findUserForEmail(userId) {
    const { rows } = await pool.query(
      `SELECT id, name, email FROM users WHERE id = $1`,
      [userId],
    );
    return rows[0] ?? null;
  },
};

export default communicationModel;
