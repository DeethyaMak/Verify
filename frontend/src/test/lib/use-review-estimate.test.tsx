import { act, render, screen, waitFor } from "@testing-library/react";
import * as api from "@/lib/api";
import type { ReviewEstimate } from "@/lib/api";
import { useReviewEstimate } from "@/lib/use-review-estimate";

jest.mock("@/lib/api");
const mocked = jest.mocked(api);

function Harness({ enabled, fileCount = 1 }: { enabled: boolean; fileCount?: number }) {
    const { label, loading } = useReviewEstimate(
        { fileCount, totalBytes: 100, languages: ["python"], documentIds: [] },
        enabled
    );
    return <div data-testid="result">{loading ? "loading" : (label ?? "none")}</div>;
}

beforeEach(() => {
    jest.useFakeTimers();
    mocked.getReviewEstimate.mockReset();
});

afterEach(() => {
    jest.useRealTimers();
});

describe("useReviewEstimate", () => {
    it("skips the request entirely while disabled", () => {
        render(<Harness enabled={false} />);
        act(() => jest.advanceTimersByTime(1000));

        expect(mocked.getReviewEstimate).not.toHaveBeenCalled();
        expect(screen.getByTestId("result")).toHaveTextContent("none");
    });

    it("debounces rapid input changes into a single request for the latest input", async () => {
        mocked.getReviewEstimate.mockResolvedValue({ seconds: 90, label: "1–2 min" });
        const { rerender } = render(<Harness enabled fileCount={1} />);
        rerender(<Harness enabled fileCount={2} />);
        rerender(<Harness enabled fileCount={3} />);

        await act(async () => jest.advanceTimersByTime(300));

        expect(mocked.getReviewEstimate).toHaveBeenCalledTimes(1);
        expect(mocked.getReviewEstimate).toHaveBeenCalledWith(
            expect.objectContaining({ fileCount: 3 }),
            expect.any(AbortSignal)
        );
    });

    it("shows the resolved label once the debounced request settles", async () => {
        mocked.getReviewEstimate.mockResolvedValue({ seconds: 30, label: "under 1 min" });
        render(<Harness enabled />);

        await act(async () => jest.advanceTimersByTime(300));
        await waitFor(() => expect(screen.getByTestId("result")).toHaveTextContent("under 1 min"));
    });

    it("ignores a stale response that resolves after a newer request has started", async () => {
        let resolveFirst!: (value: ReviewEstimate) => void;
        let resolveSecond!: (value: ReviewEstimate) => void;
        mocked.getReviewEstimate
            .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
            .mockImplementationOnce(() => new Promise((resolve) => (resolveSecond = resolve)));

        const { rerender } = render(<Harness enabled fileCount={1} />);
        act(() => jest.advanceTimersByTime(300));

        rerender(<Harness enabled fileCount={2} />);
        act(() => jest.advanceTimersByTime(300));

        await act(async () => resolveSecond({ seconds: 60, label: "SECOND" }));
        expect(screen.getByTestId("result")).toHaveTextContent("SECOND");

        await act(async () => resolveFirst({ seconds: 30, label: "STALE" }));
        expect(screen.getByTestId("result")).toHaveTextContent("SECOND");
    });

    it("omits the estimate on failure rather than showing a fallback", async () => {
        mocked.getReviewEstimate.mockRejectedValue(new Error("network down"));
        render(<Harness enabled />);

        await act(async () => jest.advanceTimersByTime(300));
        await waitFor(() => expect(screen.getByTestId("result")).toHaveTextContent("none"));
    });
});
