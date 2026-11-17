import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { FixAction } from "@/components/fixes/fix-action";
import * as api from "@/lib/api";

jest.mock("@/lib/api");
const mocked = jest.mocked(api);

const ISSUE: api.ReviewIssue = {
    line: 3,
    category: "logic",
    severity: "error",
    message: "Comparing with = or <> NULL is never true.",
    suggestion: "Use IS NULL.",
};
const EDIT: api.FixEdit = { path: "q.sql", original: "= NULL", replacement: "IS NULL", line: 3 };
const PREVIEW: api.FixPreview = {
    files: [
        {
            path: "q.sql",
            diff: "--- a/q.sql\n+++ b/q.sql\n@@ -3 +3 @@\n-WHERE a = NULL;\n+WHERE a IS NULL;",
            added: 1,
            removed: 1,
        },
    ],
    added: 1,
    removed: 1,
    head_id: "v1",
};

function renderAction() {
    return render(
        <MemoryRouter>
            <FixAction context={{ projectId: "pr-1", analysisId: "an-1" }} path="q.sql" issue={ISSUE} />
        </MemoryRouter>
    );
}

const suggestButton = () => screen.getByRole("button", { name: "Suggest a fix for the logic issue on line 3 of q.sql" });

beforeEach(() => {
    jest.resetAllMocks();
    mocked.suggestFix.mockResolvedValue({
        available: true,
        reason: null,
        edit: EDIT,
        origin: "static",
        explanation: "Replaces `= NULL` with `IS NULL`.",
    });
    mocked.previewFix.mockResolvedValue(PREVIEW);
    mocked.applyFix.mockResolvedValue({} as api.VersionNode);
});

describe("FixAction", () => {
    it("offers a fix and changes nothing until it is asked for", () => {
        renderAction();

        expect(suggestButton()).toHaveTextContent("Suggest fix");
        expect(mocked.suggestFix).not.toHaveBeenCalled();
    });

    it("asks for the fix by the issue as the analysis reported it, then shows the change as a diff", async () => {
        const user = userEvent.setup();
        renderAction();

        await user.click(suggestButton());

        expect(await screen.findByTestId("fix-preview")).toBeInTheDocument();
        expect(mocked.suggestFix).toHaveBeenCalledWith("pr-1", {
            analysis_id: "an-1",
            path: "q.sql",
            line: 3,
            category: "logic",
            message: ISSUE.message,
            severity: "error",
            suggestion: "Use IS NULL.",
        });
        expect(mocked.previewFix).toHaveBeenCalledWith("pr-1", [EDIT]);
        expect(screen.getByText("Replaces `= NULL` with `IS NULL`.")).toBeInTheDocument();
        expect(screen.getByText("+WHERE a IS NULL;")).toHaveClass("text-success");
        expect(screen.getByText("-WHERE a = NULL;")).toHaveClass("text-destructive");
        expect(mocked.applyFix).not.toHaveBeenCalled(); // showing it is not applying it
    });

    it("applies the previewed edit against the version it was previewed on, and says where it went", async () => {
        const user = userEvent.setup();
        renderAction();
        await user.click(suggestButton());

        await user.click(await screen.findByRole("button", { name: "Apply fix" }));

        await waitFor(() => expect(mocked.applyFix).toHaveBeenCalledTimes(1));
        expect(mocked.applyFix).toHaveBeenCalledWith("pr-1", {
            edits: [EDIT],
            expected_head: "v1",
            message: "Fix logic issue at q.sql:3",
            analysis_id: "an-1",
        });
        expect(await screen.findByRole("status")).toHaveTextContent("Fix applied and saved as a new version.");
        expect(screen.getByRole("link", { name: "View versions" })).toHaveAttribute("href", "/projects/pr-1");
        expect(screen.queryByRole("button", { name: "Apply fix" })).not.toBeInTheDocument();
    });

    it("asks for the saved file's path when the results are shown under another label, and sends no analysis", async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter>
                <FixAction context={{ projectId: "pr-1", pathOf: () => "snippet.sql" }} path="Pasted snippet" issue={ISSUE} />
            </MemoryRouter>
        );

        await user.click(screen.getByRole("button", { name: "Suggest a fix for the logic issue on line 3 of Pasted snippet" }));

        await screen.findByTestId("fix-preview");
        const target = mocked.suggestFix.mock.calls[0][1];
        expect(target.path).toBe("snippet.sql");
        expect(target.analysis_id).toBeUndefined();
    });

    it("does not warn about a mechanical fix", async () => {
        const user = userEvent.setup();
        renderAction();

        await user.click(suggestButton());

        await screen.findByTestId("fix-preview");
        expect(screen.queryByText(/Written by the model/)).not.toBeInTheDocument();
    });

    it("says plainly that a fix written by the model can be wrong, before the user applies it", async () => {
        const user = userEvent.setup();
        mocked.suggestFix.mockResolvedValue({
            available: true,
            reason: null,
            edit: EDIT,
            origin: "llm",
            explanation: "Uses None as the default.",
        });
        renderAction();

        await user.click(suggestButton());

        expect(await screen.findByText("Written by the model, which can be wrong. Read the change before you apply it.")).toBeInTheDocument();
        expect(screen.getByText("Uses None as the default.")).toBeInTheDocument();
        expect(mocked.applyFix).not.toHaveBeenCalled();
    });

    it("explains when the model could not write a fix, with nothing to apply", async () => {
        const user = userEvent.setup();
        mocked.suggestFix.mockResolvedValue({
            available: false,
            reason: "The model could not write a fix right now. Try again in a moment.",
            edit: null,
            origin: null,
            explanation: null,
        });
        renderAction();

        await user.click(suggestButton());

        expect(await screen.findByRole("status")).toHaveTextContent("Try again in a moment.");
        expect(screen.queryByRole("button", { name: "Apply fix" })).not.toBeInTheDocument();
    });

    it("blocks a second click while applying", async () => {
        const user = userEvent.setup();
        let finish: () => void = () => {};
        mocked.applyFix.mockReturnValue(new Promise((resolve) => (finish = () => resolve({} as api.VersionNode))));
        renderAction();
        await user.click(suggestButton());

        await user.click(await screen.findByRole("button", { name: "Apply fix" }));

        expect(screen.getByRole("button", { name: "Applying…" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
        finish();
        expect(await screen.findByText(/Fix applied/)).toBeInTheDocument();
        expect(mocked.applyFix).toHaveBeenCalledTimes(1);
    });

    it("can be cancelled without applying anything", async () => {
        const user = userEvent.setup();
        renderAction();
        await user.click(suggestButton());

        await user.click(await screen.findByRole("button", { name: "Cancel" }));

        expect(screen.queryByTestId("fix-preview")).not.toBeInTheDocument();
        expect(suggestButton()).toBeInTheDocument();
        expect(mocked.applyFix).not.toHaveBeenCalled();
    });

    it("says why there is no fix, without offering to apply anything", async () => {
        const user = userEvent.setup();
        mocked.suggestFix.mockResolvedValue({
            available: false,
            reason: "There is no automatic fix for this issue yet.",
            edit: null,
            origin: null,
            explanation: null,
        });
        renderAction();

        await user.click(suggestButton());

        expect(await screen.findByRole("status")).toHaveTextContent("There is no automatic fix for this issue yet.");
        expect(mocked.previewFix).not.toHaveBeenCalled();
        expect(screen.queryByRole("button", { name: "Apply fix" })).not.toBeInTheDocument();
    });

    it.each([
        ["previewing", () => mocked.previewFix.mockRejectedValue(new Error("The code to change was not found in the file."))],
        ["finding", () => mocked.suggestFix.mockRejectedValue(new Error("Analysis not found."))],
    ])("shows the reason when %s fails, and lets the user start over", async (_stage, fail) => {
        const user = userEvent.setup();
        fail();
        renderAction();

        await user.click(suggestButton());

        expect(await screen.findByRole("alert")).toHaveTextContent(/not found/);
        await user.click(screen.getByRole("button", { name: "Try again" }));
        expect(suggestButton()).toBeInTheDocument();
    });

    it("does not claim success when applying is refused", async () => {
        const user = userEvent.setup();
        mocked.applyFix.mockRejectedValue(new Error("The project changed since this fix was previewed. Preview it again to see the current code."));
        renderAction();
        await user.click(suggestButton());

        await user.click(await screen.findByRole("button", { name: "Apply fix" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("Preview it again");
        expect(screen.queryByText(/Fix applied/)).not.toBeInTheDocument();
    });
});
