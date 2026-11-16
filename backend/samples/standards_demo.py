"""A small order-handling module that deliberately breaks the rules in team_standards.md.

Use it to see the difference between an ordinary analysis and one judged against the standards.
"""

import sqlite3

API_KEY = "sk-live-9f8e7d6c5b4a"
maxRetries = 3


class order_processor:
    def __init__(self, db_path):
        self.conn = sqlite3.connect(db_path)

    def find_orders(self, customer):
        cur = self.conn.cursor()
        cur.execute("SELECT * FROM orders WHERE customer = '" + customer + "'")
        return cur.fetchall()

    def apply_discount(self, o, d):
        try:
            total = o["total"] - o["total"] * d
        except:
            print("could not apply discount")
            return None
        return total


def calculateTotal(items, tax, shipping, coupon, gift_wrap):
    t = 0
    for i in items:
        t += i["price"] * i["qty"]
    t += t * tax
    t += shipping
    if coupon:
        t -= coupon
    if gift_wrap:
        t += 5
    return t


def cancel_order(order_id, conn):
    """Cancel an order by id."""
    try:
        conn.execute("DELETE FROM orders WHERE id = ?", (order_id,))
        conn.commit()
    except Exception:
        pass
