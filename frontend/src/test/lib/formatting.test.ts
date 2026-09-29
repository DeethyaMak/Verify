import { formatCode } from "@/lib/formatting";

/**
 * Dedicated unit tests for formatCode (FE-02E subtask 3), including the
 * lexical-safety guarantees the PR review called out: string and comment
 * *contents* must never be touched by structural reformatting, even when
 * they contain the same `;` / `{` / `}` characters the formatter reflows.
 */
describe("formatCode", () => {
    describe("javascript / typescript", () => {
        it("given a single-line function body, when formatted, then it expands braces and indents the body", () => {
            expect(formatCode("function test(){return 1}", "typescript")).toBe(
                "function test() {\n  return 1\n}\n"
            );
        });

        it("given nested blocks, when formatted, then indentation increases and decreases with nesting depth", () => {
            const code = "function outer(){if(true){return 1}}";
            expect(formatCode(code, "javascript")).toBe(
                "function outer() {\n  if(true) {\n    return 1\n  }\n}\n"
            );
        });

        it("given a string literal containing braces and semicolons, when formatted, then the string content is preserved exactly", () => {
            const code = 'const msg = "a;b{c}d"; console.log(msg);';
            expect(formatCode(code, "javascript")).toBe(
                'const msg = "a;b{c}d";\nconsole.log(msg);\n'
            );
        });

        it("given a line comment containing braces and semicolons, when formatted, then the comment text is preserved exactly", () => {
            const code = "const x = 1; // note; contains { and } chars\nconst y = 2;";
            expect(formatCode(code, "javascript")).toBe(
                "const x = 1;\n// note; contains { and } chars\nconst y = 2;\n"
            );
        });

        it("given a block comment containing braces and semicolons, when formatted, then the comment text is preserved exactly", () => {
            const code = "/* a; b { c } */\nconst x = 1;";
            expect(formatCode(code, "javascript")).toBe("/* a; b { c } */ const x = 1;\n");
        });

        it("given a for-loop with semicolons in its header, when formatted, then the header semicolons stay inline", () => {
            const code = "for(let i=0;i<10;i++){console.log(i);}";
            expect(formatCode(code, "typescript")).toBe(
                "for(let i=0;i<10;i++) {\n  console.log(i);\n}\n"
            );
        });

        it("given an empty or whitespace-only snippet, when formatted, then it returns an empty string", () => {
            expect(formatCode("", "typescript")).toBe("");
            expect(formatCode("   \n  ", "typescript")).toBe("");
        });

        it("given a dangling assignment, when formatted, then it throws instead of producing broken code", () => {
            expect(() => formatCode("const x = ;", "javascript")).toThrow();
        });
    });

    describe("java", () => {
        it("given a single-line method body, when formatted, then it expands braces and indents the body", () => {
            expect(formatCode("class A{void run(){System.out.println(1);}}", "java")).toBe(
                "class A {\n  void run() {\n    System.out.println(1);\n  }\n}\n"
            );
        });

        it("given a dangling assignment, when formatted, then it throws instead of producing broken code", () => {
            expect(() => formatCode("int x = ;", "java")).toThrow();
        });
    });

    describe("python", () => {
        it("given a simple function, when formatted, then the body is indented under the def line", () => {
            const code = "def greet():\nreturn 'hi'";
            expect(formatCode(code, "python")).toBe("def greet():\n  return 'hi'\n");
        });

        it("given nested class and method definitions, when formatted, then indentation compounds per nesting level", () => {
            const code = "class Greeter:\ndef greet(self):\nprint('hi')";
            expect(formatCode(code, "python")).toBe(
                "class Greeter:\n  def greet(self):\n    print('hi')\n"
            );
        });

        it("given an else branch, when formatted, then it dedents to match its if before re-indenting the body", () => {
            const code = "if x:\npass\nelse:\npass";
            expect(formatCode(code, "python")).toBe("if x:\n  pass\nelse:\n  pass\n");
        });

        it("given a def with no colon, when formatted, then it throws instead of guessing structure", () => {
            expect(() => formatCode("def broken(", "python")).toThrow();
        });

        it("given a dangling assignment, when formatted, then it throws instead of producing broken code", () => {
            expect(() => formatCode("x = ", "python")).toThrow();
        });
    });
});
