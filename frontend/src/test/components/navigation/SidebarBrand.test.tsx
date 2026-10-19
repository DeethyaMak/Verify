import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { SidebarBrand } from "@/components/navigation/SidebarBrand";

/**
 * TDD tests for SidebarBrand (FE-NAV-01, subtask 3).
 * Written before implementation — expected to fail (red) until
 * SidebarBrand.tsx exists.
 */
describe("SidebarBrand", () => {
    it("given the brand mark, when rendered, then it shows the VERIFY wordmark and CODE INTELLIGENCE subtitle", () => {
        render(
            <MemoryRouter>
                <SidebarBrand />
            </MemoryRouter>
        );

        expect(screen.getByText("VERIFY")).toBeInTheDocument();
        expect(screen.getByText("CODE INTELLIGENCE")).toBeInTheDocument();
    });
});
