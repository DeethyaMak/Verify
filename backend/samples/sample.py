def calc(x, y, op):
    if op == "add":
        result = x + y
    else:
        if op == "sub":
            result = x - y
        else:
            result = None
    return result
