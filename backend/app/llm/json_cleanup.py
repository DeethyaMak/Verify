"""Reads the JSON a model wrote even when it made small structural mistakes, so one stray character does not fail
a whole file's review.

Used only after a strict parse has already failed, so valid output is never touched. It is a lenient reader that
returns clean JSON: it tolerates comments, single-quoted or unquoted keys, doubled or trailing commas, missing
commas, stray closing brackets, an array closed too early with more items after it, and an answer cut off part
way (the unfinished last item is dropped, never guessed at). It only ever drops or re-quotes; it cannot invent a
value. Anything it cannot read comes back unchanged, and the caller's normal validation error follows."""

from __future__ import annotations

import json
import re
from json.decoder import JSONDecodeError, scanstring
from typing import Any

_NUMBER = re.compile(r"-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?")
_BARE_KEY = re.compile(r"[A-Za-z_][\w\-]*")
_LITERALS = {"true": True, "false": False, "null": None, "True": True, "False": False, "None": None}


class _Unreadable(Exception):
    """The text is not something this reader can make sense of."""


class _Truncated(Exception):
    """The text ended inside a value. `partial` is what had been read of the container that was open."""

    def __init__(self, partial: Any = None):
        super().__init__()
        self.partial = partial


class _Reader:
    def __init__(self, text: str):
        self.text, self.i = text, 0
        self.cut = False  # a cut-off item has been dropped; the containers around it simply end

    # ------------------------------------------------------------ helpers
    def _skip(self, commas: bool = False) -> None:
        """Whitespace and comments, and optionally commas (a model is careless with them)."""
        text = self.text
        while self.i < len(text):
            char = text[self.i]
            if char.isspace() or (commas and char == ","):
                self.i += 1
            elif text.startswith("//", self.i):
                end = text.find("\n", self.i)
                self.i = len(text) if end == -1 else end + 1
            elif text.startswith("/*", self.i):
                end = text.find("*/", self.i + 2)
                self.i = len(text) if end == -1 else end + 2
            else:
                break

    def _peek(self) -> str:
        return self.text[self.i] if self.i < len(self.text) else ""

    # ------------------------------------------------------------ values
    def value(self) -> Any:
        self._skip()
        char = self._peek()
        if char == "":
            raise _Truncated()
        if char == "{":
            return self.object()
        if char == "[":
            return self.array()
        if char in "\"'":
            return self.string()
        match = _NUMBER.match(self.text, self.i)
        if match:
            self.i = match.end()
            return json.loads(match.group())
        word = re.match(r"[A-Za-z]+", self.text[self.i :])
        if word and word.group() in _LITERALS:
            self.i += len(word.group())
            return _LITERALS[word.group()]
        raise _Unreadable()

    def string(self) -> str:
        quote = self._peek()
        self.i += 1
        if quote == '"':
            try:
                value, end = scanstring(self.text, self.i, False)
            except JSONDecodeError as exc:
                if "Unterminated" in exc.msg:
                    raise _Truncated() from None
                raise _Unreadable() from None
            self.i = end
            return value
        out = []  # single-quoted
        while self.i < len(self.text):
            char = self.text[self.i]
            self.i += 1
            if char == "\\" and self.i < len(self.text):
                out.append(json.loads(f'"\\{self.text[self.i]}"') if self.text[self.i] in 'nrtbf"\\/' else self.text[self.i])
                self.i += 1
            elif char == quote:
                return "".join(out)
            else:
                out.append(char)
        raise _Truncated()

    def key(self) -> str:
        char = self._peek()
        if char in "\"'":
            return self.string()
        match = _BARE_KEY.match(self.text, self.i)
        if not match:
            raise _Unreadable()
        self.i = match.end()
        if self._peek() == '"':  # a key whose opening quote was forgotten: line"
            self.i += 1
        return match.group()

    # ------------------------------------------------------------ containers
    def array(self) -> list:
        self.i += 1
        items: list = []
        while True:
            self._skip(commas=True)
            char = self._peek()
            if char == "":
                self.cut = True  # a list cut off between items keeps the complete ones
                return items
            if char == "]":
                self.i += 1
                return items
            if char == "}":  # a stray closer
                self.i += 1
                continue
            try:
                items.append(self.value())
            except _Truncated:
                self.cut, self.i = True, len(self.text)  # the unfinished item is dropped; the text has ended

    def object(self) -> dict:
        self.i += 1
        members: dict = {}
        last_key: str | None = None
        while True:
            self._skip(commas=True)
            char = self._peek()
            if char == "":
                if self.cut:
                    return members
                raise _Truncated(members)
            if char == "}":
                self.i += 1
                return members
            if char == "]":  # a stray closer
                self.i += 1
                continue
            if char in "{[":
                # More items after the list was closed too early: they belong to that list.
                if last_key is not None and isinstance(members[last_key], list):
                    try:
                        members[last_key].append(self.value())
                    except _Truncated:
                        self.cut, self.i = True, len(self.text)
                    continue
                raise _Unreadable()
            try:
                name = self.key()
                self._skip()
                if self._peek() != ":":
                    raise _Unreadable()
                self.i += 1
                members[name] = self.value()
                last_key = name
            except _Truncated:
                raise _Truncated(members) from None  # cut off inside this object: the parent drops it

    # ------------------------------------------------------------ entry
    def read(self) -> Any:
        starts = [at for at in (self.text.find("{"), self.text.find("[")) if at != -1]
        if not starts:
            raise _Unreadable()
        self.i = min(starts)
        try:
            return self.value()
        except _Truncated as cut:
            if cut.partial is None:
                raise _Unreadable() from None
            return cut.partial


def repair_json(text: str) -> str:
    """The first JSON object or array in `text` as clean JSON. Raises ValueError when it cannot be read."""
    try:
        return json.dumps(_Reader(text).read(), ensure_ascii=False)
    except (_Unreadable, RecursionError):
        raise ValueError("The text is not JSON this reader can repair.") from None


def parse_or_repair(text: str) -> str:
    """`text` if it is already valid JSON; else the repaired text if it can be; else `text` unchanged."""
    try:
        json.loads(text)
        return text
    except ValueError:
        pass
    try:
        return repair_json(text)
    except ValueError:
        return text
