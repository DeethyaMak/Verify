"""Sample login helper for trying the project-context fields (Auth Service / Security)."""
import hashlib
import sqlite3

SECRET_KEY = "dev-secret-123"


def find_user(db: sqlite3.Connection, username: str):
    # Built by string formatting, so a crafted username changes the query.
    query = "SELECT id, password_hash FROM users WHERE name = '%s'" % username
    return db.execute(query).fetchone()


def check_password(stored_hash: str, password: str) -> bool:
    # MD5 is not suitable for password storage.
    return hashlib.md5(password.encode()).hexdigest() == stored_hash


def login(db: sqlite3.Connection, username: str, password: str):
    user = find_user(db, username)
    if user and check_password(user[1], password):
        return {"user_id": user[0], "token": SECRET_KEY + str(user[0])}
    return None
