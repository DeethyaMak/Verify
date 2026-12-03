SELECT c.id, c.name
FROM customers c
WHERE c.id NOT IN (SELECT o.customer_id FROM orders o);

SELECT c.name, o.total
FROM customers c, orders o;
