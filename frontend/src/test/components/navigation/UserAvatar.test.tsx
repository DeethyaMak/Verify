import { render, screen } from "@testing-library/react";

import { UserAvatar } from "@/components/navigation/UserAvatar";

describe("UserAvatar", () => {
    it("given a name, when rendered, then it shows the first two letters as uppercase initials", () => {
        render(<UserAvatar name="alex" />);

        expect(screen.getByText("AL")).toBeInTheDocument();
    });

    it("given a multi-word name, when rendered, then it still uses just the first two characters", () => {
        render(<UserAvatar name="Alex Kim" />);

        expect(screen.getByText("AL")).toBeInTheDocument();
    });
});
