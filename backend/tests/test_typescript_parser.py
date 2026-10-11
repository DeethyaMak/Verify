from app.analysis import typescript_parser


def function_names(source):
    summary = typescript_parser.parse(source)
    return [fn.name for fn in summary.functions]


# The login handler from the team's own design mockup (docs/issues/Code Snippet.png).
MOCKUP_SOURCE = """\
import { Request, Response } from 'express';
import { db } from '../database';

export async function signIn(req: Request, res: Response) {
  const { email, password } = req.body;

  const query = `SELECT * FROM users WHERE email = '${email}'`;
  const user = await db.query(query);

  if (!user || user.password !== password) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  req.session.userId = user.id;
  return res.json({ authenticated: true });
}
"""


def test_finds_function_from_design_mockup():
    summary = typescript_parser.parse(MOCKUP_SOURCE)
    assert [fn.name for fn in summary.functions] == ["signIn"]
    fn = summary.functions[0]
    assert fn.arg_count == 2
    assert fn.line_start == 4
    assert fn.line_end == 16
    # 1 base path + 1 for the if + 1 for ||
    assert fn.complexity == 3


def test_finds_plain_function():
    assert function_names("function add(a: number, b: number) { return a + b; }") == ["add"]


def test_finds_typed_arrow_function():
    source = "const double = (x: number): number => x * 2;"
    assert function_names(source) == ["double"]


def test_finds_exported_arrow_function():
    source = "export const greet = (name: string) => `hi ${name}`;"
    assert function_names(source) == ["greet"]


def test_finds_exported_class():
    source = "export class Cart { total(): number { return 0; } }"
    summary = typescript_parser.parse(source)
    assert [cls.name for cls in summary.classes] == ["Cart"]
    assert [m.name for m in summary.classes[0].methods] == ["total"]


def test_finds_exported_abstract_class():
    source = "export abstract class Shape { abstract area(): number; describe() { return 'shape'; } }"
    summary = typescript_parser.parse(source)
    assert [cls.name for cls in summary.classes] == ["Shape"]
