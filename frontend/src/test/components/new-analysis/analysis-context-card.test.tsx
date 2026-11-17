import { render, screen } from "@testing-library/react";
import { AnalysisContextCard } from "@/components/new-analysis/analysis-context-card";

/**
 * TDD tests for FE-05C subtask 3 (AnalysisContextCard). Written before
 * implementation — expected to fail (red) until analysis-context-card.tsx
 * exists. All values are caller-supplied (FE-05C Clarification 4) — the
 * component does not fetch/compute project context itself. `estimatedRemaining`
 * is optional and omitted entirely when unavailable (FE-05C AC).
 */
describe("AnalysisContextCard", () => {
    const startedAt = new Date(2024, 0, 1, 10, 42, 18);

    it("given project, framework, startedAt, and estimatedRemaining, when rendered, then it shows all four rows", () => {
        render(
            <AnalysisContextCard
                project="Authentication Service"
                framework="Node.js / NestJS"
                startedAt={startedAt}
                estimatedRemaining="~38 sec"
            />
        );

        const content = screen.getByTestId("analysis-context-content");
        expect(content).toHaveTextContent("Project");
        expect(content).toHaveTextContent("Authentication Service");
        expect(content).toHaveTextContent("Framework");
        expect(content).toHaveTextContent("Node.js / NestJS");
        expect(content).toHaveTextContent("Started");
        expect(content).toHaveTextContent(startedAt.toLocaleTimeString());
        expect(content).toHaveTextContent("Estimated remaining");
        expect(content).toHaveTextContent("~38 sec");
    });

    it("given estimatedRemaining, when rendered, then its value uses the purple accent color, unlike the other rows", () => {
        render(
            <AnalysisContextCard
                project="Authentication Service"
                framework="Node.js / NestJS"
                startedAt={startedAt}
                estimatedRemaining="~38 sec"
            />
        );

        const estimatedValue = screen.getByText("~38 sec");
        expect(estimatedValue.className).toMatch(/text-brand-soft/);
        expect(screen.getByText("Authentication Service").className).not.toMatch(/text-brand-soft/);
    });

    it("given no project or framework, when rendered, then it shows a Not specified fallback for both", () => {
        render(<AnalysisContextCard startedAt={startedAt} />);

        const content = screen.getByTestId("analysis-context-content");
        expect(content).toHaveTextContent("Project");
        expect(content).toHaveTextContent("Framework");
        const notSpecified = screen.getAllByText("Not specified");
        expect(notSpecified).toHaveLength(2);
    });

    it("given no estimatedRemaining, when rendered, then the Estimated remaining row is omitted entirely", () => {
        render(<AnalysisContextCard startedAt={startedAt} />);

        expect(screen.queryByText("Estimated remaining")).not.toBeInTheDocument();
    });

    it("given isLive is false, when rendered, then the estimated-remaining value does not use the purple accent color", () => {
        render(
            <AnalysisContextCard
                startedAt={startedAt}
                estimatedRemaining="~38 sec"
                isLive={false}
            />
        );

        const estimatedValue = screen.getByText("~38 sec");
        expect(estimatedValue.className).not.toMatch(/text-brand-soft/);
    });
});
