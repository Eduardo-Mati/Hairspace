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
  business_type VARCHAR(20) NOT NULL DEFAULT 'barbershop'
    CHECK (business_type IN ('barbershop', 'salon')),
  logo_url TEXT,
  primary_color VARCHAR(7) NOT NULL
    CHECK (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color VARCHAR(7) NOT NULL
    CHECK (accent_color ~ '^#[0-9a-fA-F]{6}$'),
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
  booking_time VARCHAR(10) NOT NULL,
  location VARCHAR(20) NOT NULL CHECK (location IN ('barbershop', 'home')),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'rejected')),
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  updated_at TIMESTAMP NOT NULL DEFAULT now(),
  FOREIGN KEY (service_id, barbershop_id)
    REFERENCES services (id, barbershop_id),
  FOREIGN KEY (professional_id, barbershop_id)
    REFERENCES professionals (id, barbershop_id),
  UNIQUE (barbershop_id, booking_date, booking_time)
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
  ON bookings (professional_id, booking_date);
CREATE INDEX idx_bookings_client_user
  ON bookings (client_user_id);
