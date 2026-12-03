BEGIN;

UPDATE products
SET price_cents = price_cents + 100
WHERE id = 1;

INSERT INTO price_changes (product_id, change_cents)
VALUES (1, 100);

SELECT id, price_cents
FROM products
WHERE id = 1;

COMMIT;
