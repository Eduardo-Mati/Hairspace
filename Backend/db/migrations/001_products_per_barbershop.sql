BEGIN;

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS barbershop_id INTEGER REFERENCES barbershops(id);

CREATE TEMP TABLE products_without_barbershop
ON COMMIT DROP
AS
SELECT id, image_url, name, brand, price_cents, active
FROM products
WHERE barbershop_id IS NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM products_without_barbershop)
     AND NOT EXISTS (SELECT 1 FROM barbershops WHERE active = true) THEN
    RAISE EXCEPTION 'Não há barbearias ativas para receber os produtos existentes.';
  END IF;
END
$$;

UPDATE products
SET barbershop_id = (
  SELECT id
  FROM barbershops
  WHERE active = true
  ORDER BY id
  LIMIT 1
)
WHERE barbershop_id IS NULL;

INSERT INTO products (barbershop_id, image_url, name, brand, price_cents, active)
SELECT shop.id, legacy.image_url, legacy.name, legacy.brand, legacy.price_cents, legacy.active
FROM barbershops shop
CROSS JOIN products_without_barbershop legacy
WHERE shop.active = true
  AND shop.id <> (
    SELECT id
    FROM barbershops
    WHERE active = true
    ORDER BY id
    LIMIT 1
  );

ALTER TABLE products
  ALTER COLUMN barbershop_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_barbershop_active
  ON products (barbershop_id, active);

COMMIT;
