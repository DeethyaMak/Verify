import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { MobileNavigationTrigger } from "@/components/navigation/MobileNavigationTrigger";

/**
 * TDD tests for MobileNavigationTrigger (FE-NAV-01 responsive
 * clarifications). Written before implementation — expected to fail
 * (red) until MobileNavigationTrigger.tsx exists.
 */
describe("MobileNavigationTrigger", () => {
    it("given the trigger, when rendered, then it exposes an accessible name", () => {
        render(<MobileNavigationTrigger />);

        expect(screen.getByRole("button", { name: /open navigation menu/i })).toBeInTheDocument();
    });

    it("given aria-expanded is passed through, when rendered, then it is reflected on the button", () => {
        render(<MobileNavigationTrigger aria-expanded={false} />);

        expect(screen.getByRole("button", { name: /open navigation menu/i })).toHaveAttribute(
            "aria-expanded",
            "false"
        );

        cleanup();

        render(<MobileNavigationTrigger aria-expanded />);

        expect(screen.getByRole("button", { name: /open navigation menu/i })).toHaveAttribute(
            "aria-expanded",
            "true"
        );
    });

    it("given the trigger, when clicked, then onClick fires", async () => {
        const user = userEvent.setup();
        const onClick = jest.fn();
        render(<MobileNavigationTrigger onClick={onClick} />);

        await user.click(screen.getByRole("button", { name: /open navigation menu/i }));

        expect(onClick).toHaveBeenCalledTimes(1);
    });
});
