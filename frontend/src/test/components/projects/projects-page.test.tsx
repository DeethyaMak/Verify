import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { ProjectsPage } from "@/components/projects/projects-page";
import * as api from "@/lib/api";
import { project } from "@/test/fixtures/saved";

jest.mock("@/lib/api");
const mocked = jest.mocked(api);

function renderPage() {
    return render(
        <MemoryRouter initialEntries={["/projects"]}>
            <Routes>
                <Route path="/projects" element={<ProjectsPage />} />
                <Route path="/projects/:projectId" element={<div data-testid="detail" />} />
            </Routes>
        </MemoryRouter>
    );
}

beforeEach(() => {
    jest.resetAllMocks();
    mocked.listProjects.mockResolvedValue([project(), project({ id: "pr-2", name: "Billing", framework: null, primary_goal: null, file_count: 1, analysis_count: 0 })]);
});

describe("ProjectsPage", () => {
    it("shows each project with its counts, linking to its page", async () => {
        renderPage();

        const cards = await screen.findAllByTestId("project-card");
        expect(cards).toHaveLength(2);
        expect(cards[0]).toHaveTextContent("Auth Service");
        expect(cards[0]).toHaveTextContent("Python / FastAPI · Security");
        expect(cards[0]).toHaveTextContent("2 files · 1 analysis");
        expect(cards[1]).toHaveTextContent("1 file · 0 analyses");
        expect(cards[0].querySelector("a")).toHaveAttribute("href", "/projects/pr-1");
    });

    it("invites the user to create a first project", async () => {
        mocked.listProjects.mockResolvedValue([]);
        renderPage();

        expect(await screen.findByText(/no projects yet/i)).toBeInTheDocument();
    });

    it("creates a project and opens it", async () => {
        const user = userEvent.setup();
        mocked.createProject.mockResolvedValue(project({ id: "pr-9", name: "New one" }));
        renderPage();
        await screen.findAllByTestId("project-card");

        await user.click(screen.getByRole("button", { name: "New project" }));
        await user.type(screen.getByLabelText("Project name"), "  New one ");
        await user.type(screen.getByLabelText("Primary goal"), "Speed");
        await user.selectOptions(screen.getByLabelText("Framework"), "React");
        await user.click(screen.getByRole("button", { name: "Create project" }));

        expect(mocked.createProject).toHaveBeenCalledWith({ name: "New one", primary_goal: "Speed", framework: "React" });
        expect(await screen.findByTestId("detail")).toBeInTheDocument();
    });

    it("needs a name before it asks the backend", async () => {
        const user = userEvent.setup();
        renderPage();
        await screen.findAllByTestId("project-card");

        await user.click(screen.getByRole("button", { name: "New project" }));
        await user.click(screen.getByRole("button", { name: "Create project" }));

        expect(screen.getByRole("alert")).toHaveTextContent("Give the project a name");
        expect(mocked.createProject).not.toHaveBeenCalled();
    });

    it("shows the backend's reason when the name is taken, and keeps the form open", async () => {
        const user = userEvent.setup();
        mocked.createProject.mockRejectedValue(new Error("You already have a project with that name."));
        renderPage();
        await screen.findAllByTestId("project-card");

        await user.click(screen.getByRole("button", { name: "New project" }));
        await user.type(screen.getByLabelText("Project name"), "Auth Service");
        await user.click(screen.getByRole("button", { name: "Create project" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("already have a project");
        expect(screen.getByLabelText("Project name")).toHaveValue("Auth Service");
    });
});
