from .report import percent


def label(value):
    return f"{value}%"


def render(done, total):
    return label(percent(done, total))
