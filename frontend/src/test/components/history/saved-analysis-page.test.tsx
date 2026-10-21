import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { SavedAnalysisPage } from "@/components/history/saved-analysis-page";
import * as api from "@/lib/api";
import { analysis } from "@/test/fixtures/saved";

jest.mock("@/lib/api");
jest.mock("@/components/history/result-sections", () => ({
    ResultSections: ({ result }: { result: { files: unknown[] } }) => (
        <div data-testid="result-sections">{result.files.length} files reviewed</div>
    ),
}));
const mocked = jest.mocked(api);

function renderPage() {
    return render(
        <MemoryRouter initialEntries={["/history/an-1"]}>
            <Routes>
                <Route path="/history/:analysisId" element={<SavedAnalysisPage />} />
                <Route path="/history" element={<div data-testid="history-list" />} />
            </Routes>
        </MemoryRouter>
    );
}

beforeEach(() => {
    jest.resetAllMocks();
    mocked.getAnalysis.mockResolvedValue({
        ...analysis({ project_name: "Auth Service", framework: "Python / FastAPI" }),
        result: { files: [{ path: "a.py", status: "ok", issues: [] }] as never },
    });
});

describe("SavedAnalysisPage", () => {
    it("loads the analysis by the id in the URL and shows its results", async () => {
        renderPage();

        expect(await screen.findByTestId("result-sections")).toHaveTextContent("1 files reviewed");
        expect(mocked.getAnalysis).toHaveBeenCalledWith("an-1", expect.anything());
        expect(screen.getByText(/Auth Service · Python \/ FastAPI/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Back to history" })).toHaveAttribute("href", "/history");
    });

    it("says why it could not load, with a retry", async () => {
        mocked.getAnalysis.mockRejectedValueOnce(new Error("Analysis not found."));
        renderPage();

        expect(await screen.findByRole("alert")).toHaveTextContent("Analysis not found.");
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByTestId("result-sections")).toBeInTheDocument();
    });

    it("deletes after confirmation and returns to the list", async () => {
        const user = userEvent.setup();
        mocked.deleteAnalysis.mockResolvedValue(undefined);
        renderPage();
        await screen.findByTestId("result-sections");

        await user.click(screen.getByRole("button", { name: "Delete" }));
        expect(mocked.deleteAnalysis).not.toHaveBeenCalled();
        await user.click(screen.getByRole("button", { name: "Confirm delete" }));

        await waitFor(() => expect(screen.getByTestId("history-list")).toBeInTheDocument());
        expect(mocked.deleteAnalysis).toHaveBeenCalledWith("an-1");
    });

    it("stays on the page and explains when the delete fails", async () => {
        const user = userEvent.setup();
        mocked.deleteAnalysis.mockRejectedValue(new Error("Could not reach the analysis server."));
        renderPage();
        await screen.findByTestId("result-sections");

        await user.click(screen.getByRole("button", { name: "Delete" }));
        await user.click(screen.getByRole("button", { name: "Confirm delete" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach");
        expect(screen.getByTestId("result-sections")).toBeInTheDocument();
    });
});
