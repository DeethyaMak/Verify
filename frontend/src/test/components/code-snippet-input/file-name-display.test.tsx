import { render, screen } from "@testing-library/react";
import { FileNameDisplay } from "@/components/code-snippet-input/file-name-display";

/**
 * Dedicated unit tests for FileNameDisplay (FE-02E subtask 1), required by
 * the ticket's acceptance criteria and flagged as missing during PR review.
 */
describe("FileNameDisplay", () => {
    it("given a file name, when rendered, then it displays that file name", () => {
        render(<FileNameDisplay fileName="snippet.ts" />);

        expect(screen.getByText("snippet.ts")).toBeInTheDocument();
    });

    it("given a file name, when rendered, then a doc icon and status dot are shown by default", () => {
        render(<FileNameDisplay fileName="snippet.ts" />);

        expect(screen.getByTestId("file-name-display").querySelector("svg")).toBeInTheDocument();
        expect(screen.getByTestId("file-name-status-dot")).toBeInTheDocument();
    });

    it("given showStatusDot is false, when rendered, then the status dot is hidden", () => {
        render(<FileNameDisplay fileName="snippet.ts" showStatusDot={false} />);

        expect(screen.queryByTestId("file-name-status-dot")).not.toBeInTheDocument();
    });

    it("given a long file name, when rendered, then the file name is used as the title attribute for truncation", () => {
        render(<FileNameDisplay fileName="a-very-long-file-name.ts" />);

        expect(screen.getByTestId("file-name-display")).toHaveAttribute(
            "title",
            "a-very-long-file-name.ts"
        );
    });
});
