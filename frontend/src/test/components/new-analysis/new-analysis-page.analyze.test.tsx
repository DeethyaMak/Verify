import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NewAnalysisPage } from "@/components/new-analysis/new-analysis-page";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";

function createFile(name: string, content = "x = 1") {
    return new File([content], name, { type: "text/plain", lastModified: 1 });
}

describe("NewAnalysisPage submission", () => {
    it("keeps the CTA disabled until a file is selected", () => {
        render(<NewAnalysisPage onSubmit={jest.fn()} />);

        expect(screen.getByRole("button", { name: /analyze code/i })).toBeDisabled();
    });

    it("submits a file draft with the selected file", async () => {
        const user = userEvent.setup({ applyAccept: false });
        const onSubmit = jest.fn();
        const file = createFile("main.py");
        render(<NewAnalysisPage onSubmit={onSubmit} />);

        await user.upload(screen.getByLabelText("Choose source files"), file);
        await user.click(screen.getByRole("button", { name: /analyze code/i }));

        expect(onSubmit).toHaveBeenCalledWith({ source: "files", files: [file], context: EMPTY_PROJECT_CONTEXT });
    });

    it("submits several files together", async () => {
        const user = userEvent.setup({ applyAccept: false });
        const onSubmit = jest.fn();
        const files = [createFile("a.py"), createFile("b.ts", "let y = 1")];
        render(<NewAnalysisPage onSubmit={onSubmit} />);

        await user.upload(screen.getByLabelText("Choose source files"), files);
        expect(screen.getByRole("status")).toHaveTextContent("2 files · estimated 1–2 min");
        await user.click(screen.getByRole("button", { name: /analyze code/i }));

        expect(onSubmit).toHaveBeenCalledWith({ source: "files", files, context: EMPTY_PROJECT_CONTEXT });
    });

    it("accepts up to 10 files and rejects the 11th", async () => {
        const user = userEvent.setup({ applyAccept: false });
        render(<NewAnalysisPage onSubmit={jest.fn()} />);
        const input = screen.getByLabelText("Choose source files");

        await user.upload(input, Array.from({ length: 10 }, (_, index) => createFile(`f${index}.py`, `x = ${index}`)));
        await user.upload(input, createFile("extra.py", "y = 2"));

        expect(screen.getByRole("list", { name: "Selected files" }).children).toHaveLength(10);
        expect(screen.getByText("You can select up to 10 files.")).toBeInTheDocument();
    });

    it("rejects a file over the 200 KB per-file limit", async () => {
        const user = userEvent.setup({ applyAccept: false });
        render(<NewAnalysisPage onSubmit={jest.fn()} />);

        await user.upload(
            screen.getByLabelText("Choose source files"),
            createFile("big.py", "x".repeat(200 * 1024 + 1))
        );

        expect(screen.getByText("big.py is larger than the 200 KB per-file limit.")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /analyze code/i })).toBeDisabled();
    });

    it("submits pasted code with the selected language", async () => {
        const user = userEvent.setup();
        const onSubmit = jest.fn();
        render(<NewAnalysisPage onSubmit={onSubmit} />);

        await user.click(screen.getByRole("tab", { name: /paste code/i }));
        await user.type(screen.getByTestId("monaco-editor-mock"), "let a = 1;");
        expect(screen.getByRole("status")).toHaveTextContent("Snippet ready");
        expect(screen.getByRole("status")).toHaveTextContent("1 line · estimated under 1 min");
        await user.click(screen.getByRole("button", { name: /analyze code/i }));

        expect(onSubmit).toHaveBeenCalledWith({
            source: "snippet",
            code: "let a = 1;",
            language: "typescript",
            context: EMPTY_PROJECT_CONTEXT,
        });
    });

    it("updates the snippet line count as code is entered", async () => {
        const user = userEvent.setup();
        render(<NewAnalysisPage />);

        await user.click(screen.getByRole("tab", { name: /paste code/i }));
        await user.type(screen.getByTestId("monaco-editor-mock"), "first line{enter}second line");

        expect(screen.getByRole("status")).toHaveTextContent("2 lines · estimated under 1 min");
    });

    it("disables repeat submission while the owning flow is submitting", async () => {
        const user = userEvent.setup({ applyAccept: false });
        const onSubmit = jest.fn();
        render(<NewAnalysisPage isSubmitting onSubmit={onSubmit} files={[createFile("main.py")]} />);

        const button = screen.getByRole("button", { name: "Starting analysis…" });
        expect(button).toBeDisabled();

        await user.click(button);
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("restores a previous snippet draft", () => {
        render(
            <NewAnalysisPage
                onSubmit={jest.fn()}
                initialDraft={{
                    source: "snippet",
                    code: "print('hi')",
                    language: "python",
                    context: EMPTY_PROJECT_CONTEXT,
                }}
            />
        );

        expect(screen.getByRole("combobox", { name: /language/i })).toHaveValue("python");
        expect(screen.getByTestId("monaco-editor-mock")).toHaveValue("print('hi')");
        expect(screen.getByRole("button", { name: /analyze code/i })).toBeEnabled();
    });

    it("restores a previous file draft", () => {
        const file = createFile("main.py");
        render(
            <NewAnalysisPage
                onSubmit={jest.fn()}
                initialDraft={{ source: "files", files: [file], context: EMPTY_PROJECT_CONTEXT }}
            />
        );

        expect(screen.getByText("main.py")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /analyze code/i })).toBeEnabled();
    });
});
