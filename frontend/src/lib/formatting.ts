import type { SupportedLanguage } from "@/lib/languages";

/**
 * Guards against attempting to "format" code with an incomplete assignment
 * (e.g. `const x = ;`), which has no sensible formatted form. Shared by the
 * script-like (JS/TS/Java) and Python formatters instead of duplicating the
 * same regex in each.
 */
function assertNoDanglingAssignment(code: string) {
    if (/=\s*;/.test(code) || /=\s*$/m.test(code)) {
        throw new Error("Formatting failed.");
    }
}

/**
 * Lexically-aware re-indenter for brace/semicolon languages (JavaScript,
 * TypeScript, Java). Unlike a naive regex replace, this walks the code
 * character-by-character and tracks whether it is inside a string literal
 * (', ", `), a line comment (//), or a block comment (/* ... *\/), so
 * structural reformatting (line breaks + indentation around `{`, `}`, `;`)
 * is only ever applied to actual code — string and comment *contents* are
 * copied through byte-for-byte and can never be corrupted. Parenthesis depth
 * is tracked so a `;` inside a `for (...)` head is left inline instead of
 * being split onto its own line.
 *
 * This intentionally does not invent missing semicolons or otherwise rewrite
 * statements it doesn't fully understand — it only re-flows existing
 * structural characters, which keeps it safe on arbitrary pasted code.
 */
function formatScriptLike(code: string, options: { preprocessor?: boolean } = {}): string {
    const trimmed = code.trim();
    if (trimmed.length === 0) {
        return trimmed;
    }

    assertNoDanglingAssignment(trimmed);

    let indentLevel = 0;
    let parenDepth = 0;
    let output = "";
    let stringChar: string | null = null;
    let inLineComment = false;
    let inBlockComment = false;
    let atLineStart = true;
    let pendingSpace = false;

    const indent = () => "  ".repeat(indentLevel);

    const newline = () => {
        output = output.replace(/[ \t]+$/, "");
        output += "\n";
        atLineStart = true;
        pendingSpace = false;
    };

    const emit = (char: string) => {
        if (atLineStart) {
            output += indent();
            atLineStart = false;
        }
        output += char;
    };

    const flushPendingSpace = () => {
        if (pendingSpace) {
            emit(" ");
            pendingSpace = false;
        }
    };

    for (let i = 0; i < trimmed.length; i++) {
        const char = trimmed[i];
        const next = trimmed[i + 1];

        if (inLineComment) {
            if (char === "\n") {
                inLineComment = false;
                newline();
            } else {
                emit(char);
            }
            continue;
        }

        if (inBlockComment) {
            emit(char);
            if (char === "*" && next === "/") {
                emit(next);
                i++;
                inBlockComment = false;
            }
            continue;
        }

        if (stringChar) {
            emit(char);
            if (char === "\\" && next !== undefined) {
                emit(next);
                i++;
                continue;
            }
            if (char === stringChar) {
                stringChar = null;
            }
            continue;
        }

        if (char === '"' || char === "'" || char === "`") {
            flushPendingSpace();
            stringChar = char;
            emit(char);
            continue;
        }

        if (char === "/" && next === "/") {
            flushPendingSpace();
            inLineComment = true;
            emit(char);
            continue;
        }

        // C/C++: a `#include`/`#define` line is kept exactly as written, on its own line.
        if (options.preprocessor && char === "#" && /^[ \t]*$/.test(trimmed.slice(trimmed.lastIndexOf("\n", i - 1) + 1, i))) {
            if (!atLineStart) {
                newline();
            }
            inLineComment = true; // copied through to the end of the line, like a comment
            emit(char);
            continue;
        }

        if (char === "/" && next === "*") {
            flushPendingSpace();
            inBlockComment = true;
            emit(char);
            continue;
        }

        if (char === "(" || char === "[") {
            flushPendingSpace();
            parenDepth++;
            emit(char);
            continue;
        }

        if (char === ")" || char === "]") {
            flushPendingSpace();
            parenDepth = Math.max(0, parenDepth - 1);
            emit(char);
            continue;
        }

        if (char === "{") {
            if (!atLineStart) {
                flushPendingSpace();
                emit(" ");
            }
            emit("{");
            indentLevel++;
            newline();
            continue;
        }

        if (char === "}") {
            pendingSpace = false;
            indentLevel = Math.max(0, indentLevel - 1);
            if (!atLineStart) {
                newline();
            }
            emit("}");
            newline();
            continue;
        }

        if (char === ";" && parenDepth === 0) {
            pendingSpace = false;
            emit(";");
            newline();
            continue;
        }

        if (char === " " || char === "\t" || char === "\n" || char === "\r") {
            if (!atLineStart) {
                pendingSpace = true;
            }
            continue;
        }

        flushPendingSpace();
        emit(char);
    }

    return output.replace(/\s+$/, "") + "\n";
}

function formatJava(code: string): string {
    return formatScriptLike(code);
}

function formatPython(code: string): string {
    const trimmed = code.trim();
    if (trimmed.length === 0) {
        return trimmed;
    }

    assertNoDanglingAssignment(trimmed);

    if (trimmed.includes("def ") && !trimmed.includes(":")) {
        throw new Error("Formatting failed.");
    }

    const output: string[] = [];
    let indentLevel = 0;

    for (const rawLine of trimmed.split("\n")) {
        const line = rawLine.trim();
        if (!line) {
            continue;
        }

        if (line.startsWith("else:") || line.startsWith("elif ") || line.startsWith("except:")) {
            indentLevel = Math.max(0, indentLevel - 1);
            output.push(`${"  ".repeat(indentLevel)}${line}`);
            indentLevel++;
            continue;
        }

        output.push(`${"  ".repeat(indentLevel)}${line}`);

        if (line.endsWith(":")) {
            indentLevel++;
        }
    }

    return `${output.join("\n")}\n`;
}

export function formatCode(code: string, language: SupportedLanguage): string {
    switch (language) {
        case "python":
            return formatPython(code);
        case "java":
            return formatJava(code);
        case "javascript":
        case "typescript":
            return formatScriptLike(code);
        case "cpp":
            return formatScriptLike(code, { preprocessor: true });
        default:
            return code;
    }
}

/** "Jan 5, 2026, 3:04 PM" for a timestamp from the backend; the raw text if it is not a date. */
export function formatTimestamp(iso: string): string {
    // Supabase returns UTC without always saying so; a bare date-time is read as UTC.
    const date = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
    return Number.isNaN(date.getTime())
        ? iso
        : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
