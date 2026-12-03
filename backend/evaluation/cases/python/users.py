import sqlite3


def find_user(connection: sqlite3.Connection, username: str):
    cursor = connection.cursor()
    cursor.execute(f"SELECT id, email FROM users WHERE name = '{username}'")
    return cursor.fetchone()


def add_tag(tag: str, tags: list = []):
    tags.append(tag)
    return tags
