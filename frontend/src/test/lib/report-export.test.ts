import { ApiError, fetchAnalysisReport } from "@/lib/api";
import { setAccessTokenGetter } from "@/lib/auth-token";
import { saveFile } from "@/lib/download";

const ID = "aaaaaaaa-0000-0000-0000-000000000001";
const BLOB = new Blob(["# Verify report"]);

function respond(response: { ok?: boolean; status?: number; headers?: Record<string, string>; body?: string; blob?: () => Promise<Blob> }) {
    const headers = response.headers ?? {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="verify-report-${ID}.md"`,
    };
    const fetchMock = jest.fn(() =>
        Promise.resolve({
            ok: response.ok ?? true,
            status: response.status ?? 200,
            headers: { get: (name: string) => headers[name] ?? null },
            text: async () => response.body ?? "",
            blob: response.blob ?? (async () => BLOB),
        } as unknown as Response)
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
}

afterEach(() => setAccessTokenGetter(async () => null));

describe("fetchAnalysisReport", () => {
    it("asks for the Markdown report of that analysis, with the sign-in token", async () => {
        setAccessTokenGetter(async () => "token-1");
        const fetchMock = respond({});

        await expect(fetchAnalysisReport(ID)).resolves.toEqual({ blob: BLOB, filename: `verify-report-${ID}.md` });

        const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe(`/api/analyses/${ID}/export?format=md`);
        expect((init.headers as Headers).get("Authorization")).toBe("Bearer token-1");
    });

    it.each([
        [401, '{"detail":"Sign in to continue."}', "Sign in to continue."],
        [404, '{"detail":"Analysis not found."}', "Analysis not found."],
        [409, '{"detail":"This analysis is not fully saved yet.","code":"analysis_not_ready"}', "This analysis is not fully saved yet."],
        [500, "<html>oops</html>", "The export failed (HTTP 500)."],
        [502, "", "Could not reach the analysis server. Is the backend running?"],
    ])("rejects a %i response instead of returning it as a file", async (status, body, message) => {
        respond({ ok: false, status, body });

        const failure = await fetchAnalysisReport(ID).catch((caught) => caught);

        expect(failure).toBeInstanceOf(ApiError);
        expect(failure).toMatchObject({ status, message });
    });

    it("rejects a success that is not a report, such as a web page", async () => {
        respond({ headers: { "Content-Type": "text/html" } });

        await expect(fetchAnalysisReport(ID)).rejects.toThrow("didn't return a report");
    });

    it("reports a download cut off part way", async () => {
        respond({ blob: () => Promise.reject(new TypeError("network")) });

        await expect(fetchAnalysisReport(ID)).rejects.toThrow("The download was interrupted");
    });

    it.each([undefined, 'attachment; filename="../../evil.sh"', 'attachment; filename="report.exe"'])(
        "builds its own name when the header gives none it trusts (%s)",
        async (disposition) => {
            respond({
                headers: { "Content-Type": "text/markdown", ...(disposition ? { "Content-Disposition": disposition } : {}) },
            });

            await expect(fetchAnalysisReport(ID)).resolves.toMatchObject({ filename: `verify-report-${ID}.md` });
        }
    );
});

describe("saveFile", () => {
    it("downloads the blob under the name, then releases it", () => {
        jest.useFakeTimers();
        const createObjectURL = jest.fn(() => "blob:report");
        const revokeObjectURL = jest.fn();
        Object.assign(URL, { createObjectURL, revokeObjectURL });
        const clicked: { href: string; download: string; attached: boolean }[] = [];
        const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
            clicked.push({ href: this.href, download: this.download, attached: this.isConnected });
        });

        saveFile(BLOB, "verify-report-1.md");

        expect(createObjectURL).toHaveBeenCalledWith(BLOB);
        expect(clicked).toEqual([{ href: "blob:report", download: "verify-report-1.md", attached: true }]);
        expect(document.querySelector("a")).toBeNull();
        jest.runAllTimers();
        expect(revokeObjectURL).toHaveBeenCalledWith("blob:report");
        click.mockRestore();
        jest.useRealTimers();
    });
});
