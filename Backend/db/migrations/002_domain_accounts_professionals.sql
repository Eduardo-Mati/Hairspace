BEGIN;

ALTER TABLE users
  ALTER COLUMN email DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS phone VARCHAR(30),
  ADD COLUMN IF NOT EXISTS address TEXT;

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_role_check,
  DROP CONSTRAINT IF EXISTS users_email_role_check,
  DROP CONSTRAINT IF EXISTS users_phone_format_check,
  ADD CONSTRAINT users_role_check
    CHECK (role IN ('admin', 'client', 'professional', 'general_manager')),
  ADD CONSTRAINT users_email_role_check
    CHECK (role NOT IN ('admin', 'general_manager') OR email IS NOT NULL),
  ADD CONSTRAINT users_phone_format_check
    CHECK (phone IS NULL OR phone ~ '^[0-9]{10,11}$');

ALTER TABLE barbershops
  ALTER COLUMN owner_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS business_type VARCHAR(20) NOT NULL DEFAULT 'barbershop',
  ADD COLUMN IF NOT EXISTS logo_url TEXT;

ALTER TABLE barbershops
  DROP CONSTRAINT IF EXISTS barbershops_business_type_check,
  ADD CONSTRAINT barbershops_business_type_check
    CHECK (business_type IN ('barbershop', 'salon'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique
  ON users (phone)
  WHERE phone IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower_unique
  ON users (lower(email))
  WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS professionals (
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

CREATE TABLE IF NOT EXISTS professional_services (
  professional_id INTEGER NOT NULL,
  service_id INTEGER NOT NULL,
  barbershop_id INTEGER NOT NULL,
  PRIMARY KEY (professional_id, service_id),
  FOREIGN KEY (professional_id, barbershop_id)
    REFERENCES professionals (id, barbershop_id) ON DELETE CASCADE,
  FOREIGN KEY (service_id, barbershop_id)
    REFERENCES services (id, barbershop_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS professional_schedules (
  id SERIAL PRIMARY KEY,
  professional_id INTEGER NOT NULL REFERENCES professionals(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  CHECK (start_time < end_time),
  UNIQUE (professional_id, day_of_week, start_time)
);

CREATE TABLE IF NOT EXISTS professional_breaks (
  id SERIAL PRIMARY KEY,
  schedule_id INTEGER NOT NULL REFERENCES professional_schedules(id) ON DELETE CASCADE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  CHECK (start_time < end_time),
  UNIQUE (schedule_id, start_time)
);

ALTER TABLE portfolio_photos
  ADD COLUMN IF NOT EXISTS professional_id INTEGER
    REFERENCES professionals(id) ON DELETE SET NULL;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS client_user_id INTEGER
    REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS professional_id INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'bookings_professional_shop_fkey'
      AND conrelid = 'bookings'::regclass
  ) THEN
    ALTER TABLE bookings
      ADD CONSTRAINT bookings_professional_shop_fkey
      FOREIGN KEY (professional_id, barbershop_id)
      REFERENCES professionals (id, barbershop_id);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_professionals_barbershop_active
  ON professionals (barbershop_id, active);
CREATE INDEX IF NOT EXISTS idx_professional_services_shop_service
  ON professional_services (barbershop_id, service_id);
CREATE INDEX IF NOT EXISTS idx_professional_schedules_day
  ON professional_schedules (professional_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_professional_breaks_schedule
  ON professional_breaks (schedule_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_professional_order
  ON portfolio_photos (professional_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_bookings_professional_date
  ON bookings (professional_id, booking_date);
CREATE INDEX IF NOT EXISTS idx_bookings_client_user
  ON bookings (client_user_id);

COMMIT;
