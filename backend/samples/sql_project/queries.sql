-- Reports. Seeded with cross-file bugs: columns that the schema does not have.

-- BUG: orders has user_id, not customer_id.
SELECT o.id, o.customer_id, o.total
FROM orders o
WHERE o.total > 100;

-- BUG: users has name, not full_name.
SELECT u.full_name, COUNT(o.id) AS orders
FROM users u
JOIN orders o ON o.user_id = u.id
GROUP BY u.full_name;

-- BUG: no WHERE, so every order is deleted.
DELETE FROM orders;

SELECT * FROM big_orders;
