function diffLineClass(line: string): string {
    if (line.startsWith("+++") || line.startsWith("---")) return "text-subtle";
    if (line.startsWith("@@")) return "text-brand";
    if (line.startsWith("+")) return "bg-success/10 text-success";
    if (line.startsWith("-")) return "bg-destructive/10 text-destructive";
    return "text-foreground";
}

export interface DiffViewProps {
    /** A unified diff. */
    diff: string;
    label: string;
    "data-testid"?: string;
}

/** A unified diff with added and removed lines colored, scrollable when long. */
export function DiffView({ diff, label, "data-testid": testId = "diff-view" }: DiffViewProps) {
    return (
        <pre
            data-testid={testId}
            tabIndex={0}
            aria-label={label}
            className="max-h-96 overflow-auto rounded-md border border-line bg-surface p-2 font-mono text-xs leading-5"
        >
            {diff.split("\n").map((line, index) => (
                <span key={index} className={`block whitespace-pre ${diffLineClass(line)}`}>
                    {line || " "}
                </span>
            ))}
        </pre>
    );
}
