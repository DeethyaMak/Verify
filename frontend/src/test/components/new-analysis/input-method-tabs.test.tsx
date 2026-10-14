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
});
