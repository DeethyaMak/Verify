# Acme Python Coding Standards

These rules apply to all Python code in the Acme backend. Rules marked **must** are
required. Rules marked **should** are recommended.

## 1. Documentation

1.1 Every public function and class **must** have a docstring that says what it does.

1.2 Functions that can raise an exception **should** name it in the docstring.

## 2. Naming

2.1 Functions and variables **must** use `snake_case`.

2.2 Classes **must** use `PascalCase`.

2.3 Constants **must** be written in `UPPER_SNAKE_CASE`.

2.4 Names **must not** be a single letter, except loop counters (`i`, `j`) and `_`.

## 3. Error handling

3.1 Code **must not** use a bare `except:` clause. Catch the specific exception.

3.2 Code **must not** silently swallow an error with `except ...: pass`. Log it or
re-raise it.

## 4. Security

4.1 Passwords, API keys and tokens **must not** be written in source code. Read them
from environment variables.

4.2 SQL **must** be built with query parameters. Never join user input into a SQL
string with `+`, `%` or an f-string.

## 5. Structure

5.1 Functions **should** be no longer than 30 lines.

5.2 Functions **should** take no more than 4 parameters. Group related values in an
object instead.

5.3 Code **should not** use `print()` for diagnostics. Use the `logging` module.

## 6. Type hints

6.1 Public functions **should** have type hints on their parameters and return value.
