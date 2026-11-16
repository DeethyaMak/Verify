import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { VersionsSection } from "@/components/projects/versions-section";
import * as api from "@/lib/api";
import { branchedTree, versionDetail } from "@/test/fixtures/versions";

jest.mock("@/lib/api");
const mocked = jest.mocked(api);

const DIFF = ["--- a/a.py", "+++ b/a.py", "@@ -1,2 +1,2 @@", " keep", "-old", "+new"].join("\n");

function renderSection(onRestored = jest.fn()) {
    render(
        <MemoryRouter>
            <VersionsSection projectId="pr-1" refreshKey={0} onRestored={onRestored} />
        </MemoryRouter>
    );
    return onRestored;
}

beforeEach(() => {
    jest.resetAllMocks();
    mocked.listVersions.mockResolvedValue(branchedTree());
    mocked.getVersion.mockImplementation(async (_project, id) => versionDetail({ id }));
    mocked.getVersionDiff.mockResolvedValue({ path: "a.py", status: "modified", diff: DIFF });
});

describe("VersionsSection", () => {
    it("lists the versions newest first and marks the one the project is on", async () => {
        renderSection();

        const rows = await screen.findAllByTestId("version-row");

        expect(rows.map((row) => row.textContent)).toEqual([
            expect.stringContaining("Deleted b.py"),
            expect.stringContaining("Updated a.py"),
            expect.stringContaining("Added a.py, b.py"),
        ]);
        expect(rows[0]).toHaveTextContent("Current");
        expect(rows[1]).not.toHaveTextContent("Current");
        expect(mocked.listVersions).toHaveBeenCalledWith("pr-1", expect.anything());
    });

    it("explains an empty history", async () => {
        mocked.listVersions.mockResolvedValue({ head_id: null, versions: [] });
        renderSection();

        expect(await screen.findByText(/No versions yet/)).toBeInTheDocument();
    });

    it("reports a failure and lets the user retry", async () => {
        const user = userEvent.setup();
        mocked.listVersions.mockRejectedValueOnce(new Error("Could not reach the analysis server."));
        renderSection();

        expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach the analysis server.");
        await user.click(screen.getByRole("button", { name: "Try again" }));

        expect(await screen.findAllByTestId("version-row")).toHaveLength(3);
    });

    it("shows the current version first, and another one once it is picked", async () => {
        const user = userEvent.setup();
        renderSection();

        expect(await screen.findByRole("heading", { name: "Deleted b.py" })).toBeInTheDocument();
        expect(screen.getByText("This is the project's current version.")).toBeInTheDocument();
        expect(mocked.getVersion).toHaveBeenCalledWith("pr-1", "v3", expect.anything());

        await user.click(screen.getByRole("button", { name: /Updated a\.py/ }));

        expect(await screen.findByRole("heading", { name: "Updated a.py" })).toBeInTheDocument();
        expect(mocked.getVersion).toHaveBeenCalledWith("pr-1", "v2", expect.anything());
        expect(screen.getByRole("button", { name: /Updated a\.py/ })).toHaveAttribute("aria-current", "true");
    });

    it("lists the files with how they changed, and offers changes only for changed ones", async () => {
        renderSection();

        const files = await screen.findAllByTestId("version-file");

        expect(files[0]).toHaveTextContent("a.py");
        expect(files[0]).toHaveTextContent("Modified");
        expect(files[0]).toHaveTextContent("+2");
        expect(files[0]).toHaveTextContent("−1");
        expect(within(files[0]).getByRole("button", { name: "Show changes to a.py" })).toBeInTheDocument();
        expect(files[1]).toHaveTextContent("Unchanged");
        expect(within(files[1]).queryByRole("button")).not.toBeInTheDocument();
    });

    it("shows a file's diff against the parent and hides it again", async () => {
        const user = userEvent.setup();
        renderSection();
        await screen.findAllByTestId("version-file");

        await user.click(screen.getByRole("button", { name: "Show changes to a.py" }));

        const diff = await screen.findByTestId("version-diff");
        expect(mocked.getVersionDiff).toHaveBeenCalledWith("pr-1", "v3", "a.py", expect.anything());
        expect(within(diff).getByText("+new")).toHaveClass("text-success");
        expect(within(diff).getByText("-old")).toHaveClass("text-destructive");
        expect(within(diff).getByText("keep")).not.toHaveClass("text-success", "text-destructive");

        await user.click(screen.getByRole("button", { name: "Hide changes to a.py" }));
        expect(screen.queryByTestId("version-diff")).not.toBeInTheDocument();
    });

    it("links to the latest analysis of a version", async () => {
        mocked.listVersions.mockResolvedValue({
            ...branchedTree(),
            versions: branchedTree().versions.map((v) =>
                v.id === "v3" ? { ...v, analysis: { id: "an-7", total_issues: 1, created_at: "2026-01-03T10:00:00+00:00" } } : v
            ),
        });
        renderSection();

        const link = await screen.findByRole("link", { name: "Last analysis: 1 issue" });

        expect(link).toHaveAttribute("href", "/history/an-7");
    });

    describe("restoring", () => {
        it("is not offered for the current version", async () => {
            renderSection();
            await screen.findByRole("heading", { name: "Deleted b.py" });

            expect(screen.queryByRole("button", { name: "Restore this version" })).not.toBeInTheDocument();
        });

        it("asks first, then restores and tells the page", async () => {
            const user = userEvent.setup();
            mocked.checkoutVersion.mockResolvedValue({} as api.ProjectDetail);
            const onRestored = renderSection();
            await user.click(await screen.findByRole("button", { name: /Updated a\.py/ }));

            await user.click(await screen.findByRole("button", { name: "Restore this version" }));
            expect(screen.getByText(/Nothing is lost/)).toBeInTheDocument();
            expect(mocked.checkoutVersion).not.toHaveBeenCalled();
            await user.click(screen.getByRole("button", { name: "Restore" }));

            await waitFor(() => expect(onRestored).toHaveBeenCalledTimes(1));
            expect(mocked.checkoutVersion).toHaveBeenCalledWith("pr-1", "v2");
        });

        it("can be cancelled without doing anything", async () => {
            const user = userEvent.setup();
            const onRestored = renderSection();
            await user.click(await screen.findByRole("button", { name: /Updated a\.py/ }));
            await user.click(await screen.findByRole("button", { name: "Restore this version" }));

            await user.click(screen.getByRole("button", { name: "Cancel" }));

            expect(screen.getByRole("button", { name: "Restore this version" })).toBeInTheDocument();
            expect(mocked.checkoutVersion).not.toHaveBeenCalled();
            expect(onRestored).not.toHaveBeenCalled();
        });

        it("shows why it failed and does not claim success", async () => {
            const user = userEvent.setup();
            mocked.checkoutVersion.mockRejectedValue(new Error("Version not found."));
            const onRestored = renderSection();
            await user.click(await screen.findByRole("button", { name: /Updated a\.py/ }));
            await user.click(await screen.findByRole("button", { name: "Restore this version" }));

            await user.click(screen.getByRole("button", { name: "Restore" }));

            expect(await screen.findByRole("alert")).toHaveTextContent("Version not found.");
            expect(onRestored).not.toHaveBeenCalled();
        });
    });
});
