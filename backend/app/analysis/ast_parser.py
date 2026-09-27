from __future__ import annotations

import ast

from pydantic import BaseModel


class FunctionInfo(BaseModel):
    name: str
    line_start: int
    line_end: int
    arg_count: int
    has_docstring: bool
    complexity: int
    max_nesting_depth: int


class ClassInfo(BaseModel):
    name: str
    line_start: int
    line_end: int
    has_docstring: bool
    methods: list[FunctionInfo]


class AstSummary(BaseModel):
    total_lines: int
    functions: list[FunctionInfo]
    classes: list[ClassInfo]


def parse(source: str) -> AstSummary:
    tree = ast.parse(source)
    total_lines = len(source.splitlines())

    functions = [
        _function_info(node)
        for node in tree.body
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
    ]
    classes = [
        _class_info(node)
        for node in tree.body
        if isinstance(node, ast.ClassDef)
    ]
    return AstSummary(total_lines=total_lines, functions=functions, classes=classes)


def _function_info(node: ast.FunctionDef | ast.AsyncFunctionDef) -> FunctionInfo:
    return FunctionInfo(
        name=node.name,
        line_start=node.lineno,
        line_end=node.end_lineno or node.lineno,
        arg_count=len(node.args.args),
        has_docstring=ast.get_docstring(node) is not None,
        complexity=_cyclomatic_complexity(node),
        max_nesting_depth=_max_nesting_depth(node),
    )


def _class_info(node: ast.ClassDef) -> ClassInfo:
    methods = [
        _function_info(item)
        for item in node.body
        if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef))
    ]
    return ClassInfo(
        name=node.name,
        line_start=node.lineno,
        line_end=node.end_lineno or node.lineno,
        has_docstring=ast.get_docstring(node) is not None,
        methods=methods,
    )


_DECISION_NODES = (
    ast.If, ast.For, ast.AsyncFor, ast.While, ast.ExceptHandler,
    ast.With, ast.AsyncWith, ast.BoolOp, ast.IfExp, ast.comprehension,
)


def _cyclomatic_complexity(node: ast.AST) -> int:
    return 1 + sum(1 for n in ast.walk(node) if isinstance(n, _DECISION_NODES))


def _max_nesting_depth(node: ast.AST, depth: int = 0) -> int:
    compound = (ast.If, ast.For, ast.AsyncFor, ast.While, ast.With, ast.AsyncWith, ast.Try)
    deepest = depth
    for child in ast.iter_child_nodes(node):
        child_depth = depth + 1 if isinstance(child, compound) else depth
        deepest = max(deepest, _max_nesting_depth(child, child_depth))
    return deepest
