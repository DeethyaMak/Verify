ALTER TABLE orders ADD COLUMN status TEXT NOT NULL DEFAULT 'new';

-- BUG: INSERT without a column list depends on the column order in schema.sql.
INSERT INTO users VALUES (1, 'Ada', 'ada@example.com');

UPDATE orders SET status = 'paid' WHERE total > 0;
