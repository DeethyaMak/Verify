import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InputMethodTabs } from "@/components/new-analysis/input-method-tabs";

/**
 * Tests for InputMethodTabs keyboard semantics (FE-04D).
 * Verifies the WAI-ARIA APG Tabs pattern: roving tabIndex (only the
 * selected tab is in the Tab order), arrow-key navigation with automatic
 * activation, and Home/End jumping to the first/last tab.
 */
describe("InputMethodTabs", () => {
    it("given File upload is selected, when rendered, then only the selected tab is in the Tab order", () => {
        render(<InputMethodTabs value="upload" onChange={jest.fn()} />);

        expect(screen.getByTestId("input-method-tab-upload")).toHaveAttribute("tabIndex", "0");
        expect(screen.getByTestId("input-method-tab-snippet")).toHaveAttribute("tabIndex", "-1");
    });

    it("given each tab, when rendered, then aria-controls references the matching tabpanel id", () => {
        render(<InputMethodTabs value="upload" onChange={jest.fn()} />);

        expect(screen.getByTestId("input-method-tab-upload")).toHaveAttribute(
            "aria-controls",
            "input-method-panel-upload",
        );
        expect(screen.getByTestId("input-method-tab-snippet")).toHaveAttribute(
            "aria-controls",
            "input-method-panel-snippet",
        );
    });

    it("given focus on File upload, when ArrowRight is pressed, then focus moves to Paste code and it is activated", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<InputMethodTabs value="upload" onChange={onChange} />);

        screen.getByTestId("input-method-tab-upload").focus();
        await user.keyboard("{ArrowRight}");

        expect(screen.getByTestId("input-method-tab-snippet")).toHaveFocus();
        expect(onChange).toHaveBeenCalledWith("snippet");
    });

    it("given focus on Paste code, when ArrowRight is pressed, then focus wraps to File upload", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<InputMethodTabs value="snippet" onChange={onChange} />);

        screen.getByTestId("input-method-tab-snippet").focus();
        await user.keyboard("{ArrowRight}");

        expect(screen.getByTestId("input-method-tab-upload")).toHaveFocus();
        expect(onChange).toHaveBeenCalledWith("upload");
    });

    it("given focus on File upload, when ArrowLeft is pressed, then focus wraps to Paste code", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<InputMethodTabs value="upload" onChange={onChange} />);

        screen.getByTestId("input-method-tab-upload").focus();
        await user.keyboard("{ArrowLeft}");

        expect(screen.getByTestId("input-method-tab-snippet")).toHaveFocus();
        expect(onChange).toHaveBeenCalledWith("snippet");
    });

    it("given focus on Paste code, when Home is pressed, then focus moves to File upload", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<InputMethodTabs value="snippet" onChange={onChange} />);

        screen.getByTestId("input-method-tab-snippet").focus();
        await user.keyboard("{Home}");

        expect(screen.getByTestId("input-method-tab-upload")).toHaveFocus();
        expect(onChange).toHaveBeenCalledWith("upload");
    });

    it("given focus on File upload, when End is pressed, then focus moves to Paste code", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<InputMethodTabs value="upload" onChange={onChange} />);

        screen.getByTestId("input-method-tab-upload").focus();
        await user.keyboard("{End}");

        expect(screen.getByTestId("input-method-tab-snippet")).toHaveFocus();
        expect(onChange).toHaveBeenCalledWith("snippet");
    });

    /**
     * FE-04H (review fix): at very narrow widths the tab buttons' intrinsic
     * content (icon + label) was wider than their allotted flex-1 share,
     * so "Paste code" overspilled the rounded tablist container instead of
     * shrinking. Each tab needs `min-w-0` to allow shrinking.
     */
    it("given a tab, when rendered, then it can shrink below its content width", () => {
        render(<InputMethodTabs value="upload" onChange={jest.fn()} />);

        expect(screen.getByTestId("input-method-tab-upload")).toHaveClass("min-w-0");
        expect(screen.getByTestId("input-method-tab-snippet")).toHaveClass("min-w-0");
    });

    /**
     * FE-04H (review fix #3): shrinking the label text away (icon-only
     * tabs) still wasn't reliable enough to avoid overflow at very narrow
     * widths, and hiding the label visually is a worse UX than simply
     * giving each tab its own row. The tablist now stacks the two tabs
     * vertically (each full width) below `sm`, and lays them out side by
     * side at `sm` and up, so the label never needs to be hidden.
     */
    it("given the tablist, when rendered, then it stacks tabs vertically below sm and side by side at sm and up", () => {
        render(<InputMethodTabs value="upload" onChange={jest.fn()} />);

        const tablist = screen.getByTestId("input-method-tabs");
        expect(tablist).toHaveClass("flex-col");
        expect(tablist).toHaveClass("sm:flex-row");
    });

    it("given a tab label, when rendered, then it is always visible and can still truncate if ever constrained", () => {
        render(<InputMethodTabs value="upload" onChange={jest.fn()} />);

        const uploadLabel = screen.getByText("File upload");
        const snippetLabel = screen.getByText("Paste code");
        expect(uploadLabel).not.toHaveClass("sr-only");
        expect(snippetLabel).not.toHaveClass("sr-only");
        expect(uploadLabel).toHaveClass("min-w-0");
        expect(uploadLabel).toHaveClass("truncate");
        expect(snippetLabel).toHaveClass("min-w-0");
        expect(snippetLabel).toHaveClass("truncate");
    });
});
