import { fireEvent, render, screen } from "@testing-library/react";

import { DocumentationPage } from "@/components/documentation/documentation-page";

describe("DocumentationPage built-in standards", () => {
    it("lists OWASP, CWE and CERT, and counts them on the tab", () => {
        render(<DocumentationPage />);

        expect(screen.getByRole("tab", { name: /built-in standards/i })).toHaveTextContent("3");
        expect(screen.getByTestId("owasp-card")).toHaveTextContent("OWASP Secure Coding Guidance");
        expect(screen.getByTestId("cwe-card")).toHaveTextContent("CWE Common Weakness Enumeration");
        expect(screen.getByTestId("cert-card")).toHaveTextContent("SEI CERT Secure Coding");
    });

    it("shows every built-in card as available, read-only and built in", () => {
        render(<DocumentationPage />);

        for (const id of ["owasp-card", "cwe-card", "cert-card"]) {
            const card = screen.getByTestId(id);
            expect(card).toHaveTextContent("Built-in");
            expect(card).toHaveTextContent("Available");
            expect(card).toHaveTextContent("Read-only reference");
        }
    });

    it("says how each standard is used, without claiming more than the analysis does", () => {
        render(<DocumentationPage />);

        expect(screen.getByTestId("owasp-card")).toHaveTextContent("Applied to every analysis");
        expect(screen.getByTestId("owasp-card")).toHaveTextContent("OWASP Top 10:2025");
        expect(screen.getByTestId("cwe-card")).toHaveTextContent("Applied to every analysis");
        // CERT has standards for Java and C++ only, and the card has to say so.
        expect(screen.getByTestId("cert-card")).toHaveTextContent("Applied to Java and C++ analyses");
        expect(screen.getByTestId("cert-card")).toHaveTextContent("no standard for Python, JavaScript, TypeScript or SQL");
    });

    it("lists the topics each one covers", () => {
        render(<DocumentationPage />);

        expect(screen.getByTestId("cwe-card")).toHaveTextContent("Injection");
        expect(screen.getByTestId("cwe-card")).toHaveTextContent("Memory safety");
        expect(screen.getByTestId("cert-card")).toHaveTextContent("Memory management");
    });

    it("has one tab panel for the cards, and swaps all of them out for My Documentation", () => {
        render(<DocumentationPage />);
        expect(screen.getAllByRole("tabpanel")).toHaveLength(1);

        fireEvent.click(screen.getByRole("tab", { name: /my documentation/i }));

        for (const id of ["owasp-card", "cwe-card", "cert-card"]) {
            expect(screen.queryByTestId(id)).not.toBeInTheDocument();
        }
    });
});
