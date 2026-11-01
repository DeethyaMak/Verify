import { useCallback, useEffect, useState } from "react";

export interface LoadState<T> {
    data: T | null;
    error: string | null;
    loading: boolean;
    /** Fetch again (e.g. after a change). */
    reload: () => void;
}

/** Runs `load` when `deps` change, with loading and error state; the request is cancelled when the page leaves. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, deps: unknown[]): LoadState<T> {
    const [data, setData] = useState<T | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [version, setVersion] = useState(0);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const run = useCallback(load, deps);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        run(controller.signal)
            .then((result) => {
                if (!controller.signal.aborted) {
                    setData(result);
                    setLoading(false);
                }
            })
            .catch((caught) => {
                if (controller.signal.aborted) {
                    return;
                }
                setError(caught instanceof Error ? caught.message : "Something went wrong.");
                setLoading(false);
            });
        return () => controller.abort();
    }, [run, version]);

    const reload = useCallback(() => setVersion((current) => current + 1), []);
    return { data, error, loading, reload };
}
