import { render, screen } from "@testing-library/react";
import { RelationsPanel } from "@/components/new-analysis/relations-panel";
import { edge, graphOf } from "../../fixtures/graph";

describe("RelationsPanel", () => {
    it("renders nothing without a graph, or when the files neither import each other nor anything missing", () => {
        expect(render(<RelationsPanel graph={null} />).container).toBeEmptyDOMElement();
        expect(render(<RelationsPanel graph={undefined} />).container).toBeEmptyDOMElement();
        expect(render(<RelationsPanel graph={graphOf(["a.py", "b.py"])} />).container).toBeEmptyDOMElement();
    });

    it("shows the graph and the list when files import each other", () => {
        render(<RelationsPanel graph={graphOf(["a.py", "b.py"], [edge("a.py", "b.py")])} />);

        expect(screen.getByTestId("relations-panel")).toHaveTextContent("1 import between files");
        expect(screen.getByTestId("dependency-graph")).toBeInTheDocument();
        expect(screen.getByRole("list", { name: "Imports between files" })).toBeInTheDocument();
    });

    it("counts circular groups in the heading", () => {
        const graph = graphOf(["a", "b"], [edge("a", "b"), edge("b", "a")], { cycles: [["a", "b"]] });
        render(<RelationsPanel graph={graph} />);

        expect(screen.getByTestId("relations-panel")).toHaveTextContent("2 imports between files · 1 circular group");
    });

    it("still reports missing imports when there is no graph to draw", () => {
        render(<RelationsPanel graph={graphOf(["a.ts"], [], { unresolved: { "a.ts": ["./gone"] } })} />);

        expect(screen.queryByTestId("dependency-graph")).not.toBeInTheDocument();
        expect(screen.getByTestId("relations-unresolved")).toHaveTextContent("./gone");
    });
});
