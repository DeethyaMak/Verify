import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { SaveToProject } from "@/components/new-analysis/save-to-project";
import type { AnalysisDraft } from "@/lib/analysis";
import * as api from "@/lib/api";
import { signedIn, signedOut, WithAuth } from "@/test/helpers/auth";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { project } from "@/test/fixtures/saved";
import type { AuthValue } from "@/components/auth/auth-context";

jest.mock("@/lib/api");
const mocked = jest.mocked(api);

const CONTEXT = { projectName: "Auth Service", primaryGoal: "Security", framework: "React" };
const FILE_DRAFT: AnalysisDraft = { source: "files", files: [new File(["x = 1"], "a.py")], context: CONTEXT };
const SNIPPET_DRAFT: AnalysisDraft = { source: "snippet", code: "let a = 1;", language: "typescript", context: CONTEXT };

function renderIt(draft: AnalysisDraft, auth: AuthValue = signedIn(), onSaved?: (projectId: string) => void) {
    return render(
        <MemoryRouter>
            <WithAuth value={auth}>
                <SaveToProject draft={draft} onSaved={onSaved} />
            </WithAuth>
        </MemoryRouter>
    );
}

beforeEach(() => {
    jest.resetAllMocks();
    mocked.listProjects.mockResolvedValue([project()]);
    mocked.saveProjectFiles.mockResolvedValue({ files: [], rejected: [] });
});

describe("SaveToProject", () => {
    it("is not offered to a signed-out visitor", () => {
        renderIt(FILE_DRAFT, signedOut());

        expect(screen.queryByRole("button", { name: "Save to project" })).not.toBeInTheDocument();
    });

    it("saves the analyzed files into an existing project and links to it", async () => {
        const user = userEvent.setup();
        renderIt(FILE_DRAFT);

        await user.click(screen.getByRole("button", { name: "Save to project" }));
        await screen.findByRole("option", { name: "Auth Service" });
        await user.click(screen.getByRole("button", { name: "Save" }));

        expect(mocked.saveProjectFiles).toHaveBeenCalledWith("pr-1", FILE_DRAFT.source === "files" ? FILE_DRAFT.files : []);
        expect(mocked.createProject).not.toHaveBeenCalled();
        expect(await screen.findByRole("link", { name: "Open project" })).toHaveAttribute("href", "/projects/pr-1");
    });

    it("creates a new project from the analysis context, then saves into it", async () => {
        const user = userEvent.setup();
        mocked.listProjects.mockResolvedValue([]);
        mocked.createProject.mockResolvedValue(project({ id: "pr-5", name: "Auth Service" }));
        renderIt(FILE_DRAFT);

        await user.click(screen.getByRole("button", { name: "Save to project" }));
        expect(await screen.findByLabelText("New project name")).toHaveValue("Auth Service");
        await user.click(screen.getByRole("button", { name: "Save" }));

        expect(mocked.createProject).toHaveBeenCalledWith({ name: "Auth Service", primary_goal: "Security", framework: "React" });
        await waitFor(() => expect(mocked.saveProjectFiles).toHaveBeenCalledWith("pr-5", expect.any(Array)));
    });

    it("saves a pasted snippet as a file named for its language", async () => {
        const user = userEvent.setup();
        renderIt(SNIPPET_DRAFT);

        await user.click(screen.getByRole("button", { name: "Save to project" }));
        await screen.findByRole("option", { name: "Auth Service" });
        await user.click(screen.getByRole("button", { name: "Save" }));

        const files = mocked.saveProjectFiles.mock.calls[0][1];
        expect(files.map((f) => f.name)).toEqual(["snippet.ts"]);
        const text = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsText(files[0]);
        });
        expect(text).toBe("let a = 1;");
    });

    it("needs a name for a new project", async () => {
        const user = userEvent.setup();
        mocked.listProjects.mockResolvedValue([]);
        renderIt({ source: "files", files: FILE_DRAFT.source === "files" ? FILE_DRAFT.files : [], context: EMPTY_PROJECT_CONTEXT });

        await user.click(screen.getByRole("button", { name: "Save to project" }));
        await screen.findByLabelText("New project name");
        await user.click(screen.getByRole("button", { name: "Save" }));

        expect(screen.getByRole("alert")).toHaveTextContent("Give the project a name");
        expect(mocked.createProject).not.toHaveBeenCalled();
    });

    it("shows why saving failed and lets the user try again", async () => {
        const user = userEvent.setup();
        mocked.saveProjectFiles.mockRejectedValueOnce(new Error("A project can hold 10 files; this would make 11."));
        renderIt(FILE_DRAFT);

        await user.click(screen.getByRole("button", { name: "Save to project" }));
        await screen.findByRole("option", { name: "Auth Service" });
        await user.click(screen.getByRole("button", { name: "Save" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("would make 11");
        await user.click(screen.getByRole("button", { name: "Save" }));
        expect(await screen.findByRole("link", { name: "Open project" })).toBeInTheDocument();
    });

    it("tells the page which project the files went to, only once they are saved", async () => {
        const user = userEvent.setup();
        const onSaved = jest.fn();
        renderIt(FILE_DRAFT, signedIn(), onSaved);
        await user.click(screen.getByRole("button", { name: "Save to project" }));
        await screen.findByRole("option", { name: "Auth Service" });
        expect(onSaved).not.toHaveBeenCalled();

        await user.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(onSaved).toHaveBeenCalledWith("pr-1"));
        expect(onSaved).toHaveBeenCalledTimes(1);
    });

    it("does not tell the page when saving failed", async () => {
        const user = userEvent.setup();
        const onSaved = jest.fn();
        mocked.saveProjectFiles.mockRejectedValue(new Error("A project can hold 10 files."));
        renderIt(FILE_DRAFT, signedIn(), onSaved);
        await user.click(screen.getByRole("button", { name: "Save to project" }));
        await screen.findByRole("option", { name: "Auth Service" });

        await user.click(screen.getByRole("button", { name: "Save" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("A project can hold 10 files.");
        expect(onSaved).not.toHaveBeenCalled();
    });

    describe("opening the form", () => {
        it("waits for the user's projects instead of showing the new-project form and then switching", async () => {
            const user = userEvent.setup();
            let finish: (projects: ReturnType<typeof project>[]) => void = () => {};
            mocked.listProjects.mockReturnValue(new Promise((resolve) => (finish = resolve)));
            renderIt(FILE_DRAFT);

            await user.click(screen.getByRole("button", { name: "Save to project" }));

            // Still loading: no form, no new-project field, and the button says so.
            expect(screen.getByRole("button", { name: "Loading…" })).toBeDisabled();
            expect(screen.queryByLabelText("Project")).not.toBeInTheDocument();
            expect(screen.queryByLabelText("New project name")).not.toBeInTheDocument();

            finish([project()]);

            // The form appears once, already on the existing project, with no new-project field to remove.
            expect(await screen.findByLabelText("Project")).toHaveValue("pr-1");
            expect(screen.queryByLabelText("New project name")).not.toBeInTheDocument();
        });

        it("opens on a new project, with its name field, when the user has none", async () => {
            const user = userEvent.setup();
            mocked.listProjects.mockResolvedValue([]);
            renderIt(FILE_DRAFT);

            await user.click(screen.getByRole("button", { name: "Save to project" }));

            expect(await screen.findByLabelText("Project")).toHaveValue("new");
            expect(screen.getByLabelText("New project name")).toHaveValue("Auth Service");
        });

        it("still opens, on a new project, when the projects could not be loaded, and says why", async () => {
            const user = userEvent.setup();
            mocked.listProjects.mockRejectedValue(new Error("Could not load your projects."));
            renderIt(FILE_DRAFT);

            await user.click(screen.getByRole("button", { name: "Save to project" }));

            expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your projects.");
            expect(screen.getByLabelText("New project name")).toBeInTheDocument();
        });

        it("goes back to the button when cancelled", async () => {
            const user = userEvent.setup();
            renderIt(FILE_DRAFT);

            await user.click(screen.getByRole("button", { name: "Save to project" }));
            await screen.findByLabelText("Project");
            await user.click(screen.getByRole("button", { name: "Cancel" }));

            expect(screen.getByRole("button", { name: "Save to project" })).toBeEnabled();
        });
    });
});

