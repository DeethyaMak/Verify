import type { GraphRow } from "@/lib/version-tree";

const LANE_WIDTH = 18;
const ROW_HEIGHT = 56;
const RADIUS = 5;
// Lines run a pixel past their cell at the top and bottom, so rows join up with no hairline gap where a row
// boundary falls on a fractional pixel (browser zoom, display scaling).
const OVERLAP = 1;
// Room around the lines: enough that the ring on the current version clears the border, matching the text's right padding.
const PADDING = 16;
const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#06b6d4", "#8b5cf6"];

const laneX = (lane: number) => PADDING + lane * LANE_WIDTH;
const laneColor = (lane: number) => COLORS[lane % COLORS.length];

/** The lines and dot for one version, drawn in a cell as tall as its row so cells join up. */
function GraphCell({ row, laneCount }: { row: GraphRow; laneCount: number }) {
    const middle = ROW_HEIGHT / 2;
    const width = PADDING * 2 + Math.max(laneCount, 1) * LANE_WIDTH - LANE_WIDTH;
    const x = laneX(row.lane);

    return (
        <svg aria-hidden="true" width={width} height={ROW_HEIGHT} className="shrink-0 overflow-visible">
            {row.before.map((target, lane) => {
                if (target === null) return null;
                const stroke = laneColor(lane);
                if (target !== row.version.id) {
                    // Another branch passing by.
                    return <line key={lane} x1={laneX(lane)} y1={-OVERLAP} x2={laneX(lane)} y2={ROW_HEIGHT + OVERLAP} stroke={stroke} strokeWidth={2} />;
                }
                if (lane === row.lane) {
                    return <line key={lane} x1={x} y1={-OVERLAP} x2={x} y2={middle} stroke={stroke} strokeWidth={2} />;
                }
                // A branch that ends here: curve from its column into this version's.
                const d = `M ${laneX(lane)} ${-OVERLAP} C ${laneX(lane)} ${middle * 0.6}, ${x} ${middle * 0.4}, ${x} ${middle}`;
                return <path key={lane} d={d} fill="none" stroke={stroke} strokeWidth={2} />;
            })}
            {row.after[row.lane] != null && (
                <line x1={x} y1={middle} x2={x} y2={ROW_HEIGHT + OVERLAP} stroke={laneColor(row.lane)} strokeWidth={2} />
            )}
            {row.version.is_head && (
                <circle cx={x} cy={middle} r={RADIUS + 3} fill="none" stroke={laneColor(row.lane)} strokeWidth={2} />
            )}
            <circle cx={x} cy={middle} r={RADIUS} fill={laneColor(row.lane)} />
        </svg>
    );
}

export interface VersionGraphProps {
    rows: GraphRow[];
    laneCount: number;
    selectedId: string | null;
    onSelect: (versionId: string) => void;
    formatTime: (iso: string) => string;
}

const SOURCE_LABELS: Record<string, string> = { upload: "Upload", fix: "Fix", manual: "Edit" };

export function VersionGraph({ rows, laneCount, selectedId, onSelect, formatTime }: VersionGraphProps) {
    return (
        <ol aria-label="Versions, newest first" className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface-raised">
            {rows.map((row) => {
                const { version } = row;
                const selected = version.id === selectedId;
                return (
                    <li key={version.id} data-testid="version-row">
                        <button
                            type="button"
                            aria-current={selected ? "true" : undefined}
                            onClick={() => onSelect(version.id)}
                            className={`flex w-full items-center gap-3 pr-4 text-left hover:bg-surface-strong focus-visible:-outline-offset-2 focus-visible:outline focus-visible:outline-2 ${
                                selected ? "bg-surface-strong" : ""
                            }`}
                            style={{ minHeight: ROW_HEIGHT }}
                        >
                            <GraphCell row={row} laneCount={laneCount} />
                            <span className="flex min-w-0 flex-1 flex-col">
                                <span className="flex items-center gap-2">
                                    <span className="truncate text-sm text-foreground">{version.message}</span>
                                    {version.is_head && (
                                        <span className="shrink-0 rounded border border-line px-1.5 text-xs text-subtle">Current</span>
                                    )}
                                </span>
                                <span className="truncate text-xs text-subtle">
                                    {SOURCE_LABELS[version.source] ?? version.source} · {formatTime(version.created_at)}
                                    {" · "}
                                    <span className="text-success">+{version.added}</span>{" "}
                                    <span className="text-destructive">−{version.removed}</span>
                                    {version.analysis &&
                                        ` · ${version.analysis.total_issues} ${version.analysis.total_issues === 1 ? "issue" : "issues"}`}
                                </span>
                            </span>
                        </button>
                    </li>
                );
            })}
        </ol>
    );
}
