import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { FixAll } from "@/components/fixes/fix-all";
import * as api from "@/lib/api";

jest.mock("@/lib/api");
const mocked = jest.mocked(api);

const EDITS: api.FixEdit[] = [
    { path: "a.sql", original: "= NULL", replacement: "IS NULL", line: 3 },
    { path: "a.sql", original: "<> NULL", replacement: "IS NOT NULL", line: 4 },
    { path: "b.sql", original: "= NULL", replacement: "IS NULL", line: 1 },
];
const PREVIEW: api.FixPreview = {
    files: [
        { path: "a.sql", diff: "--- a/a.sql\n+++ b/a.sql\n-x = NULL\n+x IS NULL", added: 2, removed: 2 },
        { path: "b.sql", diff: "--- a/b.sql\n+++ b/b.sql\n-y = NULL\n+y IS NULL", added: 1, removed: 1 },
    ],
    added: 3,
    removed: 3,
    head_id: "v1",
};

function renderIt() {
    return render(
        <MemoryRouter>
            <FixAll context={{ projectId: "pr-1", analysisId: "an-1" }} />
        </MemoryRouter>
    );
}

beforeEach(() => {
    jest.resetAllMocks();
    mocked.suggestAllFixes.mockResolvedValue({ edits: EDITS });
    mocked.previewFix.mockResolvedValue(PREVIEW);
    mocked.applyFix.mockResolvedValue({} as api.VersionNode);
});

const start = async (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: "Apply all automatic fixes" }));

describe("FixAll", () => {
    it("does nothing until asked", () => {
        renderIt();

        expect(mocked.suggestAllFixes).not.toHaveBeenCalled();
        expect(screen.getByRole("heading", { name: "Automatic fixes" })).toBeInTheDocument();
    });

    it("gathers the fixes and shows every change, file by file, before applying any", async () => {
        const user = userEvent.setup();
        renderIt();

        await start(user);

        const preview = await screen.findByTestId("fix-all-preview");
        expect(mocked.suggestAllFixes).toHaveBeenCalledWith("pr-1", { analysis_id: "an-1" });
        expect(mocked.previewFix).toHaveBeenCalledWith("pr-1", EDITS);
        expect(preview).toHaveTextContent("3 fixes in 2 files:");
        expect(screen.getAllByTestId("diff-view")).toHaveLength(2);
        expect(screen.getByText("a.sql")).toBeInTheDocument();
        expect(mocked.applyFix).not.toHaveBeenCalled();
    });

    it("applies all of them together against the previewed version and links to the result", async () => {
        const user = userEvent.setup();
        renderIt();
        await start(user);

        await user.click(await screen.findByRole("button", { name: "Apply 3 fixes" }));

        await waitFor(() => expect(mocked.applyFix).toHaveBeenCalledTimes(1));
        expect(mocked.applyFix).toHaveBeenCalledWith("pr-1", {
            edits: EDITS,
            expected_head: "v1",
            message: "Applied 3 fixes",
            analysis_id: "an-1",
        });
        expect(await screen.findByRole("status")).toHaveTextContent("Applied 3 fixes as one new version.");
        expect(screen.getByRole("link", { name: "View versions" })).toHaveAttribute("href", "/projects/pr-1");
    });

    it("sends the page's own findings when there is no saved analysis to take them from", async () => {
        const user = userEvent.setup();
        const issues = [{ path: "snippet.sql", line: 3, category: "logic", message: "m" }];
        render(
            <MemoryRouter>
                <FixAll context={{ projectId: "pr-1" }} issues={issues} />
            </MemoryRouter>
        );

        await start(user);
        await screen.findByTestId("fix-all-preview");
        await user.click(screen.getByRole("button", { name: "Apply 3 fixes" }));

        expect(mocked.suggestAllFixes).toHaveBeenCalledWith("pr-1", { issues });
        await waitFor(() => expect(mocked.applyFix).toHaveBeenCalledTimes(1));
        expect(mocked.applyFix.mock.calls[0][1]).not.toHaveProperty("analysis_id", expect.anything());
    });

    it("says 'fix' for one and points to the per-issue button when there are none", async () => {
        const user = userEvent.setup();
        mocked.suggestAllFixes.mockResolvedValueOnce({ edits: [EDITS[0]] });
        mocked.previewFix.mockResolvedValueOnce({ ...PREVIEW, files: [PREVIEW.files[0]] });
        renderIt();
        await start(user);
        expect(await screen.findByRole("button", { name: "Apply 1 fix" })).toBeInTheDocument();
        expect(screen.getByTestId("fix-all-preview")).toHaveTextContent("1 fix in 1 file:");
        await user.click(screen.getByRole("button", { name: "Cancel" }));

        mocked.suggestAllFixes.mockResolvedValueOnce({ edits: [] });
        await start(user);

        expect(await screen.findByRole("status")).toHaveTextContent(/None of this analysis.s findings has an automatic fix/);
        expect(mocked.previewFix).toHaveBeenCalledTimes(1); // nothing to preview the second time
    });

    it("can be cancelled without applying anything", async () => {
        const user = userEvent.setup();
        renderIt();
        await start(user);

        await user.click(await screen.findByRole("button", { name: "Cancel" }));

        expect(screen.getByRole("button", { name: "Apply all automatic fixes" })).toBeInTheDocument();
        expect(mocked.applyFix).not.toHaveBeenCalled();
    });

    it("blocks a second click while applying", async () => {
        const user = userEvent.setup();
        let finish: () => void = () => {};
        mocked.applyFix.mockReturnValue(new Promise((resolve) => (finish = () => resolve({} as api.VersionNode))));
        renderIt();
        await start(user);

        await user.click(await screen.findByRole("button", { name: "Apply 3 fixes" }));

        expect(screen.getByRole("button", { name: "Applying…" })).toBeDisabled();
        finish();
        expect(await screen.findByText(/as one new version/)).toBeInTheDocument();
        expect(mocked.applyFix).toHaveBeenCalledTimes(1);
    });

    it("shows why it failed, claims no success, and lets the user start over", async () => {
        const user = userEvent.setup();
        mocked.applyFix.mockRejectedValue(new Error("Fix 2 of 3 (a.sql): The code to change was not found in the file."));
        renderIt();
        await start(user);
        await user.click(await screen.findByRole("button", { name: "Apply 3 fixes" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("Fix 2 of 3 (a.sql)");
        expect(screen.queryByText(/as one new version/)).not.toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Try again" }));
        expect(screen.getByRole("button", { name: "Apply all automatic fixes" })).toBeInTheDocument();
    });

    it("reports a failure while gathering", async () => {
        const user = userEvent.setup();
        mocked.suggestAllFixes.mockRejectedValue(new Error("Analysis not found."));
        renderIt();

        await start(user);

        expect(await screen.findByRole("alert")).toHaveTextContent("Analysis not found.");
    });
});
