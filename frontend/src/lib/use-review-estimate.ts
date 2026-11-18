import { useEffect, useRef, useState } from "react";
import { getReviewEstimate, type ReviewEstimateInput } from "@/lib/api";

/** Long enough to skip the request entirely while the user is still typing/picking files. */
const DEBOUNCE_MS = 300;

export interface UseReviewEstimateResult {
    /** The backend's duration label (e.g. "under 1 min"); null while loading, unavailable, or disabled. */
    label: string | null;
    loading: boolean;
}

/**
 * Debounced, stale-response-safe fetch of the backend's heuristic audit-duration estimate
 * (FE-04F "Revisit"). Disabled skips the request outright rather than showing a stale estimate
 * for no input; failures are swallowed and simply leave `label` null so the caller omits the
 * estimate segment instead of falling back to a made-up number.
 */
export function useReviewEstimate(input: ReviewEstimateInput, enabled: boolean): UseReviewEstimateResult {
    const [label, setLabel] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const requestIdRef = useRef(0);

    const { fileCount, totalBytes } = input;
    const languagesKey = input.languages.join(",");
    const documentIdsKey = (input.documentIds ?? []).join(",");

    useEffect(() => {
        // Invalidate any in-flight request from a previous render so its response is ignored.
        const requestId = ++requestIdRef.current;

        if (!enabled) {
            setLabel(null);
            setLoading(false);
            return;
        }

        setLoading(true);
        const controller = new AbortController();
        const timer = setTimeout(() => {
            getReviewEstimate(
                {
                    fileCount,
                    totalBytes,
                    languages: languagesKey ? languagesKey.split(",") : [],
                    documentIds: documentIdsKey ? documentIdsKey.split(",") : [],
                },
                controller.signal
            )
                .then((result) => {
                    if (requestIdRef.current === requestId) {
                        setLabel(result?.label ?? null);
                        setLoading(false);
                    }
                })
                .catch(() => {
                    if (requestIdRef.current === requestId) {
                        setLabel(null);
                        setLoading(false);
                    }
                });
        }, DEBOUNCE_MS);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [enabled, fileCount, totalBytes, languagesKey, documentIdsKey]);

    return { label, loading };
}
