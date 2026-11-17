import { render, screen } from "@testing-library/react";

import { ReferenceNotice } from "@/components/documents/reference-notice";

const used = (chars_used: number, chars_total: number, name = "Team standards") => ({ id: name, name, kind: "standards" as const, chars_used, chars_total });

describe("ReferenceNotice", () => {
    it("shows nothing for an ordinary analysis", () => {
        const { container } = render(<ReferenceNotice reference={null} />);

        expect(container).toBeEmptyDOMElement();
        expect(render(<ReferenceNotice reference={{ documents: [], truncated: false }} />).container).toBeEmptyDOMElement();
    });

    it("names the documents the result was judged against", () => {
        render(<ReferenceNotice reference={{ documents: [used(10, 10), used(5, 5, "Rubric")], truncated: false }} />);

        expect(screen.getByTestId("reference-notice")).toHaveTextContent("Judged against your documents: Team standards, Rubric");
        expect(screen.queryByText(/fit/)).not.toBeInTheDocument();
    });

    it("warns which document was cut short, so the user knows later rules were not checked", () => {
        render(<ReferenceNotice reference={{ documents: [used(10, 10), used(100, 400, "Long rubric")], truncated: true }} />);

        expect(screen.getByText(/Only the start of Long rubric fit/)).toHaveTextContent("rules later in it were not checked");
    });
});
