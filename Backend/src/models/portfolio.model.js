import { pool } from "../config/db.js";

const model = {
  async addPhoto(photoData) {
    const { rows } = await pool.query(
      `INSERT INTO portfolio_photos (image_url, label, sort_order, professional_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, image_url, label, professional_id`,
      [
        photoData.image_url,
        photoData.label,
        photoData.sort_order,
        photoData.professional_id ?? null,
      ]
    );
    return rows[0];
  },
  async findAllPhotos() {
    const { rows } = await pool.query(
      `SELECT id, image_url, label, sort_order, professional_id
       FROM portfolio_photos
       ORDER BY sort_order ASC`
    );
    return rows;
  },
};

export default model;