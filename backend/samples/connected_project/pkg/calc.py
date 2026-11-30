def safe_div(a: float, b: float) -> float | None:
    """Divide a by b, or return None when b is zero."""
    if b == 0:
        return None
    return a / b
