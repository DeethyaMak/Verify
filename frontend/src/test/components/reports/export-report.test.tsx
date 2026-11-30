import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import type { AuthValue } from "@/components/auth/auth-context";
import { SavedAnalysisPage } from "@/components/history/saved-analysis-page";
import { ResultsPage } from "@/components/new-analysis/results-page";
import type { AnalysisDraft } from "@/lib/analysis";
import * as api from "@/lib/api";
import * as download from "@/lib/download";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { fileReview } from "@/test/fixtures/graph";
import { analysis } from "@/test/fixtures/saved";
import { signedIn, signedOut, WithAuth } from "@/test/helpers/auth";

jest.mock("@/lib/api");
jest.mock("@/lib/download");
jest.mock("@/components/new-analysis/save-to-project", () => ({ SaveToProject: () => null }));
jest.mock("@/components/history/result-sections", () => ({ ResultSections: () => null }));
const mocked = jest.mocked(api);
const saveFile = jest.mocked(download.saveFile);

const REPORT = { blob: new Blob(["# report"]), filename: "verify-report-an-1.md" };
const DRAFT: AnalysisDraft = { source: "files", files: [new File(["x"], "a.py")], context: EMPTY_PROJECT_CONTEXT };
const noop = () => undefined;

function results(analysisId: string | null, auth: AuthValue = signedIn()) {
    return (
        <MemoryRouter>
            <WithAuth value={auth}>
                <ResultsPage
                    draft={DRAFT}
                    result={{ files: [fileReview("a.py")], analysis_id: analysisId }}
                    onEditInput={noop}
                    onNewAnalysis={noop}
                />
            </WithAuth>
        </MemoryRouter>
    );
}

const exportButton = () => screen.getByRole("button", { name: "Export report" });

/** A request that stays unanswered until the test answers it. */
function pendingReport() {
    let resolve!: (report: typeof REPORT) => void;
    let signal: AbortSignal | undefined;
    mocked.fetchAnalysisReport.mockImplementation((_id, given) => {
        signal = given;
        return new Promise((done) => (resolve = done));
    });
    return { answer: () => act(async () => resolve(REPORT)), signal: () => signal };
}

beforeEach(() => {
    jest.resetAllMocks();
    mocked.fetchAnalysisReport.mockResolvedValue(REPORT);
});

describe("Export report on the Results page", () => {
    it("exports the analysis the results came from and says the download started", async () => {
        const user = userEvent.setup();
        render(results("an-1"));

        await user.click(exportButton());

        expect(mocked.fetchAnalysisReport).toHaveBeenCalledWith("an-1", expect.anything());
        expect(saveFile).toHaveBeenCalledWith(REPORT.blob, REPORT.filename);
        expect(screen.getByText("Download started: verify-report-an-1.md")).toBeInTheDocument();
    });

    it("downloads nothing when the export fails, says why, and can retry", async () => {
        const user = userEvent.setup();
        mocked.fetchAnalysisReport.mockRejectedValueOnce(new Error("This analysis isn't fully saved yet."));
        render(results("an-1"));

        await user.click(exportButton());

        expect(await screen.findByRole("alert")).toHaveTextContent("isn't fully saved yet");
        expect(saveFile).not.toHaveBeenCalled();
        expect(screen.queryByText(/Download started/)).not.toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Try again" }));

        expect(saveFile).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("reports a failure to hand the file to the browser", async () => {
        const user = userEvent.setup();
        saveFile.mockImplementation(() => {
            throw new Error("Downloads are blocked.");
        });
        render(results("an-1"));

        await user.click(exportButton());

        expect(await screen.findByRole("alert")).toHaveTextContent("Downloads are blocked.");
    });

    it("cannot be started twice while it is running", async () => {
        const user = userEvent.setup();
        const report = pendingReport();
        render(results("an-1"));

        await user.click(exportButton());
        expect(screen.getByRole("button", { name: "Exporting…" })).toBeDisabled();
        await user.click(screen.getByRole("button", { name: "Exporting…" }));
        await report.answer();

        expect(mocked.fetchAnalysisReport).toHaveBeenCalledTimes(1);
        expect(saveFile).toHaveBeenCalledTimes(1);
    });

    it("downloads nothing once the page has been left", async () => {
        const user = userEvent.setup();
        const report = pendingReport();
        const view = render(results("an-1"));

        await user.click(exportButton());
        view.unmount();
        await report.answer();

        expect(report.signal()?.aborted).toBe(true);
        expect(saveFile).not.toHaveBeenCalled();
    });

    it("forgets the outcome, and cancels a running export, when the results change", async () => {
        const user = userEvent.setup();
        const view = render(results("an-1"));
        await user.click(exportButton());
        expect(screen.getByText(/Download started/)).toBeInTheDocument();

        view.rerender(results("an-2"));
        expect(screen.queryByText(/Download started/)).not.toBeInTheDocument();

        const report = pendingReport();
        await user.click(exportButton());
        view.rerender(results("an-3"));
        await report.answer();

        expect(saveFile).toHaveBeenCalledTimes(1);
        expect(exportButton()).toBeEnabled();
    });

    it.each([
        ["a guest", signedOut(), "To export a report, sign in before you run an analysis."],
        ["a review that was not saved", signedIn(), "This analysis wasn't saved to your history, so it can't be exported."],
    ])("is disabled with the reason for %s", (_who, auth, reason) => {
        render(results(null, auth));

        expect(exportButton()).toBeDisabled();
        expect(exportButton()).toHaveAccessibleDescription(reason);
    });
});

describe("Export report on a saved analysis", () => {
    function renderSaved() {
        mocked.getAnalysis.mockResolvedValue({ ...analysis({ id: "an-1" }), result: { files: [] } });
        render(
            <MemoryRouter initialEntries={["/history/an-1"]}>
                <Routes>
                    <Route path="/history/:analysisId" element={<SavedAnalysisPage />} />
                </Routes>
            </MemoryRouter>
        );
    }

    it("exports that analysis", async () => {
        const user = userEvent.setup();
        renderSaved();

        await user.click(await screen.findByRole("button", { name: "Export report" }));

        expect(mocked.fetchAnalysisReport).toHaveBeenCalledWith("an-1", expect.anything());
        expect(saveFile).toHaveBeenCalledWith(REPORT.blob, REPORT.filename);
    });

    it("shows a failed export without losing the page", async () => {
        const user = userEvent.setup();
        mocked.fetchAnalysisReport.mockRejectedValue(new Error("Sign in to continue."));
        renderSaved();

        await user.click(await screen.findByRole("button", { name: "Export report" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("Sign in to continue.");
        expect(saveFile).not.toHaveBeenCalled();
        expect(exportButton()).toBeEnabled();
    });
});
