import type { SupportedLanguage } from "@/lib/languages";

function assertNoInvalidScriptSyntax(code: string) {
    if (/=\s*;/.test(code)) {
        throw new Error("Formatting failed.");
    }
}

function formatScriptLike(code: string) {
    const trimmed = code.trim();
    if (trimmed.length === 0) {
        return trimmed;
    }

    assertNoInvalidScriptSyntax(trimmed);

    const withLineBreaks = trimmed
        .replace(/;\s*/g, ";\n")
        .replace(/\s*\{\s*/g, " {\n")
        .replace(/\s*\}\s*/g, "\n}\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

    const lines = withLineBreaks
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
            if (line.startsWith("return ") && !line.endsWith(";")) {
                return `${line};`;
            }

            if (/^(const|let|var)\s/.test(line) && !line.endsWith(";")) {
                return `${line};`;
            }

            return line;
        });

    const output: string[] = [];
    let indentLevel = 0;

    for (const line of lines) {
        if (line === "}") {
            indentLevel = Math.max(0, indentLevel - 1);
        }

        output.push(`${"  ".repeat(indentLevel)}${line}`);

        if (line.includes("{")) {
            indentLevel += 1;
        }
    }

    const formatted = output.join("\n");
    return `${formatted}\n`;
}

function formatJava(code: string) {
    const trimmed = code.trim();
    if (trimmed.length === 0) {
        return trimmed;
    }

    if (/\b\w+\s*=\s*;/.test(trimmed)) {
        throw new Error("Formatting failed.");
    }

    return formatScriptLike(trimmed);
}

function formatPython(code: string) {
    const trimmed = code.trim();
    if (trimmed.length === 0) {
        return trimmed;
    }

    if (trimmed.includes("def ") && !trimmed.includes(":")) {
        throw new Error("Formatting failed.");
    }

    const lines = trimmed.split("\n");
    const output: string[] = [];
    let indentLevel = 0;

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
            continue;
        }

        if (line.startsWith("return ") && !line.endsWith(":")) {
            output.push(`${"  ".repeat(indentLevel)}${line}`);
            continue;
        }

        if (line.endsWith(":")) {
            output.push(`${"  ".repeat(indentLevel)}${line}`);
            indentLevel += 1;
            continue;
        }

        if (line === "") {
            continue;
        }

        if (line.startsWith("else:") || line.startsWith("elif ") || line.startsWith("except:")) {
            indentLevel = Math.max(0, indentLevel - 1);
            output.push(`${"  ".repeat(indentLevel)}${line}`);
            indentLevel += 1;
            continue;
        }

        if (line === "pass") {
            output.push(`${"  ".repeat(indentLevel)}pass`);
            continue;
        }

        if (line.startsWith("print(")) {
            output.push(`${"  ".repeat(indentLevel)}${line}`);
            continue;
        }

        output.push(`${"  ".repeat(indentLevel)}${line}`);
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
        default:
            return code;
    }
}
