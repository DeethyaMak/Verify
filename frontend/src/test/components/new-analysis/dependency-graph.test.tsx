import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DependencyGraph } from "@/components/new-analysis/dependency-graph";
import { jumpToFile } from "@/lib/file-anchor";
import { edge, graphOf, node } from "../../fixtures/graph";

jest.mock("@/lib/file-anchor", () => ({ ...jest.requireActual("@/lib/file-anchor"), jumpToFile: jest.fn() }));

describe("DependencyGraph", () => {
    it("draws one labelled node per file and one arrow per import", () => {
        render(<DependencyGraph graph={graphOf(["src/a.py", "src/b.py"], [edge("src/a.py", "src/b.py", ["f"])])} />);

        expect(screen.getAllByTestId("graph-node").map((n) => n.getAttribute("data-path"))).toEqual(["src/a.py", "src/b.py"]);
        expect(screen.getAllByTestId("graph-edge")).toHaveLength(1);
        expect(screen.getByRole("group", { name: /Import graph/ })).toBeInTheDocument();
    });

    it("gives each node an accessible description with its issue counts and import counts", () => {
        const graph = graphOf(["a.py", "b.py", "c.py"], [edge("a.py", "b.py"), edge("c.py", "b.py")]);
        graph.nodes[1] = node("b.py", { error: 1, warning: 2 });
        render(<DependencyGraph graph={graph} />);

        expect(
            screen.getByRole("button", {
                name: "b.py: 1 error · 2 warnings. Imports 0, imported by 2. Activate to jump to its results.",
            })
        ).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /^a\.py: no issues\. Imports 1, imported by 0/ })).toBeInTheDocument();
    });

    it("outlines each file by its worst severity, and shows the counts as text too", () => {
        const graph = graphOf(["e.py", "w.py", "i.py", "ok.py"]);
        graph.nodes = [node("e.py", { error: 1, info: 3 }), node("w.py", { warning: 1 }), node("i.py", { info: 1 }), node("ok.py")];
        render(<DependencyGraph graph={graph} />);

        const outline = (path: string) => document.querySelector(`[data-path="${path}"] rect`)!;
        expect(outline("e.py")).toHaveClass("stroke-destructive");
        expect(outline("w.py")).toHaveClass("stroke-warning");
        expect(outline("i.py")).toHaveClass("stroke-brand");
        expect(outline("ok.py")).toHaveClass("stroke-line");
        expect(screen.getByText("1 error · 3 info")).toBeInTheDocument();
    });

    it("draws circular imports dashed and the rest solid", () => {
        const graph = graphOf(["a", "b", "c"], [edge("a", "b"), edge("b", "a"), edge("c", "a")], { cycles: [["a", "b"]] });
        render(<DependencyGraph graph={graph} />);

        const edges = screen.getAllByTestId("graph-edge");
        expect(edges.map((e) => e.getAttribute("data-cycle"))).toEqual(["true", "true", "false"]);
        expect(edges[0]).toHaveAttribute("stroke-dasharray");
        expect(edges[2]).not.toHaveAttribute("stroke-dasharray");
        expect(edges[0]).toHaveClass("stroke-destructive");
    });

    it("describes each arrow on hover with the imported names", () => {
        render(<DependencyGraph graph={graphOf(["a.py", "b.py"], [edge("a.py", "b.py", ["f", "g"])])} />);

        expect(screen.getByTestId("graph-edge")).toHaveTextContent("a.py imports b.py (f, g)");
    });

    it("jumps to a file's results when its node is clicked or activated from the keyboard", async () => {
        render(<DependencyGraph graph={graphOf(["a.py", "b.py"], [edge("a.py", "b.py")])} />);
        const [first, second] = screen.getAllByTestId("graph-node");

        await userEvent.click(first);
        fireEvent.keyDown(second, { key: "Enter" });
        fireEvent.keyDown(first, { key: " " });
        fireEvent.keyDown(first, { key: "a" });

        expect(jumpToFile).toHaveBeenCalledTimes(3);
        expect(jumpToFile).toHaveBeenNthCalledWith(1, "a.py");
        expect(jumpToFile).toHaveBeenNthCalledWith(2, "b.py");
        expect(jumpToFile).toHaveBeenNthCalledWith(3, "a.py");
    });

    it("makes every node reachable by keyboard and explains the colours in a legend", () => {
        render(<DependencyGraph graph={graphOf(["a.py", "b.py"], [edge("a.py", "b.py")])} />);

        screen.getAllByTestId("graph-node").forEach((n) => expect(n).toHaveAttribute("tabindex", "0"));
        expect(screen.getByRole("list", { name: "Graph legend" })).toHaveTextContent("Dashed red: circular import");
    });
});
