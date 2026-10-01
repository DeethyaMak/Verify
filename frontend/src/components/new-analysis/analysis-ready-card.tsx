/**
 * Layout placeholder for the analysis-ready sidebar card (FE-04A,
 * subtask 3). Preserves the approved card footprint (status row, CTA area,
 * privacy-message area) — no real readiness logic, status, or CTA behavior
 * yet (see FE-04A Scope Clarifications).
 */
export function AnalysisReadyCard() {
    return (
        <section
            data-testid="analysis-ready-card"
            className="rounded-2xl border border-line bg-surface-raised p-5"
        >
            <div className="h-12 rounded-lg border border-dashed border-line" />
            <div className="mt-4 h-12 rounded-lg border border-dashed border-line" />
            <div className="mt-3 h-4 w-3/4 rounded border border-dashed border-line" />
        </section>
    );
}
