-- Hairspace multi-barbearias

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE,
  phone VARCHAR(30),
  address TEXT,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL,
  CONSTRAINT users_role_check
    CHECK (role IN ('admin', 'client', 'professional', 'general_manager')),
  CONSTRAINT users_email_role_check
    CHECK (role NOT IN ('admin', 'general_manager') OR email IS NOT NULL),
  CONSTRAINT users_phone_format_check
    CHECK (phone IS NULL OR phone ~ '^[0-9]{10,11}$'),
  created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE barbershops (
  id SERIAL PRIMARY KEY,
  owner_id INTEGER UNIQUE REFERENCES users(id),
  name VARCHAR(120) NOT NULL,
  address TEXT NOT NULL,
  latitude NUMERIC(9, 6) NOT NULL,
  longitude NUMERIC(9, 6) NOT NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo',
  business_type VARCHAR(20) NOT NULL DEFAULT 'barbershop'
    CHECK (business_type IN ('barbershop', 'salon')),
  logo_url TEXT,
  primary_color VARCHAR(7) NOT NULL
    CHECK (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color VARCHAR(7) NOT NULL
    CHECK (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  home_rate_cents_per_km INTEGER NOT NULL DEFAULT 200
    CHECK (home_rate_cents_per_km >= 0),
  home_min_fee_cents INTEGER NOT NULL DEFAULT 1000
    CHECK (home_min_fee_cents >= 0),
  home_max_distance_meters INTEGER NOT NULL DEFAULT 15000
    CHECK (home_max_distance_meters > 0),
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
  UNIQUE (id, barbershop_id),
  UNIQUE (barbershop_id, name)
);

CREATE TABLE professionals (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  barbershop_id INTEGER NOT NULL REFERENCES barbershops(id),
  photo_url TEXT,
  description TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  updated_at TIMESTAMP NOT NULL DEFAULT now(),
  UNIQUE (id, barbershop_id)
);

CREATE TABLE professional_services (
  professional_id INTEGER NOT NULL,
  service_id INTEGER NOT NULL,
  barbershop_id INTEGER NOT NULL,
  PRIMARY KEY (professional_id, service_id),
  FOREIGN KEY (professional_id, barbershop_id)
    REFERENCES professionals (id, barbershop_id) ON DELETE CASCADE,
  FOREIGN KEY (service_id, barbershop_id)
    REFERENCES services (id, barbershop_id) ON DELETE CASCADE
);

CREATE TABLE professional_schedules (
  id SERIAL PRIMARY KEY,
  professional_id INTEGER NOT NULL REFERENCES professionals(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  CHECK (start_time < end_time),
  UNIQUE (professional_id, day_of_week, start_time)
);

CREATE TABLE professional_breaks (
  id SERIAL PRIMARY KEY,
  schedule_id INTEGER NOT NULL REFERENCES professional_schedules(id) ON DELETE CASCADE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  CHECK (start_time < end_time),
  UNIQUE (schedule_id, start_time)
);

CREATE TABLE portfolio_photos (
  id SERIAL PRIMARY KEY,
  image_url TEXT NOT NULL,
  label VARCHAR(120) NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  professional_id INTEGER REFERENCES professionals(id) ON DELETE SET NULL
);

CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  barbershop_id INTEGER NOT NULL REFERENCES barbershops(id),
  image_url TEXT NOT NULL,
  name VARCHAR(120) NOT NULL,
  brand VARCHAR(80),
  price_cents INTEGER NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE bookings (
  id SERIAL PRIMARY KEY,
  barbershop_id INTEGER NOT NULL REFERENCES barbershops(id),
  service_id INTEGER NOT NULL,
  client_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  professional_id INTEGER,
  client_name VARCHAR(120) NOT NULL,
  client_phone VARCHAR(30) NOT NULL,
  confirmation_code VARCHAR(12) UNIQUE,
  booking_date DATE NOT NULL,
  booking_time TIME NOT NULL,
  location VARCHAR(20) NOT NULL CHECK (location IN ('barbershop', 'home')),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending', 'confirmed', 'rejected', 'reschedule_proposed', 'cancelled', 'completed'
    )),
  price_cents_snapshot INTEGER CHECK (price_cents_snapshot >= 0),
  duration_minutes_snapshot INTEGER CHECK (duration_minutes_snapshot > 0),
  home_address TEXT,
  travel_distance_meters INTEGER CHECK (travel_distance_meters > 0),
  home_fee_cents INTEGER NOT NULL DEFAULT 0 CHECK (home_fee_cents >= 0),
  proposed_booking_date DATE,
  proposed_booking_time TIME,
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  updated_at TIMESTAMP NOT NULL DEFAULT now(),
  CHECK (
    (proposed_booking_date IS NULL AND proposed_booking_time IS NULL)
    OR (proposed_booking_date IS NOT NULL AND proposed_booking_time IS NOT NULL)
  ),
  CHECK ((status = 'reschedule_proposed') = (proposed_booking_date IS NOT NULL)),
  CHECK (
    client_user_id IS NULL
    OR (
      professional_id IS NOT NULL
      AND price_cents_snapshot IS NOT NULL
      AND duration_minutes_snapshot IS NOT NULL
      AND (
        (location = 'home' AND home_address IS NOT NULL AND travel_distance_meters IS NOT NULL)
        OR (location = 'barbershop' AND home_address IS NULL AND travel_distance_meters IS NULL)
      )
    )
  ),
  FOREIGN KEY (service_id, barbershop_id)
    REFERENCES services (id, barbershop_id),
  FOREIGN KEY (professional_id, barbershop_id)
    REFERENCES professionals (id, barbershop_id),
  CHECK (location = 'home' OR home_fee_cents = 0)
);

CREATE TABLE professional_unavailability (
  id SERIAL PRIMARY KEY,
  professional_id INTEGER NOT NULL REFERENCES professionals(id) ON DELETE CASCADE,
  starts_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP NOT NULL,
  reason VARCHAR(240),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  CHECK (starts_at < ends_at)
);

CREATE TABLE booking_events (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  event_type VARCHAR(32) NOT NULL CHECK (event_type IN (
    'created', 'confirmed', 'rejected', 'reschedule_proposed',
    'reschedule_accepted', 'reschedule_rejected', 'cancelled', 'completed'
  )),
  from_status VARCHAR(24),
  to_status VARCHAR(24) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  type VARCHAR(32) NOT NULL,
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  read_at TIMESTAMP,
  email_status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (email_status IN ('pending', 'sent', 'failed', 'not_requested')),
  email_error TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE booking_messages (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  sender_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_barbershops_active ON barbershops (active);
CREATE UNIQUE INDEX idx_users_phone_unique
  ON users (phone)
  WHERE phone IS NOT NULL;
CREATE UNIQUE INDEX idx_users_email_lower_unique
  ON users (lower(email))
  WHERE email IS NOT NULL;
CREATE INDEX idx_services_barbershop_active
  ON services (barbershop_id, active);
CREATE INDEX idx_professionals_barbershop_active
  ON professionals (barbershop_id, active);
CREATE INDEX idx_professional_services_shop_service
  ON professional_services (barbershop_id, service_id);
CREATE INDEX idx_professional_schedules_day
  ON professional_schedules (professional_id, day_of_week);
CREATE INDEX idx_professional_breaks_schedule
  ON professional_breaks (schedule_id);
CREATE INDEX idx_portfolio_professional_order
  ON portfolio_photos (professional_id, sort_order);
CREATE INDEX idx_products_barbershop_active
  ON products (barbershop_id, active);
CREATE INDEX idx_bookings_barbershop_date
  ON bookings (barbershop_id, booking_date);
CREATE INDEX idx_bookings_date ON bookings (booking_date);
CREATE INDEX idx_bookings_professional_date
  ON bookings (professional_id, booking_date, status);
CREATE INDEX idx_bookings_client_user
  ON bookings (client_user_id);
CREATE INDEX idx_bookings_proposed_slot
  ON bookings (professional_id, proposed_booking_date, proposed_booking_time)
  WHERE status = 'reschedule_proposed';
CREATE INDEX idx_professional_unavailability_window
  ON professional_unavailability (professional_id, starts_at, ends_at);
CREATE INDEX idx_booking_events_booking_created
  ON booking_events (booking_id, created_at);
CREATE INDEX idx_notifications_user_created
  ON notifications (user_id, created_at DESC);
CREATE INDEX idx_notifications_user_unread
  ON notifications (user_id, read_at);
CREATE INDEX idx_booking_messages_booking_created
  ON booking_messages (booking_id, created_at);
