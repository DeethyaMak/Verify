from app.analysis import ast_parser


def function_names(source):
    summary = ast_parser.parse(source)
    return [fn.name for fn in summary.functions]


def test_finds_plain_function():
    source = "def add(a, b):\n    return a + b\n"
    assert function_names(source) == ["add"]


def test_finds_async_function():
    source = "async def fetch(url):\n    return url\n"
    assert function_names(source) == ["fetch"]


def test_finds_decorated_function():
    source = (
        "import functools\n"
        "\n"
        "@functools.cache\n"
        "def slow_square(x):\n"
        "    return x * x\n"
    )
    assert function_names(source) == ["slow_square"]


def test_finds_decorated_class_and_its_decorated_methods():
    source = (
        "from dataclasses import dataclass\n"
        "\n"
        "@dataclass\n"
        "class Point:\n"
        "    x: int\n"
        "\n"
        "    @staticmethod\n"
        "    def origin():\n"
        "        return Point(0)\n"
        "\n"
        "    def flip(self):\n"
        "        return Point(-self.x)\n"
    )
    summary = ast_parser.parse(source)
    assert [cls.name for cls in summary.classes] == ["Point"]
    assert [m.name for m in summary.classes[0].methods] == ["origin", "flip"]


def test_complexity_counts_each_branch():
    source = (
        "def grade(score):\n"
        "    if score > 90:\n"
        "        return 'A'\n"
        "    elif score > 80:\n"
        "        return 'B'\n"
        "    return 'C'\n"
    )
    fn = ast_parser.parse(source).functions[0]
    # 1 base path + 1 for the if + 1 for the elif
    assert fn.complexity == 3
