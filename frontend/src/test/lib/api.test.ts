import {
    analyzeProject,
    ApiError,
    applyFix,
    checkoutVersion,
    createProject,
    createTextDocument,
    deleteDocument,
    getDocument,
    listDocuments,
    updateDocument,
    uploadDocument,
    deleteAnalysis,
    deleteProjectFile,
    getAnalysis,
    getProjectFile,
    getReviewEstimate,
    getVersion,
    getVersionDiff,
    listAnalyses,
    listVersions,
    previewFix,
    reviewProject,
    reviewSnippet,
    saveProjectFiles,
    suggestAllFixes,
    suggestFix,
    updateProject,
} from "@/lib/api";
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

    it("posts the request shape (no content) to /api/review/estimate and returns the heuristic estimate", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => ({ seconds: 90, label: "1–2 min" }) });

        await expect(
            getReviewEstimate({ fileCount: 2, totalBytes: 512, languages: ["python", "python"], documentIds: ["d1"] })
        ).resolves.toEqual({ seconds: 90, label: "1–2 min" });

        const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe("/api/review/estimate");
        expect(JSON.parse(init.body as string)).toEqual({
            file_count: 2,
            total_bytes: 512,
            languages: ["python", "python"],
            document_ids: ["d1"],
        });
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

    it("sends the browser's device id so anonymous usage can be capped server-side", async () => {
        localStorage.clear();
        const fetchMock = mockFetch({ ok: true, json: async () => RESULT });

        await reviewSnippet("x = 1", "python");

        const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        const deviceId = new Headers(init.headers).get("X-Device-Id");
        expect(deviceId).toMatch(/^[0-9a-f-]{36}$/i);
        expect(localStorage.getItem("verify:device-id")).toBe(deviceId);
    });

    it("surfaces the backend's error detail", async () => {
        mockFetch({
            ok: false,
            status: 400,
            text: async () => JSON.stringify({ detail: "Unsupported language: 'c'." }),
        });

        await expect(reviewSnippet("x", "python")).rejects.toThrow("Unsupported language: 'c'.");
    });

    it("surfaces a 403 (the guest analysis cap) as an ApiError carrying the status code", async () => {
        mockFetch({
            ok: false,
            status: 403,
            text: async () => JSON.stringify({ detail: "Sign in to keep analyzing code." }),
        });

        const failure = reviewSnippet("x", "python");
        await expect(failure).rejects.toThrow("Sign in to keep analyzing code.");
        await expect(failure).rejects.toBeInstanceOf(ApiError);
        await failure.catch((error: ApiError) => expect(error.status).toBe(403));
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

    describe("history and projects", () => {
        function lastCall(fetchMock: jest.Mock) {
            const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as unknown as [string, RequestInit];
            return { url, init };
        }

        it("lists analyses with the filter and page as a query string", async () => {
            const fetchMock = mockFetch({ ok: true, json: async () => ({ items: [], total: 0 }) });

            await listAnalyses({ projectId: "pr-1", limit: 20, offset: 40 });

            const { url, init } = lastCall(fetchMock);
            expect(url).toBe("/api/analyses?project_id=pr-1&limit=20&offset=40");
            expect(init.method).toBe("GET");
        });

        it("asks for no query string when there is nothing to filter", async () => {
            const fetchMock = mockFetch({ ok: true, json: async () => ({ items: [], total: 0 }) });

            await listAnalyses();

            expect(lastCall(fetchMock).url).toBe("/api/analyses");
        });

        it("fetches one analysis by its encoded id", async () => {
            const fetchMock = mockFetch({ ok: true, json: async () => ({}) });

            await getAnalysis("a/b");

            expect(lastCall(fetchMock).url).toBe("/api/analyses/a%2Fb");
        });

        it("treats a 204 response as success with no body", async () => {
            const fetchMock = mockFetch({ ok: true, status: 204, json: async () => Promise.reject(new Error("no body")) });

            await expect(deleteAnalysis("an-1")).resolves.toBeUndefined();

            expect(lastCall(fetchMock).init.method).toBe("DELETE");
        });

        it("creates and updates projects with JSON bodies", async () => {
            const fetchMock = mockFetch({ ok: true, json: async () => ({}) });

            await createProject({ name: "Auth", framework: "React" });
            expect(lastCall(fetchMock).init.method).toBe("POST");
            expect(JSON.parse(lastCall(fetchMock).init.body as string)).toEqual({ name: "Auth", framework: "React" });

            await updateProject("pr-1", { primary_goal: "" });
            expect(lastCall(fetchMock).url).toBe("/api/projects/pr-1");
            expect(lastCall(fetchMock).init.method).toBe("PATCH");
            expect(JSON.parse(lastCall(fetchMock).init.body as string)).toEqual({ primary_goal: "" });
        });

        it("uploads project files as multipart under their paths, leaving the content type to the browser", async () => {
            const fetchMock = mockFetch({ ok: true, json: async () => ({ files: [], rejected: [] }) });
            const nested = new File(["a"], "a.py");
            Object.defineProperty(nested, "webkitRelativePath", { value: "src/a.py" });

            await saveProjectFiles("pr-1", [nested]);

            const { url, init } = lastCall(fetchMock);
            expect(url).toBe("/api/projects/pr-1/files");
            expect(init.method).toBe("PUT");
            expect(((init.body as FormData).getAll("files") as File[]).map((f) => f.name)).toEqual(["src/a.py"]);
            expect(new Headers(init.headers).has("Content-Type")).toBe(false);
        });

        it("reads and removes a project file by a path query, so slashes stay intact", async () => {
            const fetchMock = mockFetch({ ok: true, status: 200, json: async () => ({}) });

            await getProjectFile("pr-1", "src/a.py");
            expect(lastCall(fetchMock).url).toBe("/api/projects/pr-1/file?path=src%2Fa.py");

            await deleteProjectFile("pr-1", "src/a.py");
            expect(lastCall(fetchMock).init.method).toBe("DELETE");
        });

        it("analyzes a saved project with a POST", async () => {
            const fetchMock = mockFetch({ ok: true, json: async () => ({ files: [], analysis_id: "an-9" }) });

            await expect(analyzeProject("pr-1")).resolves.toMatchObject({ analysis_id: "an-9" });

            expect(lastCall(fetchMock).url).toBe("/api/projects/pr-1/analyze");
            expect(lastCall(fetchMock).init.method).toBe("POST");
        });

        it("shows the backend's reason when a project call is refused", async () => {
            mockFetch({ ok: false, status: 409, text: async () => JSON.stringify({ detail: "You already have a project with that name." }) });

            await expect(createProject({ name: "Auth" })).rejects.toThrow("You already have a project with that name.");
        });
    });

    describe("versions", () => {
        const lastCall = (fetchMock: jest.Mock) => {
            const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as unknown as [string, RequestInit];
            return { url, init };
        };

        it("reads the tree and one version", async () => {
            const fetchMock = mockFetch({ ok: true, status: 200, json: async () => ({}) });

            await listVersions("pr-1");
            expect(lastCall(fetchMock)).toMatchObject({ url: "/api/projects/pr-1/versions", init: { method: "GET" } });

            await getVersion("pr-1", "v2");
            expect(lastCall(fetchMock).url).toBe("/api/projects/pr-1/versions/v2");
        });

        it("asks for a diff by a path query, so slashes stay intact", async () => {
            const fetchMock = mockFetch({ ok: true, status: 200, json: async () => ({}) });

            await getVersionDiff("pr-1", "v2", "src/a.py");

            expect(lastCall(fetchMock).url).toBe("/api/projects/pr-1/versions/v2/diff?path=src%2Fa.py");
        });

        it("restores a version with a POST carrying its id", async () => {
            const fetchMock = mockFetch({ ok: true, status: 200, json: async () => ({ id: "pr-1" }) });

            await checkoutVersion("pr-1", "v2");

            const { url, init } = lastCall(fetchMock);
            expect(url).toBe("/api/projects/pr-1/checkout");
            expect(init.method).toBe("POST");
            expect(JSON.parse(init.body as string)).toEqual({ version_id: "v2" });
        });

        it("shows the backend's reason when the project changed under the user", async () => {
            mockFetch({ ok: false, status: 409, text: async () => JSON.stringify({ detail: "The project changed while you were working." }) });

            await expect(checkoutVersion("pr-1", "v2")).rejects.toMatchObject({ status: 409 });
        });
    });

    describe("fixes", () => {
        const EDIT = { path: "src/q.sql", original: "= NULL", replacement: "IS NULL", line: 3 };
        const lastCall = (fetchMock: jest.Mock) => {
            const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as unknown as [string, RequestInit];
            return { url, init, body: JSON.parse(init.body as string) };
        };

        it("asks for a fix by the finding as the analysis reported it", async () => {
            const fetchMock = mockFetch({ ok: true, status: 200, json: async () => ({ available: false }) });
            const target = { analysis_id: "an-1", path: "src/q.sql", line: 3, category: "logic", message: "m" };

            await suggestFix("pr-1", target);

            const { url, init, body } = lastCall(fetchMock);
            expect(url).toBe("/api/projects/pr-1/fixes/suggest");
            expect(init.method).toBe("POST");
            expect(body).toEqual(target);
        });

        it("gathers every automatic fix of an analysis", async () => {
            const fetchMock = mockFetch({ ok: true, status: 200, json: async () => ({ edits: [EDIT] }) });

            await expect(suggestAllFixes("pr-1", { analysis_id: "an-1" })).resolves.toEqual({ edits: [EDIT] });

            const { url, init, body } = lastCall(fetchMock);
            expect(url).toBe("/api/projects/pr-1/fixes/suggest-all");
            expect(init.method).toBe("POST");
            expect(body).toEqual({ analysis_id: "an-1" });
        });

        it("can gather them for findings listed from the page when there is no saved analysis", async () => {
            const fetchMock = mockFetch({ ok: true, status: 200, json: async () => ({ edits: [] }) });
            const issues = [{ path: "q.sql", line: 3, category: "logic", message: "m" }];

            await suggestAllFixes("pr-1", { issues });

            expect(lastCall(fetchMock).body).toEqual({ issues });
        });

        it("asks for a fix with no analysis id when the finding has no saved analysis", async () => {
            const fetchMock = mockFetch({ ok: true, status: 200, json: async () => ({ available: false }) });

            await suggestFix("pr-1", { path: "q.sql", line: 3, category: "logic", message: "m" });

            expect(lastCall(fetchMock).body).toEqual({ path: "q.sql", line: 3, category: "logic", message: "m" });
        });

        it("previews edits without applying them", async () => {
            const fetchMock = mockFetch({ ok: true, status: 200, json: async () => ({}) });

            await previewFix("pr-1", [EDIT]);

            const { url, body } = lastCall(fetchMock);
            expect(url).toBe("/api/projects/pr-1/fixes/preview");
            expect(body).toEqual({ edits: [EDIT] });
        });

        it("applies an edit against the previewed version", async () => {
            const fetchMock = mockFetch({ ok: true, status: 201, json: async () => ({ id: "v2" }) });

            await expect(applyFix("pr-1", { edits: [EDIT], expected_head: "v1", message: "Fix", analysis_id: "an-1" })).resolves.toEqual({ id: "v2" });

            const { url, init, body } = lastCall(fetchMock);
            expect(url).toBe("/api/projects/pr-1/fixes/apply");
            expect(init.method).toBe("POST");
            expect(body).toEqual({ edits: [EDIT], expected_head: "v1", message: "Fix", analysis_id: "an-1" });
        });

        it("shows the backend's reason when a fix cannot be applied", async () => {
            mockFetch({ ok: false, status: 422, text: async () => JSON.stringify({ detail: "This change would leave the file with a syntax error, so it was not applied." }) });

            await expect(applyFix("pr-1", { edits: [EDIT], expected_head: "v1" })).rejects.toMatchObject({
                status: 422,
                message: expect.stringContaining("syntax error"),
            });
        });
    });
});

describe("api client: documents and judged analyses", () => {
    it("sends the chosen document ids with a snippet, and nothing when none are chosen", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => RESULT });

        await reviewSnippet("x = 1", "python", undefined, undefined, ["d1", "d2"]);
        await reviewSnippet("x = 1", "python", undefined, undefined, []);

        const bodies = fetchMock.mock.calls.map((call) => JSON.parse((call as unknown as [string, RequestInit])[1].body as string));
        expect(bodies[0]).toEqual({ source: "x = 1", language: "python", document_ids: ["d1", "d2"] });
        expect(bodies[1]).toEqual({ source: "x = 1", language: "python" });
    });

    it("sends each document id as its own form field with a project upload", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => ({ files: [] }) });

        await reviewProject([new File(["a"], "a.py")], undefined, undefined, ["d1", "d2"]);

        const form = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData;
        expect(form.getAll("document_ids")).toEqual(["d1", "d2"]);
    });

    it("analyzes a saved project with no body unless documents are chosen", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => ({ files: [] }) });

        await analyzeProject("p1");
        await analyzeProject("p1", undefined, ["d1"]);

        const [plain, judged] = fetchMock.mock.calls as unknown as [string, RequestInit][];
        expect(plain[1].body).toBeUndefined();
        expect(JSON.parse(judged[1].body as string)).toEqual({ document_ids: ["d1"] });
    });

    it("lists, reads, renames and deletes documents", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => [] });

        await listDocuments();
        await getDocument("a b");
        await updateDocument("d1", { name: "New" });
        const deleting = mockFetch({ ok: true, status: 204 });
        await deleteDocument("d1");

        const urls = fetchMock.mock.calls.map((call) => [(call as unknown as [string, RequestInit])[0], (call as unknown as [string, RequestInit])[1].method]);
        expect(urls).toEqual([
            ["/api/documents", "GET"],
            ["/api/documents/a%20b", "GET"],
            ["/api/documents/d1", "PATCH"],
        ]);
        expect(deleting).toHaveBeenCalledWith("/api/documents/d1", expect.objectContaining({ method: "DELETE" }));
    });

    it("uploads a file as multipart with its kind, and a name only when one was typed", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => ({}) });
        const file = new File(["rules"], "rules.md");

        await uploadDocument(file, { kind: "rubric", name: "  " });
        await uploadDocument(file, { kind: "standards", name: " Team " });

        const [first, second] = fetchMock.mock.calls.map((call) => (call as unknown as [string, RequestInit])[1].body as FormData);
        expect([first.get("kind"), first.has("name")]).toEqual(["rubric", false]);
        expect([second.get("kind"), second.get("name")]).toEqual(["standards", "Team"]);
        expect((first.get("file") as File).name).toBe("rules.md");
    });

    it("posts pasted text as JSON", async () => {
        const fetchMock = mockFetch({ ok: true, json: async () => ({}) });

        await createTextDocument({ name: "Rules", kind: "standards", text: "Be kind." });

        expect(fetchMock).toHaveBeenCalledWith(
            "/api/documents/text",
            expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Rules", kind: "standards", text: "Be kind." }) })
        );
    });
});

