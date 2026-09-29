import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LanguageOption, LanguageSelector } from "@/components/code-snippet-input/language-selector";
import { LANGUAGE_OPTIONS } from "@/lib/languages";

/**
 * TDD tests for LanguageSelector/LanguageOption (FE-02B, subtask 2). Written
 * before implementation — src/components/code-snippet-input/language-selector.tsx
 * does not exist yet, so this suite is expected to fail (red).
 */
describe("LanguageSelector", () => {
    it("given the component is rendered, when it mounts, then it shows the supported languages: Python, Java, JavaScript, TypeScript", () => {
        render(<LanguageSelector value="typescript" onChange={jest.fn()} />);

        for (const option of LANGUAGE_OPTIONS) {
            expect(screen.getByRole("option", { name: option.label })).toBeInTheDocument();
        }
    });

    it("given a value is selected, when the user changes the selection, then the parent callback receives that language value", async () => {
        const user = userEvent.setup();
        const handleChange = jest.fn();
        render(<LanguageSelector value="typescript" onChange={handleChange} />);

        await user.selectOptions(screen.getByRole("combobox", { name: /language/i }), "python");

        expect(handleChange).toHaveBeenCalledWith("python");
    });

    it("given a change event whose value does not match any rendered option, when it fires, then the component treats it as unsupported and does not notify the parent", () => {
        const handleChange = jest.fn();
        render(<LanguageSelector value="typescript" onChange={handleChange} />);

        const select = screen.getByRole("combobox", { name: /language/i });

        // Per the HTML spec, a native <select>'s value resets to "" when set
        // to something that matches no <option> — it can never actually
        // deliver an arbitrary string like "cobol" through a change event.
        // The guard rejects that reset "" value too, so onChange is never
        // called and, since this is a controlled component, the select
        // stays at its last valid controlled value.
        fireEvent.change(select, { target: { value: "cobol" } });

        expect(handleChange).not.toHaveBeenCalled();
        expect(select).toHaveValue("typescript");
    });

    it("given the selector is rendered, when inspected, then it reflects the currently selected language value", () => {
        render(<LanguageSelector value="python" onChange={jest.fn()} />);

        expect(screen.getByRole("combobox", { name: /language/i })).toHaveValue("python");
    });
});

describe("LanguageOption", () => {
    it("given a single language option, when rendered inside a select, then it presents that option's label and value", () => {
        render(
            <select>
                <LanguageOption option={LANGUAGE_OPTIONS[0]} />
            </select>
        );

        expect(screen.getByRole("option", { name: LANGUAGE_OPTIONS[0].label })).toHaveValue(
            LANGUAGE_OPTIONS[0].value
        );
    });
});
