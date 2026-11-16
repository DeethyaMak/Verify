import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { DocumentationPage } from "@/components/documents/documentation-page";
import * as api from "@/lib/api";
import { doc, docDetail } from "@/test/fixtures/documents";
import { signedIn, signedOut, WithAuth } from "@/test/helpers/auth";

jest.mock("@/lib/api");
const mocked = jest.mocked(api);

function renderPage(auth = signedIn()) {
    return render(
        <MemoryRouter>
            <WithAuth value={auth}>
                <DocumentationPage />
            </WithAuth>
        </MemoryRouter>
    );
}

beforeEach(() => {
    jest.resetAllMocks();
    mocked.listDocuments.mockResolvedValue([]);
});

describe("DocumentationPage: signed out", () => {
    it("asks a guest to sign in instead of showing the form, and loads nothing", () => {
        renderPage(signedOut());

        expect(screen.getByTestId("documentation-sign-in")).toHaveTextContent("Sign in");
        expect(screen.queryByTestId("document-form")).not.toBeInTheDocument();
        expect(mocked.listDocuments).not.toHaveBeenCalled();
    });

    it("says so when sign-in is not set up at all", () => {
        renderPage(signedOut({ configured: false }));

        expect(screen.getByTestId("documentation-sign-in")).toHaveTextContent("not set up");
    });
});

describe("DocumentationPage: your documents", () => {
    it("shows an empty state when there are none", async () => {
        renderPage();

        expect(await screen.findByText(/No documents yet/)).toBeInTheDocument();
        expect(screen.getByTestId("document-form")).toBeInTheDocument();
    });

    it("lists each document with its kind, file, size and a warning when it is longer than an analysis reads", async () => {
        mocked.listDocuments.mockResolvedValue([doc(), doc({ id: "d2", name: "Rubric", kind: "rubric", filename: null, char_count: 30000 })]);
        renderPage();

        const rows = await screen.findAllByTestId("document-row");
        expect(rows[0]).toHaveTextContent("Team standards");
        expect(rows[0]).toHaveTextContent("Coding standards");
        expect(rows[0]).toHaveTextContent("standards.md · 1,200 characters");
        expect(rows[0]).not.toHaveTextContent("Longer than");
        expect(rows[1]).toHaveTextContent("Grading rubric");
        expect(rows[1]).toHaveTextContent("Longer than the 16,000 characters");
    });

    it("shows the text Verify extracted when asked", async () => {
        const user = userEvent.setup();
        mocked.listDocuments.mockResolvedValue([doc()]);
        mocked.getDocument.mockResolvedValue(docDetail());
        renderPage();

        await user.click(await screen.findByRole("button", { name: "View text" }));

        expect(await screen.findByTestId("document-text")).toHaveTextContent("Every public function must have a docstring.");
        expect(mocked.getDocument).toHaveBeenCalledWith("d1");
        await user.click(screen.getByRole("button", { name: "Hide text" }));
        expect(screen.queryByTestId("document-text")).not.toBeInTheDocument();
    });

    it("asks before deleting, then deletes and refreshes the list", async () => {
        const user = userEvent.setup();
        mocked.listDocuments.mockResolvedValueOnce([doc()]).mockResolvedValue([]);
        mocked.deleteDocument.mockResolvedValue(undefined);
        renderPage();

        await user.click(await screen.findByRole("button", { name: "Delete Team standards" }));
        expect(mocked.deleteDocument).not.toHaveBeenCalled();
        await user.click(screen.getByRole("button", { name: "Delete" }));

        expect(mocked.deleteDocument).toHaveBeenCalledWith("d1");
        expect(await screen.findByText(/No documents yet/)).toBeInTheDocument();
    });

    it("keeps the document and says why when the delete fails", async () => {
        const user = userEvent.setup();
        mocked.listDocuments.mockResolvedValue([doc()]);
        mocked.deleteDocument.mockRejectedValue(new Error("Could not reach the analysis server."));
        renderPage();

        await user.click(await screen.findByRole("button", { name: "Delete Team standards" }));
        await user.click(screen.getByRole("button", { name: "Delete" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach");
        expect(screen.getByTestId("document-row")).toBeInTheDocument();
    });
});

describe("DocumentationPage: adding a document", () => {
    it("uploads a file with the chosen kind and refreshes the list", async () => {
        const user = userEvent.setup({ applyAccept: false });
        mocked.uploadDocument.mockResolvedValue(doc());
        mocked.listDocuments.mockResolvedValueOnce([]).mockResolvedValue([doc()]);
        renderPage();
        await screen.findByText(/No documents yet/);
        const file = new File(["# Rules"], "rules.md", { type: "text/markdown" });

        await user.upload(screen.getByLabelText("File"), file);
        await user.selectOptions(screen.getByLabelText("What is it?"), "rubric");
        await user.click(screen.getByRole("button", { name: "Add document" }));

        expect(mocked.uploadDocument).toHaveBeenCalledWith(file, { name: "", kind: "rubric" });
        expect(await screen.findAllByTestId("document-row")).toHaveLength(1);
    });

    it("refuses a file type it cannot read before sending anything", async () => {
        const user = userEvent.setup({ applyAccept: false });
        renderPage();
        await screen.findByText(/No documents yet/);

        await user.upload(screen.getByLabelText("File"), new File(["MZ"], "tool.exe"));
        expect(screen.getByRole("alert")).toHaveTextContent("Markdown, text, PDF or Word");
        await user.click(screen.getByRole("button", { name: "Add document" }));

        expect(mocked.uploadDocument).not.toHaveBeenCalled();
    });

    it("asks for a file when none is chosen", async () => {
        const user = userEvent.setup();
        renderPage();
        await screen.findByText(/No documents yet/);

        await user.click(screen.getByRole("button", { name: "Add document" }));

        expect(screen.getByRole("alert")).toHaveTextContent("Choose a file");
    });

    it("saves pasted text, which needs a name and some text", async () => {
        const user = userEvent.setup();
        mocked.createTextDocument.mockResolvedValue(doc({ filename: null }));
        renderPage();
        await screen.findByText(/No documents yet/);
        await user.click(screen.getByRole("tab", { name: "Paste text" }));

        await user.click(screen.getByRole("button", { name: "Add document" }));
        expect(screen.getByRole("alert")).toHaveTextContent("Give the document a name");
        await user.type(screen.getByLabelText("Name"), "  Team rules ");
        await user.click(screen.getByRole("button", { name: "Add document" }));
        expect(screen.getByRole("alert")).toHaveTextContent("Paste the text");
        await user.type(screen.getByLabelText("Text"), "Be kind.");
        await user.click(screen.getByRole("button", { name: "Add document" }));

        expect(mocked.createTextDocument).toHaveBeenCalledWith({ name: "Team rules", kind: "standards", text: "Be kind." });
        await waitFor(() => expect(screen.getByLabelText("Text")).toHaveValue(""));
    });

    it("shows the backend's reason when it refuses, and keeps what was typed", async () => {
        const user = userEvent.setup();
        mocked.createTextDocument.mockRejectedValue(new Error('You already have a document called "Rules". Choose another name.'));
        renderPage();
        await screen.findByText(/No documents yet/);
        await user.click(screen.getByRole("tab", { name: "Paste text" }));

        await user.type(screen.getByLabelText("Name"), "Rules");
        await user.type(screen.getByLabelText("Text"), "Be kind.");
        await user.click(screen.getByRole("button", { name: "Add document" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("already have a document");
        expect(screen.getByLabelText("Text")).toHaveValue("Be kind.");
        expect(within(screen.getByTestId("document-form")).getByRole("button", { name: "Add document" })).toBeEnabled();
    });
});
