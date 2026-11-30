import { render, screen } from "@testing-library/react";
import { NewAnalysisLayout } from "@/components/new-analysis/new-analysis-layout";

/**
 * TDD tests for NewAnalysisLayout (FE-04A, subtask 1).
 * Verifies the desktop two-column composition: a flexible workspace column
 * on the left and a stable-width sidebar column on the right.
 * Written before implementation — expected to fail (red) until
 * new-analysis-layout.tsx exists.
 */
describe("NewAnalysisLayout", () => {
    it("given workspace and sidebar content, when rendered, then both columns render their content", () => {
        render(
            <NewAnalysisLayout
                workspace={<div data-testid="workspace-content">workspace</div>}
                sidebar={<div data-testid="sidebar-content">sidebar</div>}
            />
        );

        expect(screen.getByTestId("workspace-content")).toBeInTheDocument();
        expect(screen.getByTestId("sidebar-content")).toBeInTheDocument();
    });

    it("given the layout, when rendered, then the workspace column is flexible and the sidebar column has a stable width", () => {
        render(
            <NewAnalysisLayout
                workspace={<div data-testid="workspace-content">workspace</div>}
                sidebar={<div data-testid="sidebar-content">sidebar</div>}
            />
        );

        expect(screen.getByTestId("analysis-layout-workspace-column")).toHaveClass("flex-1");
        expect(screen.getByTestId("analysis-layout-sidebar-column")).toHaveClass("w-[352px]");
    });

    it("given the layout, when rendered, then the two columns are separated by the expected gap and do not force horizontal overflow", () => {
        render(
            <NewAnalysisLayout
                workspace={<div data-testid="workspace-content">workspace</div>}
                sidebar={<div data-testid="sidebar-content">sidebar</div>}
            />
        );

        expect(screen.getByTestId("new-analysis-layout")).toHaveClass("gap-6");
        expect(screen.getByTestId("new-analysis-layout")).toHaveClass("overflow-x-hidden");
    });

    it("given the layout, when rendered, then the workspace column appears before the sidebar column in document order", () => {
        render(
            <NewAnalysisLayout
                workspace={<div data-testid="workspace-content">workspace</div>}
                sidebar={<div data-testid="sidebar-content">sidebar</div>}
            />
        );

        const workspaceColumn = screen.getByTestId("analysis-layout-workspace-column");
        const sidebarColumn = screen.getByTestId("analysis-layout-sidebar-column");
        expect(
            workspaceColumn.compareDocumentPosition(sidebarColumn) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    /**
     * FE-04H: below the xl breakpoint the two columns stack (Narrow/Medium
     * tiers); at xl and above they sit side by side (Desktop tier). These
     * are class-contract checks (jsdom doesn't evaluate real media
     * queries), matching the Tailwind utility classes the component emits.
     */
    it("given the layout, when rendered, then it stacks columns by default and switches to a row at the xl breakpoint", () => {
        render(
            <NewAnalysisLayout
                workspace={<div data-testid="workspace-content">workspace</div>}
                sidebar={<div data-testid="sidebar-content">sidebar</div>}
            />
        );

        const layout = screen.getByTestId("new-analysis-layout");
        expect(layout).toHaveClass("flex-col");
        expect(layout).toHaveClass("xl:flex-row");
    });

    it("given the layout, when rendered, then the sidebar column is full width by default and fixed-width at the xl breakpoint", () => {
        render(
            <NewAnalysisLayout
                workspace={<div data-testid="workspace-content">workspace</div>}
                sidebar={<div data-testid="sidebar-content">sidebar</div>}
            />
        );

        const sidebarColumn = screen.getByTestId("analysis-layout-sidebar-column");
        expect(sidebarColumn).toHaveClass("w-[352px]");
        expect(sidebarColumn).toHaveClass("max-xl:w-full");
    });
});
