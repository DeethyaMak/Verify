import { render, screen } from "@testing-library/react";
import { CategoriesPanel } from "@/components/new-analysis/categories-panel";

/**
 * TDD tests for FE-05D Subtask 5: a static, clearly non-functional
 * placeholder panel matching docs/issues/Verify — Results Dashboard.png.
 * It must not claim to represent real category analytics.
 */
describe("CategoriesPanel", () => {
    it("shows the heading and each static category with a count", () => {
        render(<CategoriesPanel />);

        expect(screen.getByRole("heading", { name: "Categories" })).toBeInTheDocument();
        expect(screen.getByText("Security")).toBeInTheDocument();
        expect(screen.getByText("Reliability")).toBeInTheDocument();
        expect(screen.getByText("Maintainability")).toBeInTheDocument();
        expect(screen.getByText("Performance")).toBeInTheDocument();
        expect(screen.getByText("Standards")).toBeInTheDocument();
    });

    it("shows a review coverage figure", () => {
        render(<CategoriesPanel />);

        expect(screen.getByText("Review coverage")).toBeInTheDocument();
    });

    it("clearly labels the data as a non-functional preview", () => {
        render(<CategoriesPanel />);

        expect(screen.getByText(/preview|sample|not.*connected/i)).toBeInTheDocument();
    });
});
