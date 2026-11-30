import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FileUploadPanel } from "@/components/code-file-upload/file-upload-panel";

function createFile(name: string, content = "source") {
    return new File([content], name, { type: "text/plain", lastModified: 1 });
}

describe("FileUploadPanel", () => {
    it("opens the native picker when the dropzone is activated from the keyboard", async () => {
        const user = userEvent.setup();
        render(<FileUploadPanel files={[]} onFilesChange={jest.fn()} />);
        const dropzone = screen.getByRole("button", { name: /drop source files here, or browse/i });
        const input = screen.getByLabelText("Choose source files");
        const inputClick = jest.spyOn(input, "click");

        await user.tab();
        expect(dropzone).toHaveFocus();
        await user.keyboard("{Enter}");

        expect(inputClick).toHaveBeenCalledTimes(1);
    });

    it("reports files selected through the native file input", async () => {
        const user = userEvent.setup({ applyAccept: false });
        const onFilesChange = jest.fn();
        render(<FileUploadPanel files={[]} onFilesChange={onFilesChange} />);

        await user.upload(screen.getByLabelText("Choose source files"), createFile("app.ts"));

        expect(onFilesChange).toHaveBeenCalledWith([expect.objectContaining({ name: "app.ts" })]);
        expect(screen.getByRole("button", { name: /drop source files here, or browse/i })).toBeInTheDocument();
    });

    it("renders selected file details and removes the selected file", async () => {
        const user = userEvent.setup();
        const file = createFile("main.py");
        const onFilesChange = jest.fn();
        render(<FileUploadPanel files={[file]} onFilesChange={onFilesChange} />);

        expect(screen.getByText("Selected files")).toBeInTheDocument();
        expect(screen.getByText("PY")).toBeInTheDocument();
        expect(screen.getByText("6 B")).toBeInTheDocument();
        expect(screen.getByText("main.py")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Remove main.py" }));

        expect(onFilesChange).toHaveBeenCalledWith([]);
    });

    it("announces rejected file types and keeps the current selection", async () => {
        const user = userEvent.setup({ applyAccept: false });
        const currentFile = createFile("main.ts");
        const onFilesChange = jest.fn();
        const onValidationChange = jest.fn();
        render(
            <FileUploadPanel
                files={[currentFile]}
                onFilesChange={onFilesChange}
                onValidationChange={onValidationChange}
            />
        );

        await user.upload(screen.getByLabelText("Choose source files"), createFile("notes.txt"));

        expect(screen.getByRole("status")).toHaveTextContent(/unsupported file type/i);
        expect(onFilesChange).not.toHaveBeenCalled();
        expect(onValidationChange).toHaveBeenCalledWith({
            isReady: true,
            errors: [expect.stringMatching(/unsupported file type/i)],
        });
    });

    it("accepts dropped files and exposes a distinct drag-over state", () => {
        const onFilesChange = jest.fn();
        render(<FileUploadPanel files={[]} onFilesChange={onFilesChange} />);
        const dropzone = screen.getByRole("button", { name: /drop source files here, or browse/i });
        const file = createFile("drop.ts");

        fireEvent.dragEnter(dropzone, { dataTransfer: { files: [file] } });
        expect(screen.getByText("Drop files to add them")).toBeInTheDocument();

        fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });
        expect(onFilesChange).toHaveBeenCalledWith([expect.objectContaining({ name: "drop.ts" })]);
    });

    it("disables picking and removal when disabled", () => {
        render(
            <FileUploadPanel
                files={[createFile("main.ts")]}
                onFilesChange={jest.fn()}
                disabled
            />
        );

        expect(screen.getByRole("button", { name: /drop source files here, or browse/i })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Remove main.ts" })).toBeDisabled();
    });

    it("describes the configured limits and only allows multi-select when more than one file is allowed", () => {
        const limits = { maxFiles: 10, maxFileBytes: 200 * 1024, maxBytes: 1024 * 1024 };
        const { rerender } = render(<FileUploadPanel files={[]} onFilesChange={jest.fn()} limits={limits} />);

        expect(screen.getByText(/Up to 10 files · 200 KB each · 1 MB total/)).toBeInTheDocument();
        expect(screen.getByLabelText("Choose source files")).toHaveAttribute("multiple");

        rerender(<FileUploadPanel files={[]} onFilesChange={jest.fn()} limits={{ maxFiles: 1, maxBytes: 200 * 1024 }} />);

        expect(screen.getByText(/1 file · 200 KB max/)).toBeInTheDocument();
        expect(screen.getByLabelText("Choose source files")).not.toHaveAttribute("multiple");
    });
});
