import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { ProjectDetailPage } from "@/components/projects/project-detail-page";
import * as api from "@/lib/api";
import { doc } from "@/test/fixtures/documents";
import { analysis, projectDetail } from "@/test/fixtures/saved";
import { signedIn, WithAuth } from "@/test/helpers/auth";
import { branchedTree, versionDetail } from "@/test/fixtures/versions";

jest.mock("@/lib/api");
jest.mock("@/components/history/result-sections", () => ({
    ResultSections: () => <div data-testid="inline-results" />,
}));
const mocked = jest.mocked(api);

function renderPage() {
    return render(
        <MemoryRouter initialEntries={["/projects/pr-1"]}>
            <Routes>
                <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
                <Route path="/projects" element={<div data-testid="projects-list" />} />
                <Route path="/history/:analysisId" element={<div data-testid="saved" />} />
            </Routes>
        </MemoryRouter>
    );
}

beforeEach(() => {
    jest.resetAllMocks();
    mocked.getProject.mockResolvedValue(projectDetail());
    mocked.listAnalyses.mockResolvedValue({ items: [analysis({ id: "an-1", project_id: "pr-1" })], total: 1 });
    mocked.listVersions.mockResolvedValue(branchedTree());
    mocked.getVersion.mockResolvedValue(versionDetail());
});

describe("ProjectDetailPage", () => {
    it("shows the project, its files with sizes, and its past analyses", async () => {
        renderPage();

        expect(await screen.findByRole("heading", { name: "Auth Service" })).toBeInTheDocument();
        expect(screen.getByText("Python / FastAPI · Security")).toBeInTheDocument();
        const files = screen.getAllByTestId("project-file-row");
        expect(files[0]).toHaveTextContent("src/a.py");
        expect(files[1]).toHaveTextContent("2.0 KB");
        expect(await screen.findAllByTestId("analysis-row")).toHaveLength(1);
        expect(mocked.listAnalyses).toHaveBeenCalledWith({ projectId: "pr-1", limit: 50 }, expect.anything());
    });

    it("adds files and refreshes the list, reporting any the backend skipped", async () => {
        const user = userEvent.setup({ applyAccept: false });
        mocked.saveProjectFiles.mockResolvedValue({ files: [], rejected: [{ path: "bin.py", error: "File must be UTF-8 text." }] });
        renderPage();
        await screen.findByRole("heading", { name: "Auth Service" });

        await user.upload(screen.getByLabelText("Add files to the project"), [new File(["x"], "c.py"), new File(["y"], "bin.py")]);

        await waitFor(() => expect(mocked.saveProjectFiles).toHaveBeenCalled());
        expect(mocked.saveProjectFiles.mock.calls[0][0]).toBe("pr-1");
        expect(mocked.saveProjectFiles.mock.calls[0][1].map((f) => f.name)).toEqual(["c.py", "bin.py"]);
        expect(await screen.findByRole("status")).toHaveTextContent("bin.py (File must be UTF-8 text.)");
        await waitFor(() => expect(mocked.getProject).toHaveBeenCalledTimes(2));
    });

    it("shows the project's versions", async () => {
        renderPage();

        expect(await screen.findByRole("heading", { name: "Versions" })).toBeInTheDocument();
        expect(await screen.findAllByTestId("version-row")).toHaveLength(3);
        expect(mocked.listVersions).toHaveBeenCalledWith("pr-1", expect.anything());
    });

    it("fetches the versions again after files are added or removed, because each creates one", async () => {
        const user = userEvent.setup({ applyAccept: false });
        mocked.saveProjectFiles.mockResolvedValue({ files: [], rejected: [] });
        mocked.deleteProjectFile.mockResolvedValue(undefined);
        renderPage();
        await screen.findAllByTestId("version-row");
        expect(mocked.listVersions).toHaveBeenCalledTimes(1);

        await user.upload(screen.getByLabelText("Add files to the project"), [new File(["x"], "c.py")]);
        await waitFor(() => expect(mocked.listVersions).toHaveBeenCalledTimes(2));

        await user.click(screen.getByRole("button", { name: "Remove src/a.py" }));
        await waitFor(() => expect(mocked.listVersions).toHaveBeenCalledTimes(3));
    });

    it("reloads the files and the versions after a version is restored", async () => {
        const user = userEvent.setup();
        mocked.checkoutVersion.mockResolvedValue(projectDetail());
        renderPage();
        await user.click(await screen.findByRole("button", { name: /Updated a\.py/ }));
        await user.click(await screen.findByRole("button", { name: "Restore this version" }));

        await user.click(screen.getByRole("button", { name: "Restore" }));

        await waitFor(() => expect(mocked.checkoutVersion).toHaveBeenCalledWith("pr-1", "v2"));
        await waitFor(() => expect(mocked.getProject).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(mocked.listVersions).toHaveBeenCalledTimes(2));
    });

    it("removes a file", async () => {
        const user = userEvent.setup();
        mocked.deleteProjectFile.mockResolvedValue(undefined);
        renderPage();
        await screen.findByRole("heading", { name: "Auth Service" });

        await user.click(screen.getByRole("button", { name: "Remove src/a.py" }));

        expect(mocked.deleteProjectFile).toHaveBeenCalledWith("pr-1", "src/a.py");
        await waitFor(() => expect(mocked.getProject).toHaveBeenCalledTimes(2));
    });

    it("analyzes the project and opens the saved result", async () => {
        const user = userEvent.setup();
        mocked.analyzeProject.mockResolvedValue({ files: [], analysis_id: "an-7" });
        renderPage();
        await screen.findByRole("heading", { name: "Auth Service" });

        await user.click(screen.getByRole("button", { name: "Analyze project" }));

        expect(mocked.analyzeProject).toHaveBeenCalledWith("pr-1", undefined, []);
        expect(await screen.findByTestId("saved")).toBeInTheDocument();
    });

    it("still shows the findings when the analysis could not be saved", async () => {
        const user = userEvent.setup();
        mocked.analyzeProject.mockResolvedValue({ files: [], analysis_id: null });
        renderPage();
        await screen.findByRole("heading", { name: "Auth Service" });

        await user.click(screen.getByRole("button", { name: "Analyze project" }));

        expect(await screen.findByTestId("inline-results")).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent("could not be saved");
    });

    it("explains when the analysis fails", async () => {
        const user = userEvent.setup();
        mocked.analyzeProject.mockRejectedValue(new Error("Add at least one file to the project before analyzing it."));
        renderPage();
        await screen.findByRole("heading", { name: "Auth Service" });

        await user.click(screen.getByRole("button", { name: "Analyze project" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("Add at least one file");
    });

    it("cannot analyze a project with no files", async () => {
        mocked.getProject.mockResolvedValue(projectDetail({ files: [] }));
        renderPage();

        expect(await screen.findByText(/no files yet/i)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Analyze project" })).toBeDisabled();
    });

    it("edits the project's details", async () => {
        const user = userEvent.setup();
        mocked.updateProject.mockResolvedValue(projectDetail());
        renderPage();
        await screen.findByRole("heading", { name: "Auth Service" });

        await user.click(screen.getByRole("button", { name: "Edit" }));
        const name = screen.getByLabelText("Project name");
        await user.clear(name);
        await user.type(name, "Auth v2");
        await user.click(screen.getByRole("button", { name: "Save changes" }));

        expect(mocked.updateProject).toHaveBeenCalledWith("pr-1", { name: "Auth v2", primary_goal: "Security", framework: "Python / FastAPI" });
        await waitFor(() => expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument());
    });

    it("deletes the project after confirmation, saying its history is kept", async () => {
        const user = userEvent.setup();
        mocked.deleteProject.mockResolvedValue(undefined);
        renderPage();
        await screen.findByRole("heading", { name: "Auth Service" });

        await user.click(screen.getByRole("button", { name: "Delete project" }));
        expect(screen.getByText(/past analyses stay in History/)).toBeInTheDocument();
        expect(mocked.deleteProject).not.toHaveBeenCalled();
        await user.click(screen.getByRole("button", { name: "Confirm delete" }));

        expect(mocked.deleteProject).toHaveBeenCalledWith("pr-1");
        expect(await screen.findByTestId("projects-list")).toBeInTheDocument();
    });

    it("says so when the project does not exist", async () => {
        mocked.getProject.mockRejectedValue(new Error("Project not found."));
        renderPage();

        expect(await screen.findByRole("alert")).toHaveTextContent("Project not found.");
    });

    it("removes a past analysis from the project's list", async () => {
        const user = userEvent.setup();
        mocked.deleteAnalysis.mockResolvedValue(undefined);
        renderPage();
        const [row] = await screen.findAllByTestId("analysis-row");

        await user.click(within(row).getByRole("button", { name: /^Delete analysis/ }));
        await user.click(within(row).getByRole("button", { name: "Confirm delete" }));

        expect(mocked.deleteAnalysis).toHaveBeenCalledWith("an-1");
    });

    describe("judging against documents", () => {
        function renderSignedIn() {
            return render(
                <MemoryRouter initialEntries={["/projects/pr-1"]}>
                    <WithAuth value={signedIn()}>
                        <Routes>
                            <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
                            <Route path="/history/:analysisId" element={<div data-testid="saved" />} />
                        </Routes>
                    </WithAuth>
                </MemoryRouter>
            );
        }

        it("analyzes with the documents the user chose", async () => {
            const user = userEvent.setup();
            mocked.listDocuments.mockResolvedValue([doc({ id: "d1", name: "Standards" }), doc({ id: "d2", name: "Rubric" })]);
            mocked.analyzeProject.mockResolvedValue({ files: [], analysis_id: "an-7" });
            renderSignedIn();
            await screen.findByRole("heading", { name: "Auth Service" });

            await user.click(screen.getByText(/Judge against your documents/));
            await user.click(await screen.findByLabelText(/Rubric/));
            expect(screen.getByText(/1 chosen/)).toBeInTheDocument();
            await user.click(screen.getByRole("button", { name: "Analyze project" }));

            expect(mocked.analyzeProject).toHaveBeenCalledWith("pr-1", undefined, ["d2"]);
        });

        it("analyzes as normal when none are chosen", async () => {
            const user = userEvent.setup();
            mocked.listDocuments.mockResolvedValue([doc({ id: "d1", name: "Standards" })]);
            mocked.analyzeProject.mockResolvedValue({ files: [], analysis_id: "an-7" });
            renderSignedIn();
            await screen.findByRole("heading", { name: "Auth Service" });

            await user.click(screen.getByRole("button", { name: "Analyze project" }));

            expect(mocked.analyzeProject).toHaveBeenCalledWith("pr-1", undefined, []);
        });
    });
});
