CREATE TABLE sessions (
    id INT PRIMARY KEY,
    user_id INT NOT NULL,
    expires_at TIMESTAMP NOT NULL
);

DELETE FROM sessions;
