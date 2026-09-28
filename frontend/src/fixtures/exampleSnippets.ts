/**
 * Example/placeholder snippets shown in the empty CodeSnippetInput editor,
 * keyed by the languages Verify can audit. Each snippet is the canonical
 * "Hello, World!" program for that language, per FE-02A.
 *
 * NOTE: The backend does not yet declare a formal supported-language list
 * (see backend/main.py). This set is a reasonable starting default and
 * should be reconciled once the backend exposes supported languages.
 */
export const exampleSnippets: Record<string, string> = {
    python: 'print("Hello, World!")',
    javascript: 'console.log("Hello, World!");',
    typescript: 'console.log("Hello, World!");',
    java: [
        "public class Main {",
        "  public static void main(String[] args) {",
        '    System.out.println("Hello, World!");',
        "  }",
        "}",
    ].join("\n"),
    cpp: [
        "#include <iostream>",
        "",
        "int main() {",
        '  std::cout << "Hello, World!" << std::endl;',
        "  return 0;",
        "}",
    ].join("\n"),
    go: [
        "package main",
        "",
        'import "fmt"',
        "",
        "func main() {",
        '  fmt.Println("Hello, World!")',
        "}",
    ].join("\n"),
};

export const defaultLanguage = "python";
