BEGIN;

ALTER TABLE barbershops
  ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo',
  ADD COLUMN IF NOT EXISTS home_rate_cents_per_km INTEGER NOT NULL DEFAULT 200,
  ADD COLUMN IF NOT EXISTS home_min_fee_cents INTEGER NOT NULL DEFAULT 1000,
  ADD COLUMN IF NOT EXISTS home_max_distance_meters INTEGER NOT NULL DEFAULT 15000;

DO $$
DECLARE
  booking_time_type TEXT;
BEGIN
  SELECT data_type INTO booking_time_type
  FROM information_schema.columns
  WHERE table_schema = current_schema()
    AND table_name = 'bookings'
    AND column_name = 'booking_time';

  IF booking_time_type = 'character varying' THEN
    IF EXISTS (
    SELECT 1
    FROM bookings
    WHERE booking_time !~ '^([01]?[0-9]|2[0-3])h$'
      AND booking_time !~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$'
    ) THEN
      RAISE EXCEPTION 'Há booking_time legado inválido; corrija os horários antes da migration.';
    END IF;

    ALTER TABLE bookings
      ALTER COLUMN booking_time TYPE TIME USING (
        CASE
          WHEN booking_time ~ '^([01]?[0-9]|2[0-3])h$'
            THEN replace(booking_time, 'h', ':00')::time
          ELSE booking_time::time
        END
      );
  END IF;
END
$$;

ALTER TABLE bookings
  DROP CONSTRAINT IF EXISTS bookings_barbershop_id_booking_date_booking_time_key,
  DROP CONSTRAINT IF EXISTS bookings_status_check,
  DROP CONSTRAINT IF EXISTS bookings_price_snapshot_check,
  DROP CONSTRAINT IF EXISTS bookings_duration_snapshot_check,
  DROP CONSTRAINT IF EXISTS bookings_travel_distance_check,
  DROP CONSTRAINT IF EXISTS bookings_home_fee_check,
  DROP CONSTRAINT IF EXISTS bookings_proposed_slot_check,
  DROP CONSTRAINT IF EXISTS bookings_proposed_status_check,
  DROP CONSTRAINT IF EXISTS bookings_new_client_booking_check,
  DROP CONSTRAINT IF EXISTS bookings_shop_fee_check,
  ADD COLUMN IF NOT EXISTS price_cents_snapshot INTEGER,
  ADD COLUMN IF NOT EXISTS duration_minutes_snapshot INTEGER,
  ADD COLUMN IF NOT EXISTS home_address TEXT,
  ADD COLUMN IF NOT EXISTS travel_distance_meters INTEGER,
  ADD COLUMN IF NOT EXISTS home_fee_cents INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS proposed_booking_date DATE,
  ADD COLUMN IF NOT EXISTS proposed_booking_time TIME,
  ADD CONSTRAINT bookings_status_check
    CHECK (status IN (
      'pending', 'confirmed', 'rejected', 'reschedule_proposed', 'cancelled', 'completed'
    )),
  ADD CONSTRAINT bookings_price_snapshot_check
    CHECK (price_cents_snapshot IS NULL OR price_cents_snapshot >= 0),
  ADD CONSTRAINT bookings_duration_snapshot_check
    CHECK (duration_minutes_snapshot IS NULL OR duration_minutes_snapshot > 0),
  ADD CONSTRAINT bookings_travel_distance_check
    CHECK (travel_distance_meters IS NULL OR travel_distance_meters > 0),
  ADD CONSTRAINT bookings_home_fee_check
    CHECK (home_fee_cents >= 0),
  ADD CONSTRAINT bookings_proposed_slot_check
    CHECK (
      (proposed_booking_date IS NULL AND proposed_booking_time IS NULL)
      OR (proposed_booking_date IS NOT NULL AND proposed_booking_time IS NOT NULL)
    ),
  ADD CONSTRAINT bookings_proposed_status_check
    CHECK ((status = 'reschedule_proposed') = (proposed_booking_date IS NOT NULL)),
  ADD CONSTRAINT bookings_new_client_booking_check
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
  ADD CONSTRAINT bookings_shop_fee_check
    CHECK (location = 'home' OR home_fee_cents = 0);

ALTER TABLE barbershops
  DROP CONSTRAINT IF EXISTS barbershops_home_rate_check,
  DROP CONSTRAINT IF EXISTS barbershops_home_min_fee_check,
  DROP CONSTRAINT IF EXISTS barbershops_home_max_distance_check,
  ADD CONSTRAINT barbershops_home_rate_check CHECK (home_rate_cents_per_km >= 0),
  ADD CONSTRAINT barbershops_home_min_fee_check CHECK (home_min_fee_cents >= 0),
  ADD CONSTRAINT barbershops_home_max_distance_check CHECK (home_max_distance_meters > 0);

CREATE TABLE IF NOT EXISTS professional_unavailability (
  id SERIAL PRIMARY KEY,
  professional_id INTEGER NOT NULL REFERENCES professionals(id) ON DELETE CASCADE,
  starts_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP NOT NULL,
  reason VARCHAR(240),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  CHECK (starts_at < ends_at)
);

CREATE TABLE IF NOT EXISTS booking_events (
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

DROP INDEX IF EXISTS idx_bookings_professional_date;
CREATE INDEX idx_bookings_professional_date
  ON bookings (professional_id, booking_date, status);
CREATE INDEX IF NOT EXISTS idx_bookings_proposed_slot
  ON bookings (professional_id, proposed_booking_date, proposed_booking_time)
  WHERE status = 'reschedule_proposed';
CREATE INDEX IF NOT EXISTS idx_professional_unavailability_window
  ON professional_unavailability (professional_id, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_booking_events_booking_created
  ON booking_events (booking_id, created_at);

COMMIT;
