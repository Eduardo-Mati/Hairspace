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
  async findPublicPhotos(barbershopId = null) {
    if (barbershopId === null) {
      const { rows } = await pool.query(
        `SELECT id, image_url, label, sort_order, professional_id
         FROM portfolio_photos
         WHERE professional_id IS NULL
         ORDER BY sort_order ASC, id ASC`
      );
      return rows;
    }

    const { rows } = await pool.query(
      `SELECT photo.id, photo.image_url, photo.label, photo.sort_order,
              photo.professional_id, professional.barbershop_id,
              b.name AS barbershop_name, u.name AS professional_name
       FROM portfolio_photos photo
       JOIN professionals professional ON professional.id = photo.professional_id
       JOIN users u ON u.id = professional.user_id
       JOIN barbershops b ON b.id = professional.barbershop_id
       WHERE professional.barbershop_id = $1
         AND professional.active = true
         AND b.active = true
         AND b.owner_id IS NOT NULL
       ORDER BY photo.sort_order ASC, photo.id ASC`,
      [barbershopId]
    );
    return rows;
  },
  async findAdminPhotos(ownerId) {
    const { rows } = await pool.query(
      `SELECT photo.id, photo.image_url, photo.label, photo.sort_order,
              photo.professional_id, u.name AS professional_name
       FROM portfolio_photos photo
       LEFT JOIN professionals professional ON professional.id = photo.professional_id
       LEFT JOIN users u ON u.id = professional.user_id
       WHERE photo.professional_id IS NULL
          OR EXISTS (
            SELECT 1
            FROM professionals own_professional
            JOIN barbershops b ON b.id = own_professional.barbershop_id
            WHERE own_professional.id = photo.professional_id
              AND b.owner_id = $1
          )
       ORDER BY photo.sort_order, photo.id`,
      [ownerId]
    );
    return rows;
  },
  async createForOwner(ownerId, photoData) {
    const { rows } = await pool.query(
      `INSERT INTO portfolio_photos (image_url, label, sort_order, professional_id)
       SELECT $2, $3, $4, professional.id
       FROM professionals professional
       JOIN barbershops b ON b.id = professional.barbershop_id
       WHERE professional.id = $1 AND b.owner_id = $5
       RETURNING id, image_url, label, sort_order, professional_id`,
      [
        photoData.professional_id,
        photoData.image_url,
        photoData.label,
        photoData.sort_order,
        ownerId,
      ]
    );
    return rows[0] || null;
  },
  async updateForOwner(ownerId, photoId, photoData) {
    const { rows } = await pool.query(
      `UPDATE portfolio_photos photo
       SET image_url = $3,
           label = $4,
           sort_order = $5,
           professional_id = $6
       WHERE photo.id = $1
         AND (
           photo.professional_id IS NULL
           OR EXISTS (
             SELECT 1
             FROM professionals current_professional
             JOIN barbershops current_shop
               ON current_shop.id = current_professional.barbershop_id
             WHERE current_professional.id = photo.professional_id
               AND current_shop.owner_id = $2
           )
         )
         AND (
           $6::integer IS NULL
           OR EXISTS (
             SELECT 1
             FROM professionals target_professional
             JOIN barbershops target_shop
               ON target_shop.id = target_professional.barbershop_id
             WHERE target_professional.id = $6
               AND target_shop.owner_id = $2
           )
         )
       RETURNING photo.id, photo.image_url, photo.label,
                 photo.sort_order, photo.professional_id`,
      [
        photoId,
        ownerId,
        photoData.image_url,
        photoData.label,
        photoData.sort_order,
        photoData.professional_id,
      ]
    );
    return rows[0] || null;
  },
  async deleteForOwner(ownerId, photoId) {
    const { rows } = await pool.query(
      `DELETE FROM portfolio_photos photo
       USING professionals professional, barbershops b
       WHERE photo.id = $1
         AND photo.professional_id = professional.id
         AND professional.barbershop_id = b.id
         AND b.owner_id = $2
       RETURNING photo.id`,
      [photoId, ownerId]
    );
    return rows[0] || null;
  },
};

export default model;