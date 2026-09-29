import { render, screen } from "@testing-library/react";
import { FileNameDisplay } from "@/components/code-snippet-input/file-name-display";

/**
 * Dedicated unit tests for FileNameDisplay (FE-02E subtask 1; updated in
 * FE-02C subtask 2 to cover the `status` prop, which replaces the boolean
 * `showStatusDot` so the dot can also reflect a validation-error state).
 */
describe("FileNameDisplay", () => {
    it("given a file name, when rendered, then it displays that file name", () => {
        render(<FileNameDisplay fileName="snippet.ts" />);

        expect(screen.getByText("snippet.ts")).toBeInTheDocument();
    });

    it("given a file name, when rendered, then a doc icon and pending status dot are shown by default", () => {
        render(<FileNameDisplay fileName="snippet.ts" status="pending" />);

        expect(screen.getByTestId("file-name-display").querySelector("svg")).toBeInTheDocument();
        expect(screen.getByTestId("file-name-status-dot")).toBeInTheDocument();
        expect(screen.getByTestId("file-name-status-dot")).toHaveClass("bg-brand");
    });

    it("given status is omitted, when rendered, then the status dot is hidden", () => {
        render(<FileNameDisplay fileName="snippet.ts" />);

        expect(screen.queryByTestId("file-name-status-dot")).not.toBeInTheDocument();
    });

    it("given status is error, when rendered, then the status dot uses the destructive color", () => {
        render(<FileNameDisplay fileName="snippet.ts" status="error" />);

        expect(screen.getByTestId("file-name-status-dot")).toHaveClass("bg-destructive");
    });

    it("given a long file name, when rendered, then the file name is used as the title attribute for truncation", () => {
        render(<FileNameDisplay fileName="a-very-long-file-name.ts" />);

        expect(screen.getByTestId("file-name-display")).toHaveAttribute(
            "title",
            "a-very-long-file-name.ts"
        );
    });
});
