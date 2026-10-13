import { reviewFile, reviewSnippet } from "@/lib/api";

const RESULT = { issues: [], summary: "ok" };

function mockFetch(response: Partial<Response> | Error) {
    const fetchMock = jest.fn(() =>
        response instanceof Error ? Promise.reject(response) : Promise.resolve(response as Response)
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
}

describe("api client", () => {
    it("posts a snippet as JSON to /api/review", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => RESULT });

        await expect(reviewSnippet("x = 1", "python")).resolves.toEqual(RESULT);

        expect(fetchMock).toHaveBeenCalledWith(
            "/api/review",
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({ source: "x = 1", language: "python" }),
            })
        );
    });

    it("posts a file as multipart form data to /api/review/file without a language", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => RESULT });
        const file = new File(["x = 1"], "a.py");

        await reviewFile(file);

        const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe("/api/review/file");
        const body = init.body as FormData;
        expect(body.get("file")).toBeInstanceOf(File);
        expect(body.get("language")).toBeNull();
    });

    it("surfaces the backend's error detail", async () => {
        mockFetch({
            ok: false,
            status: 400,
            text: async () => JSON.stringify({ detail: "Unsupported language: 'c'." }),
        });

        await expect(reviewSnippet("x", "python")).rejects.toThrow("Unsupported language: 'c'.");
    });

    it("falls back to a generic message when the error body is not JSON", async () => {
        mockFetch({ ok: false, status: 500, text: async () => "Internal Server Error" });

        await expect(reviewSnippet("x", "python")).rejects.toThrow("Analysis failed (HTTP 500).");
    });

    it("treats an empty 5xx response as an unreachable backend", async () => {
        mockFetch({ ok: false, status: 500, text: async () => "" });

        await expect(reviewSnippet("x", "python")).rejects.toThrow("Could not reach the analysis server");
    });

    it("reports an unreachable server", async () => {
        mockFetch(new TypeError("Failed to fetch"));

        await expect(reviewSnippet("x", "python")).rejects.toThrow("Could not reach the analysis server");
    });
});
