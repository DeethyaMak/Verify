import sqlite3
from contextlib import closing


def find_emails(connection: sqlite3.Connection, domain: str) -> list[str]:
    """Email addresses ending in the given domain."""
    with closing(connection.cursor()) as cursor:
        cursor.execute("SELECT email FROM users WHERE email LIKE ?", (f"%@{domain}",))
        return [row[0] for row in cursor.fetchall()]


def rename_user(connection: sqlite3.Connection, user_id: int, name: str) -> bool:
    """Returns False when there is no such user."""
    with connection:
        cursor = connection.execute("UPDATE users SET name = ? WHERE id = ?", (name, user_id))
    return cursor.rowcount == 1
