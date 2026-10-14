from .calc import safe_div
from .helpers import label


def percent(done, total):
    ratio = safe_div(done, total)
    return round(ratio * 100, 1)


def summary(done):
    return label(safe_div(done))
