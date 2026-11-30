import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { NewAnalysisPage } from "@/components/new-analysis/new-analysis-page";
import * as api from "@/lib/api";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { doc } from "@/test/fixtures/documents";
import { signedIn, signedOut, WithAuth } from "@/test/helpers/auth";

jest.mock("@/lib/api");
const mocked = jest.mocked(api);

const file = new File(["x = 1"], "main.py", { type: "text/plain", lastModified: 1 });

function renderPage(auth = signedIn(), props: Parameters<typeof NewAnalysisPage>[0] = {}) {
    return render(
        <MemoryRouter>
            <WithAuth value={auth}>
                <NewAnalysisPage {...props} />
            </WithAuth>
        </MemoryRouter>
    );
}

beforeEach(() => {
    jest.resetAllMocks();
    mocked.listDocuments.mockResolvedValue([doc({ id: "d1", name: "Standards" }), doc({ id: "d2", name: "Rubric", kind: "rubric" })]);
});

describe("NewAnalysisPage documents", () => {
    it("analyzes as normal when no document is chosen: the draft carries no document ids at all", async () => {
        const user = userEvent.setup({ applyAccept: false });
        const onSubmit = jest.fn();
        renderPage(signedIn(), { onSubmit });
        await screen.findByLabelText(/Standards/);

        await user.upload(screen.getByLabelText("Choose source files"), file);
        await user.click(screen.getByRole("button", { name: /analyze code/i }));

        expect(onSubmit).toHaveBeenCalledWith({ source: "files", files: [file], context: EMPTY_PROJECT_CONTEXT });
    });

    it("sends the chosen documents with the files", async () => {
        const user = userEvent.setup({ applyAccept: false });
        const onSubmit = jest.fn();
        renderPage(signedIn(), { onSubmit });

        await user.click(await screen.findByLabelText(/Rubric/));
        await user.upload(screen.getByLabelText("Choose source files"), file);
        await user.click(screen.getByRole("button", { name: /analyze code/i }));

        expect(onSubmit).toHaveBeenCalledWith({ source: "files", files: [file], context: EMPTY_PROJECT_CONTEXT, documentIds: ["d2"] });
    });

    it("sends them with pasted code too", async () => {
        const user = userEvent.setup();
        const onSubmit = jest.fn();
        renderPage(signedIn(), { onSubmit });

        await user.click(await screen.findByLabelText(/Standards/));
        await user.click(screen.getByRole("tab", { name: /paste code/i }));
        await user.type(screen.getByTestId("monaco-editor-mock"), "x = 1");
        await user.click(screen.getByRole("button", { name: /analyze code/i }));

        expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ source: "snippet", code: "x = 1", documentIds: ["d1"] }));
    });

    it("keeps the choice when the user returns to edit their input", async () => {
        renderPage(signedIn(), {
            initialDraft: { source: "files", files: [file], context: EMPTY_PROJECT_CONTEXT, documentIds: ["d1"] },
        });

        expect(await screen.findByLabelText(/Standards/)).toBeChecked();
        expect(screen.getByLabelText(/Rubric/)).not.toBeChecked();
    });

    it("tells a guest to sign in, and a guest's analysis never carries documents", async () => {
        const user = userEvent.setup({ applyAccept: false });
        const onSubmit = jest.fn();
        renderPage(signedOut(), { onSubmit });

        expect(screen.getByTestId("document-picker-sign-in")).toBeInTheDocument();
        await user.upload(screen.getByLabelText("Choose source files"), file);
        await user.click(screen.getByRole("button", { name: /analyze code/i }));

        expect(onSubmit).toHaveBeenCalledWith({ source: "files", files: [file], context: EMPTY_PROJECT_CONTEXT });
        expect(mocked.listDocuments).not.toHaveBeenCalled();
    });
});
