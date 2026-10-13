import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NewAnalysisPage } from "@/components/new-analysis/new-analysis-page";

function createFile(name: string, content = "x = 1") {
    return new File([content], name, { type: "text/plain", lastModified: 1 });
}

describe("NewAnalysisPage submission", () => {
    it("keeps the CTA disabled until a file is selected", () => {
        render(<NewAnalysisPage onSubmit={jest.fn()} />);

        expect(screen.getByRole("button", { name: "Analyze code" })).toBeDisabled();
    });

    it("submits a file draft with the selected file", async () => {
        const user = userEvent.setup({ applyAccept: false });
        const onSubmit = jest.fn();
        const file = createFile("main.py");
        render(<NewAnalysisPage onSubmit={onSubmit} />);

        await user.upload(screen.getByLabelText("Choose source files"), file);
        await user.click(screen.getByRole("button", { name: "Analyze code" }));

        expect(onSubmit).toHaveBeenCalledWith({ source: "files", files: [file] });
    });

    it("allows only one file for now", async () => {
        const user = userEvent.setup({ applyAccept: false });
        render(<NewAnalysisPage onSubmit={jest.fn()} />);
        const input = screen.getByLabelText("Choose source files");

        await user.upload(input, createFile("a.py"));
        await user.upload(input, createFile("b.py", "y = 2"));

        expect(screen.getByRole("list", { name: "Selected files" }).children).toHaveLength(1);
        expect(screen.getByText("You can select up to 1 file.")).toBeInTheDocument();
    });

    it("submits pasted code with the selected language", async () => {
        const user = userEvent.setup();
        const onSubmit = jest.fn();
        render(<NewAnalysisPage onSubmit={onSubmit} />);

        await user.click(screen.getByRole("tab", { name: /paste code/i }));
        await user.type(screen.getByTestId("monaco-editor-mock"), "let a = 1;");
        await user.click(screen.getByRole("button", { name: "Analyze code" }));

        expect(onSubmit).toHaveBeenCalledWith({ source: "snippet", code: "let a = 1;", language: "typescript" });
    });

    it("restores a previous snippet draft", () => {
        render(
            <NewAnalysisPage
                onSubmit={jest.fn()}
                initialDraft={{ source: "snippet", code: "print('hi')", language: "python" }}
            />
        );

        expect(screen.getByRole("combobox", { name: /language/i })).toHaveValue("python");
        expect(screen.getByTestId("monaco-editor-mock")).toHaveValue("print('hi')");
        expect(screen.getByRole("button", { name: "Analyze code" })).toBeEnabled();
    });

    it("restores a previous file draft", () => {
        const file = createFile("main.py");
        render(<NewAnalysisPage onSubmit={jest.fn()} initialDraft={{ source: "files", files: [file] }} />);

        expect(screen.getByText("main.py")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Analyze code" })).toBeEnabled();
    });
});
