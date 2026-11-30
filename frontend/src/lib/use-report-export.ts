import { useCallback, useEffect, useRef, useState } from "react";

import { fetchAnalysisReport } from "@/lib/api";
import { saveFile } from "@/lib/download";

export type ReportExportState =
    | { status: "idle" }
    | { status: "exporting" }
    /** The browser has the file; whether it reached disk is not something a page can know. */
    | { status: "started"; filename: string }
    | { status: "failed"; message: string };

const IDLE: ReportExportState = { status: "idle" };

/** Exports one analysis at a time. Leaving the page, or moving to another analysis, cancels the export. */
export function useReportExport(analysisId: string | null | undefined) {
    // Tagged with its analysis, so one analysis never shows another's outcome.
    const [current, setCurrent] = useState<{ id: string; state: ReportExportState } | null>(null);
    const controllerRef = useRef<AbortController | null>(null);

    useEffect(
        () => () => {
            controllerRef.current?.abort();
            controllerRef.current = null;
        },
        [analysisId]
    );

    const run = useCallback(async () => {
        if (!analysisId || controllerRef.current) {
            return;
        }
        const controller = new AbortController();
        controllerRef.current = controller;
        const show = (state: ReportExportState) => setCurrent({ id: analysisId, state });

        show({ status: "exporting" });
        try {
            const { blob, filename } = await fetchAnalysisReport(analysisId, controller.signal);
            if (controller.signal.aborted) {
                return;
            }
            saveFile(blob, filename);
            show({ status: "started", filename });
        } catch (caught) {
            if (!controller.signal.aborted) {
                show({ status: "failed", message: caught instanceof Error ? caught.message : "The export failed." });
            }
        } finally {
            if (controllerRef.current === controller) {
                controllerRef.current = null;
            }
        }
    }, [analysisId]);

    const state = current && current.id === analysisId ? current.state : IDLE;
    return { state, run };
}
