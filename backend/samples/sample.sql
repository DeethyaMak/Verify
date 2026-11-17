-- Orders and payments. Seeded with bugs for testing the reviewer.
CREATE TABLE accounts (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL,
    balance NUMERIC(12, 2) NOT NULL DEFAULT 0
);

CREATE TABLE payments (
    id SERIAL PRIMARY KEY,
    account_id INT REFERENCES accounts (id),
    amount NUMERIC(12, 2) NOT NULL,
    paid_at TIMESTAMP NOT NULL DEFAULT now()
);

-- BUG: no primary key.
CREATE TABLE audit_log (
    account_id INT,
    note TEXT
);

-- BUG: the two updates are not in one transaction, so a failure between them loses money.
UPDATE accounts SET balance = balance - 50 WHERE id = 1;
UPDATE accounts SET balance = balance + 50 WHERE id = 2;

-- BUG: no WHERE, so every account is zeroed.
UPDATE accounts SET balance = 0;

-- BUG: SELECT * and a function on the filtered column, which stops an index being used.
SELECT * FROM accounts WHERE lower(email) = 'a@example.com';

-- BUG: = NULL never matches.
SELECT id FROM payments WHERE paid_at = NULL;

-- BUG: NOT IN with a subquery that can return NULL.
SELECT id FROM accounts WHERE id NOT IN (SELECT account_id FROM payments);

-- BUG: INSERT without a column list.
INSERT INTO accounts VALUES (3, 'c@example.com', 10);

-- BUG: SQL built by joining strings (injection).
CREATE OR REPLACE FUNCTION find_account(search TEXT) RETURNS SETOF accounts AS $$
BEGIN
    RETURN QUERY EXECUTE 'SELECT * FROM accounts WHERE email = ''' || search || '''';
END;
$$ LANGUAGE plpgsql;
