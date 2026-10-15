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
     * shrinking. Each tab needs `min-w-0` to allow shrinking, and its label
     * is hidden below `sm` (kept for assistive tech via sr-only) so only
     * the icon shows on narrow screens, matching the compacting pattern
     * already used by WorkflowStep.
     */
    it("given a tab, when rendered, then it can shrink below its content width and its label is hidden below sm", () => {
        render(<InputMethodTabs value="upload" onChange={jest.fn()} />);

        const uploadTab = screen.getByTestId("input-method-tab-upload");
        const snippetTab = screen.getByTestId("input-method-tab-snippet");
        expect(uploadTab).toHaveClass("min-w-0");
        expect(snippetTab).toHaveClass("min-w-0");
        expect(screen.getByText("File upload")).toHaveClass("sr-only");
        expect(screen.getByText("File upload")).toHaveClass("sm:not-sr-only");
        expect(screen.getByText("Paste code")).toHaveClass("sr-only");
        expect(screen.getByText("Paste code")).toHaveClass("sm:not-sr-only");
    });

    /**
     * FE-04H (review fix #2): `sm:truncate` alone does not let the label
     * shrink. As a flex item of the button, the label's default
     * `min-width: auto` uses its untruncated text's intrinsic width (because
     * `truncate` sets `white-space: nowrap`), which still forces the button
     * to grow past its container at widths just above `sm`. The label needs
     * `min-w-0` too so it can actually be clipped instead of overflowing.
     */
    it("given a tab label, when rendered, then it has min-w-0 so sm:truncate can actually shrink it", () => {
        render(<InputMethodTabs value="upload" onChange={jest.fn()} />);

        expect(screen.getByText("File upload")).toHaveClass("min-w-0");
        expect(screen.getByText("Paste code")).toHaveClass("min-w-0");
    });
});
