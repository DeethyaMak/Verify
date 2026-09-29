/**
 * Detects the code's indentation width in spaces by finding the smallest
 * non-zero run of leading spaces across its lines. Tab-indented lines are
 * ignored since the status bar only reports space width. Falls back to `2`
 * when the code has no space-indented lines.
 */
export function detectIndentSpaces(code: string, fallback = 2): number {
    const lines = code.split("\n");
    let smallestIndent: number | null = null;

    for (const line of lines) {
        if (line.trim().length === 0) {
            continue;
        }

        const match = line.match(/^( +)/);
        if (!match) {
            continue;
        }

        const indentWidth = match[1].length;
        if (smallestIndent === null || indentWidth < smallestIndent) {
            smallestIndent = indentWidth;
        }
    }

    return smallestIndent ?? fallback;
}
