export interface AnalysisProgressBarProps {
    /** Caller-supplied percentage (0-100), not derived from stage data (FE-05B Clarification 2). */
    progressPercent: number;
}

/**
 * Horizontal, accessible progress bar for the Analysis Stage Progress
 * Experience (FE-05B). `progressPercent` is clamped to [0, 100] so an
 * out-of-range value never overflows or breaks the fill's width.
 */
export function AnalysisProgressBar({ progressPercent }: AnalysisProgressBarProps) {
    const clamped = Math.min(100, Math.max(0, Math.round(progressPercent)));

    return (
        <div
            role="progressbar"
            aria-valuenow={clamped}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Analysis progress"
            className="h-2 w-full overflow-hidden rounded-full bg-line"
        >
            <div
                data-testid="analysis-progress-bar-fill"
                className="h-full rounded-full bg-brand transition-all"
                style={{ width: `${clamped}%` }}
            />
        </div>
    );
}
