import { render, screen } from "@testing-library/react";
import { CategoriesPanel } from "@/components/new-analysis/categories-panel";

describe("CategoriesPanel", () => {
    it("lists the categories that have findings, largest first, with readable names", () => {
        render(<CategoriesPanel counts={{ security: 1, best_practice: 4, naming: 0, logic: 2 }} />);

        expect(screen.getByRole("heading", { name: "Categories" })).toBeInTheDocument();
        expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
            "Best Practice4",
            "Logic2",
            "Security1",
        ]);
        expect(screen.getByText("7 total")).toBeInTheDocument();
        expect(screen.queryByText("Naming")).not.toBeInTheDocument();
    });

    it("still shows a category it has no colour for", () => {
        render(<CategoriesPanel counts={{ something_new: 1 }} />);

        expect(screen.getByText("Something New")).toBeInTheDocument();
    });

    it("says there is nothing to show when there are no findings", () => {
        render(<CategoriesPanel counts={{ security: 0 }} />);

        expect(screen.getByText("No findings to categorize.")).toBeInTheDocument();
        expect(screen.getByText("0 total")).toBeInTheDocument();
    });

    it("says so when the result has no totals", () => {
        render(<CategoriesPanel />);

        expect(screen.getByText(/aren't available/)).toBeInTheDocument();
        expect(screen.queryByText(/total$/)).not.toBeInTheDocument();
    });

    it("does not invent a review coverage figure", () => {
        render(<CategoriesPanel counts={{ security: 1 }} />);

        expect(screen.getByText("Review coverage")).toBeInTheDocument();
        expect(screen.getByText("Not measured yet")).toBeInTheDocument();
        expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    });
});
