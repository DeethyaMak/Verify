import { fireEvent, render, screen } from "@testing-library/react";

import { DocumentationPage } from "@/components/documentation/documentation-page";

describe("DocumentationPage", () => {
    it("given the page opens, when rendered, then it shows the title and the Built-in Standards tab", () => {
        render(<DocumentationPage />);

        expect(screen.getByRole("heading", { level: 1, name: "Documentation" })).toBeInTheDocument();
        expect(screen.getByRole("tab", { name: /built-in standards/i })).toHaveAttribute("aria-selected", "true");
        expect(screen.getByTestId("owasp-card")).toHaveTextContent("OWASP Secure Coding Guidance");
    });

    it("given the OWASP card, when rendered, then it lists the topics it covers", () => {
        render(<DocumentationPage />);

        const card = screen.getByTestId("owasp-card");
        expect(card).toHaveTextContent("Input validation");
        expect(card).toHaveTextContent("Authentication");
        expect(card).toHaveTextContent("Data protection");
    });

    it("given the My Documentation tab, when clicked, then the empty state replaces the OWASP card", () => {
        render(<DocumentationPage />);

        fireEvent.click(screen.getByRole("tab", { name: /my documentation/i }));

        expect(screen.getByRole("tab", { name: /my documentation/i })).toHaveAttribute("aria-selected", "true");
        expect(screen.getByTestId("documentation-empty")).toHaveTextContent("Your reference library starts here");
        expect(screen.queryByTestId("owasp-card")).not.toBeInTheDocument();
    });

    it("given uploading is not built yet, when rendered, then the Add documentation button is disabled", () => {
        render(<DocumentationPage />);

        expect(screen.getByRole("button", { name: /add documentation/i })).toBeDisabled();
        expect(screen.getByText("Uploading is coming soon.")).toBeInTheDocument();
    });

    it("given either tab, when rendered, then the info box is shown", () => {
        render(<DocumentationPage />);

        expect(screen.getByText("References, not another checklist")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("tab", { name: /my documentation/i }));
        expect(screen.getByText("References, not another checklist")).toBeInTheDocument();
    });
});