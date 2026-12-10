import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { assertTestDatabaseUrl } from "../testDatabaseGuard.js";

assertTestDatabaseUrl(process.env.DATABASE_URL);
const { pool } = await import("../src/config/db.js");

const migration = readFileSync(
  new URL("../db/migrations/002_domain_accounts_professionals.sql", import.meta.url),
  "utf8"
);
const schedulingMigration = readFileSync(
  new URL("../db/migrations/003_scheduling_and_booking_lifecycle.sql", import.meta.url),
  "utf8"
);
const communicationMigration = readFileSync(
  new URL("../db/migrations/004_notifications_and_booking_messages.sql", import.meta.url),
  "utf8"
);
const schemaName = `domain_migration_test_${randomUUID().replace(/-/g, "")}`;

after(async () => {
  await pool.end();
});

test("domain migration is repeatable and preserves legacy relationships", async () => {
  const client = await pool.connect();
  let schemaCreated = false;
  try {
    await client.query(`CREATE SCHEMA ${schemaName}`);
    schemaCreated = true;
    await client.query(`SET search_path TO ${schemaName}`);
    await client.query(`
      CREATE TABLE users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        email VARCHAR(160) NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'client')),
        created_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE TABLE barbershops (
        id SERIAL PRIMARY KEY,
        owner_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
        name VARCHAR(120) NOT NULL,
        address TEXT NOT NULL,
        latitude NUMERIC(9, 6) NOT NULL,
        longitude NUMERIC(9, 6) NOT NULL,
        primary_color VARCHAR(7) NOT NULL,
        accent_color VARCHAR(7) NOT NULL,
        active BOOLEAN NOT NULL DEFAULT true
      );
      CREATE TABLE services (
        id SERIAL PRIMARY KEY,
        barbershop_id INTEGER NOT NULL REFERENCES barbershops(id),
        icon VARCHAR(10),
        name VARCHAR(120) NOT NULL,
        description TEXT,
        price_cents INTEGER NOT NULL,
        duration_minutes INTEGER NOT NULL,
        active BOOLEAN NOT NULL DEFAULT true,
        UNIQUE (id, barbershop_id)
      );
      CREATE TABLE portfolio_photos (
        id SERIAL PRIMARY KEY,
        image_url TEXT NOT NULL,
        label VARCHAR(120) NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE bookings (
        id SERIAL PRIMARY KEY,
        barbershop_id INTEGER NOT NULL REFERENCES barbershops(id),
        service_id INTEGER NOT NULL,
        client_name VARCHAR(120) NOT NULL,
        client_phone VARCHAR(30) NOT NULL,
        confirmation_code VARCHAR(12) UNIQUE,
        booking_date DATE NOT NULL,
        booking_time VARCHAR(10) NOT NULL,
        location VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now(),
        FOREIGN KEY (service_id, barbershop_id)
          REFERENCES services (id, barbershop_id),
        UNIQUE (barbershop_id, booking_date, booking_time)
      );
    `);

    await client.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Admin legado', 'admin@legacy.test', 'hash', 'admin'),
              ('Cliente legado', 'client@legacy.test', 'hash', 'client'),
              ('Admin unidade B', 'admin-b@legacy.test', 'hash', 'admin')`
    );
    await client.query(
      `INSERT INTO barbershops (
         owner_id, name, address, latitude, longitude, primary_color, accent_color
       ) VALUES
         (1, 'Unidade legada', 'Endereço legado', 0, 0, '#112233', '#445566'),
         (3, 'Unidade B', 'Outro endereço', 0, 0, '#223344', '#556677')`
    );
    await client.query(
      `INSERT INTO services (
         barbershop_id, name, price_cents, duration_minutes
       ) VALUES
         (1, 'Serviço legado', 1000, 30),
         (2, 'Serviço B', 1500, 30)`
    );
    await client.query(
      `INSERT INTO bookings (
         barbershop_id, service_id, client_name, client_phone,
         confirmation_code, booking_date, booking_time, location
       ) VALUES (1, 1, 'Pessoa legada', '11999990000', 'legacy1', '2030-01-02', '09h', 'barbershop')`
    );
    await client.query(
      `INSERT INTO portfolio_photos (image_url, label, sort_order)
       VALUES ('https://example.test/legacy.jpg', 'Foto legada', 1)`
    );

    await client.query(migration);
    await client.query(migration);
    await client.query(schedulingMigration);
    await client.query(schedulingMigration);
    await client.query(communicationMigration);
    await client.query(communicationMigration);

    const users = await client.query("SELECT role, email FROM users ORDER BY id");
    const shop = await client.query(
      "SELECT owner_id, business_type, logo_url, timezone FROM barbershops WHERE id = 1"
    );
    const booking = await client.query(
      `SELECT client_user_id, professional_id, booking_time,
              price_cents_snapshot, duration_minutes_snapshot
       FROM bookings WHERE id = 1`
    );
    const photo = await client.query(
      "SELECT professional_id FROM portfolio_photos WHERE id = 1"
    );

    assert.deepEqual(users.rows.map(({ role }) => role), ["admin", "client", "admin"]);
    assert.equal(users.rows[0].email, "admin@legacy.test");
    assert.equal(shop.rows[0].owner_id, 1);
    assert.equal(shop.rows[0].business_type, "barbershop");
    assert.equal(shop.rows[0].logo_url, null);
    assert.equal(shop.rows[0].timezone, "America/Sao_Paulo");
    assert.equal(booking.rows[0].client_user_id, null);
    assert.equal(booking.rows[0].professional_id, null);
    assert.equal(booking.rows[0].booking_time, "09:00:00");
    assert.equal(booking.rows[0].price_cents_snapshot, null);
    assert.equal(booking.rows[0].duration_minutes_snapshot, null);
    assert.equal(photo.rows[0].professional_id, null);

    const { rows: professionalUserRows } = await client.query(
      `INSERT INTO users (name, phone, password_hash, role)
       VALUES ('Profissional', '11999990001', 'hash', 'professional')
       RETURNING id`
    );
    await client.query(
      `INSERT INTO professionals (user_id, barbershop_id)
       VALUES ($1, 1)`,
      [professionalUserRows[0].id]
    );
    await client.query(
      `INSERT INTO professional_services (professional_id, service_id, barbershop_id)
       VALUES (1, 1, 1)`
    );
    await assert.rejects(
      client.query(
        `INSERT INTO professional_services (professional_id, service_id, barbershop_id)
         VALUES (1, 2, 2)`
      ),
      (error) => error.code === "23503"
    );
    const parallelUnitBooking = await client.query(
      `INSERT INTO bookings (
         barbershop_id, service_id, client_name, client_phone,
         confirmation_code, booking_date, booking_time, location
       ) VALUES (2, 2, 'Cliente da unidade B', '11999990006',
                 'parallel1', '2030-01-02', '09:00', 'barbershop')
       RETURNING id`
    );
    assert.ok(parallelUnitBooking.rows[0].id > 0);
    await assert.rejects(
      client.query(
        `INSERT INTO bookings (
           barbershop_id, service_id, professional_id, client_name, client_phone,
           confirmation_code, booking_date, booking_time, location
         ) VALUES (2, 2, 1, 'Cliente de teste', '11999990002',
                   'cross-shop', '2030-01-03', '10:00', 'barbershop')`
      ),
      (error) => error.code === "23503"
    );
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The migration transaction may already have rolled back itself.
    }
    throw error;
  } finally {
    try {
      await client.query("SET search_path TO public");
      if (schemaCreated) await client.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
    } finally {
      client.release();
    }
  }
});
