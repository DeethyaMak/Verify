import { reviewProject, reviewSnippet } from "@/lib/api";
import { setAccessTokenGetter } from "@/lib/auth-token";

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

    it("posts every file as multipart form data to /api/review/project under its relative path", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => ({ files: [] }) });
        const nested = new File(["a = 1"], "a.py");
        Object.defineProperty(nested, "webkitRelativePath", { value: "src/a.py" });
        const flat = new File(["b = 2"], "b.ts");

        await reviewProject([nested, flat]);

        const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe("/api/review/project");
        const sent = (init.body as FormData).getAll("files") as File[];
        expect(sent.map((file) => file.name)).toEqual(["src/a.py", "b.ts"]);
    });

    it("adds the project context to a snippet request, trimmed", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => RESULT });

        await reviewSnippet("x = 1", "python", undefined, {
            projectName: " Auth Service ",
            primaryGoal: "Security",
            framework: "",
        });

        const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(JSON.parse(init.body as string)).toEqual({
            source: "x = 1",
            language: "python",
            context: { projectName: "Auth Service", primaryGoal: "Security", framework: "" },
        });
    });

    it("omits the context from requests when every field is blank", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => RESULT });
        const blank = { projectName: " ", primaryGoal: "", framework: "" };

        await reviewSnippet("x = 1", "python", undefined, blank);
        await reviewProject([new File(["a"], "a.py")], undefined, blank);

        const [[, snippetInit], [, projectInit]] = fetchMock.mock.calls as unknown as [string, RequestInit][];
        expect(JSON.parse(snippetInit.body as string)).toEqual({ source: "x = 1", language: "python" });
        expect((projectInit.body as FormData).has("context")).toBe(false);
    });

    it("sends the project context as a JSON form field with the files", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => ({ files: [] }) });

        await reviewProject([new File(["a"], "a.py")], undefined, {
            projectName: "Auth Service",
            primaryGoal: "Security",
            framework: "FastAPI",
        });

        const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        const raw = (init.body as FormData).get("context");
        expect(JSON.parse(raw as string)).toEqual({
            projectName: "Auth Service",
            primaryGoal: "Security",
            framework: "FastAPI",
        });
    });

    it("sends the signed-in user's token as a bearer header, on JSON and multipart requests alike", async () => {
        setAccessTokenGetter(async () => "token-123");
        try {
            const fetchMock = mockFetch({ ok: true, json: async () => RESULT });

            await reviewSnippet("x = 1", "python");
            await reviewProject([new File(["a"], "a.py")]);

            for (const [, init] of fetchMock.mock.calls as unknown as [string, RequestInit][]) {
                expect(new Headers(init.headers).get("Authorization")).toBe("Bearer token-123");
            }
            const [, json] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
            expect(new Headers(json.headers).get("Content-Type")).toBe("application/json");
        } finally {
            setAccessTokenGetter(null);
        }
    });

    it("sends no Authorization header when nobody is signed in", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => RESULT });

        await reviewSnippet("x = 1", "python");

        const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(new Headers(init.headers).has("Authorization")).toBe(false);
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
