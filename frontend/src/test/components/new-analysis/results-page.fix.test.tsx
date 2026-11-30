import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { ResultsPage } from "@/components/new-analysis/results-page";
import type { AnalysisDraft } from "@/lib/analysis";
import type { FileReview } from "@/lib/api";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { signedIn, signedOut, WithAuth } from "@/test/helpers/auth";
import type { AuthValue } from "@/components/auth/auth-context";

// The pieces that talk to the backend are stood in for; what is tested is how the page wires them together.
jest.mock("@/components/new-analysis/save-to-project", () => ({
    SaveToProject: ({ onSaved }: { onSaved?: (id: string) => void }) => (
        <button type="button" onClick={() => onSaved?.("pr-1")}>
            Save to project
        </button>
    ),
}));
jest.mock("@/components/fixes/fix-all", () => ({
    FixAll: ({ context, issues }: { context: { projectId: string }; issues: unknown[] }) => (
        <div data-testid="fix-all">{JSON.stringify({ projectId: context.projectId, issues })}</div>
    ),
}));
jest.mock("@/components/fixes/fix-action", () => ({
    FixAction: ({ context, path }: { context: { projectId: string; pathOf?: (p: string) => string }; path: string }) => (
        <button type="button">{`fix ${path} -> ${context.pathOf ? context.pathOf(path) : path} in ${context.projectId}`}</button>
    ),
}));

const issue = { line: 3, category: "logic", severity: "error", message: "Bad.", suggestion: null } as const;
const review = (path: string): FileReview => ({ path, language: "sql", status: "ok", error: null, summary: "s", issues: [issue] });
const FILES: AnalysisDraft = { source: "files", files: [new File(["x"], "q.sql")], context: EMPTY_PROJECT_CONTEXT };
const SNIPPET: AnalysisDraft = { source: "snippet", code: "select 1", language: "sql", context: EMPTY_PROJECT_CONTEXT };
const noop = () => undefined;

function renderPage(draft: AnalysisDraft, files: FileReview[], auth: AuthValue = signedIn()) {
    return render(
        <MemoryRouter>
            <WithAuth value={auth}>
                <ResultsPage draft={draft} result={{ files }} onEditInput={noop} onNewAnalysis={noop} />
            </WithAuth>
        </MemoryRouter>
    );
}

describe("ResultsPage fixes", () => {
    it("tells a signed-in user how to get fixes, and offers no fix controls until the files are saved", () => {
        renderPage(FILES, [review("q.sql")]);

        expect(screen.getByRole("heading", { name: "Fix these issues" })).toBeInTheDocument();
        expect(screen.getByText(/Save these files to a project and each issue gets a Suggest fix button/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save to project" })).toBeInTheDocument();
        expect(screen.queryByTestId("fix-all")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /^fix / })).not.toBeInTheDocument();
    });

    it("turns on Suggest fix for every issue, and Apply all, once the files are saved to a project", async () => {
        const user = userEvent.setup();
        renderPage(FILES, [review("q.sql")]);

        await user.click(screen.getByRole("button", { name: "Save to project" }));

        expect(screen.getByText(/Each issue below now has a Suggest fix button/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "fix q.sql -> q.sql in pr-1" })).toBeInTheDocument();
        expect(JSON.parse(screen.getByTestId("fix-all").textContent!)).toEqual({
            projectId: "pr-1",
            issues: [{ path: "q.sql", line: 3, category: "logic", message: "Bad." }],
        });
    });

    it("puts the controls above the findings so they are seen", () => {
        renderPage(FILES, [review("q.sql")]);

        const card = screen.getByTestId("fix-these-issues");
        const findings = screen.getByTestId("analysis-results");
        expect(card.compareDocumentPosition(findings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("maps a pasted snippet to the file it is saved as, since that is what the fix edits", async () => {
        const user = userEvent.setup();
        renderPage(SNIPPET, [review("Pasted snippet")]);

        await user.click(screen.getByRole("button", { name: "Save to project" }));

        expect(screen.getByRole("button", { name: "fix Pasted snippet -> snippet.sql in pr-1" })).toBeInTheDocument();
        expect(JSON.parse(screen.getByTestId("fix-all").textContent!).issues[0].path).toBe("snippet.sql");
    });

    it("invites a signed-out visitor to sign in, when signing in is possible", () => {
        renderPage(FILES, [review("q.sql")], signedOut());

        expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
        expect(screen.queryByRole("heading", { name: "Fix these issues" })).not.toBeInTheDocument();
    });

    it("says nothing about fixes where signing in is not set up", () => {
        renderPage(FILES, [review("q.sql")], signedOut({ configured: false }));

        expect(screen.queryByTestId("fix-sign-in-hint")).not.toBeInTheDocument();
        expect(screen.queryByTestId("fix-these-issues")).not.toBeInTheDocument();
    });
});
