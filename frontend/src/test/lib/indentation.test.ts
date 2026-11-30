import { detectIndentSpaces } from "@/lib/indentation";

/**
 * TDD tests for detectIndentSpaces, used to make the EditorStatusBar's
 * "Spaces: N" reading reflect the snippet's actual indentation instead of
 * a hardcoded default.
 */
describe("detectIndentSpaces", () => {
    it("given code with no indentation, when detected, then it falls back to 2", () => {
        expect(detectIndentSpaces("const x = 1;\nconst y = 2;")).toBe(2);
    });

    it("given empty code, when detected, then it falls back to 2", () => {
        expect(detectIndentSpaces("")).toBe(2);
    });

    it("given code indented with 4 spaces, when detected, then it returns 4", () => {
        const code = "function greet() {\n    return 'hi';\n}\n";
        expect(detectIndentSpaces(code)).toBe(4);
    });

    it("given code indented with 2 spaces, when detected, then it returns 2", () => {
        const code = "if True:\n  pass\n";
        expect(detectIndentSpaces(code)).toBe(2);
    });

    it("given mixed indentation widths, when detected, then it returns the smallest non-zero indent", () => {
        const code = "class A:\n  def a(self):\n    pass\n";
        expect(detectIndentSpaces(code)).toBe(2);
    });

    it("given only tab-indented lines, when detected, then it falls back to 2", () => {
        const code = "function greet() {\n\treturn 'hi';\n}\n";
        expect(detectIndentSpaces(code)).toBe(2);
    });
});
