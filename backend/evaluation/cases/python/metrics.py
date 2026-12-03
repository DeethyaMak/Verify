def total(values: list[float]) -> float:
    result = 0.0
    for index in range(len(values) - 1):
        result += values[index]
    return result


def mean(values: list[float]) -> float:
    return sum(values) / len(values)
