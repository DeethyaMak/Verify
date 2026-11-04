import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { HistoryPage } from "@/components/history/history-page";
import * as api from "@/lib/api";
import { analysis, project } from "@/test/fixtures/saved";

jest.mock("@/lib/api");
const mocked = jest.mocked(api);

function renderPage() {
    return render(
        <MemoryRouter>
            <HistoryPage />
        </MemoryRouter>
    );
}

beforeEach(() => {
    jest.resetAllMocks();
    mocked.listProjects.mockResolvedValue([project()]);
    mocked.listAnalyses.mockResolvedValue({
        items: [
            analysis({ id: "an-2", project_id: "pr-1", project_name: "Auth Service", file_count: 1 }),
            analysis({ id: "an-1" }),
        ],
        total: 2,
    });
});

describe("HistoryPage", () => {
    it("lists saved analyses with project, file count and severity counts, each linking to its result", async () => {
        renderPage();

        const rows = await screen.findAllByTestId("analysis-row");
        expect(rows).toHaveLength(2);
        expect(rows[0]).toHaveTextContent("Auth Service");
        expect(rows[0]).toHaveTextContent("1 file");
        expect(rows[1]).toHaveTextContent("No project");
        expect(rows[1]).toHaveTextContent("1 error");
        expect(rows[1]).toHaveTextContent("2 info");
        expect(within(rows[0]).getByRole("link")).toHaveAttribute("href", "/history/an-2");
    });

    it("shows 'No issues' for a clean analysis", async () => {
        mocked.listAnalyses.mockResolvedValue({ items: [analysis({ total_issues: 0, issues_by_severity: {} })], total: 1 });
        renderPage();

        expect(await screen.findByText("No issues")).toBeInTheDocument();
    });

    it("explains an empty history and offers to start an analysis", async () => {
        mocked.listAnalyses.mockResolvedValue({ items: [], total: 0 });
        renderPage();

        expect(await screen.findByText(/no saved analyses yet/i)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "New analysis" })).toHaveAttribute("href", "/new-analysis");
    });

    it("filters by project and by 'No project'", async () => {
        const user = userEvent.setup();
        renderPage();
        await screen.findAllByTestId("analysis-row");

        await user.selectOptions(screen.getByLabelText("Project"), "Auth Service");
        await waitFor(() => expect(mocked.listAnalyses).toHaveBeenLastCalledWith({ projectId: "pr-1", limit: 20 }, expect.anything()));

        await user.selectOptions(screen.getByLabelText("Project"), "No project");
        await waitFor(() => expect(mocked.listAnalyses).toHaveBeenLastCalledWith({ projectId: "none", limit: 20 }, expect.anything()));
    });

    it("loads the next page when there are more analyses", async () => {
        const user = userEvent.setup();
        mocked.listAnalyses.mockResolvedValueOnce({ items: [analysis({ id: "an-1" })], total: 2 });
        mocked.listAnalyses.mockResolvedValueOnce({ items: [analysis({ id: "an-0" })], total: 2 });
        renderPage();

        await user.click(await screen.findByRole("button", { name: "Load more" }));

        expect(await screen.findAllByTestId("analysis-row")).toHaveLength(2);
        expect(mocked.listAnalyses).toHaveBeenLastCalledWith({ projectId: undefined, limit: 20, offset: 1 });
        expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    });

    it("deletes an analysis only after confirmation, then refreshes the list", async () => {
        const user = userEvent.setup();
        mocked.deleteAnalysis.mockResolvedValue(undefined);
        renderPage();
        const [first] = await screen.findAllByTestId("analysis-row");

        await user.click(within(first).getByRole("button", { name: /^Delete analysis/ }));
        expect(mocked.deleteAnalysis).not.toHaveBeenCalled();
        await user.click(within(first).getByRole("button", { name: "Confirm delete" }));

        expect(mocked.deleteAnalysis).toHaveBeenCalledWith("an-2");
        await waitFor(() => expect(mocked.listAnalyses).toHaveBeenCalledTimes(2));
    });

    it("keeps the row and says why when a delete fails", async () => {
        const user = userEvent.setup();
        mocked.deleteAnalysis.mockRejectedValue(new Error("Analysis not found."));
        renderPage();
        const [first] = await screen.findAllByTestId("analysis-row");

        await user.click(within(first).getByRole("button", { name: /^Delete analysis/ }));
        await user.click(within(first).getByRole("button", { name: "Confirm delete" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("Analysis not found.");
        expect(screen.getAllByTestId("analysis-row")).toHaveLength(2);
    });

    it("shows an error with a way to retry", async () => {
        const user = userEvent.setup();
        mocked.listAnalyses.mockRejectedValueOnce(new Error("Sign in to continue."));
        renderPage();

        expect(await screen.findByRole("alert")).toHaveTextContent("Sign in to continue.");
        await user.click(screen.getByRole("button", { name: "Try again" }));

        expect(await screen.findAllByTestId("analysis-row")).toHaveLength(2);
    });
});
