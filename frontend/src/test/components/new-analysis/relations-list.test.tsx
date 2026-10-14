import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RelationsList } from "@/components/new-analysis/relations-list";
import { jumpToFile } from "@/lib/file-anchor";
import { edge, graphOf } from "../../fixtures/graph";

jest.mock("@/lib/file-anchor", () => ({ ...jest.requireActual("@/lib/file-anchor"), jumpToFile: jest.fn() }));

describe("RelationsList", () => {
    it("lists who imports whom, with the imported names", () => {
        render(<RelationsList graph={graphOf(["a.py", "b.py"], [edge("a.py", "b.py", ["f", "g"])])} />);

        const items = within(screen.getByRole("list", { name: "Imports between files" })).getAllByRole("listitem");
        expect(items).toHaveLength(1);
        expect(items[0]).toHaveTextContent("a.py imports b.py (f, g)");
    });

    it("flags only the imports that are part of a cycle", () => {
        render(
            <RelationsList
                graph={graphOf(["a", "b", "c"], [edge("a", "b"), edge("b", "a"), edge("c", "a")], { cycles: [["a", "b"]] })}
            />
        );

        const [ab, ba, ca] = screen.getAllByTestId("relation");
        expect(ab).toHaveTextContent("circular");
        expect(ba).toHaveTextContent("circular");
        expect(ca).not.toHaveTextContent("circular");
    });

    it("says so when no files import each other", () => {
        render(<RelationsList graph={graphOf(["a.py", "b.py"])} />);

        expect(screen.getByText("No imports between the uploaded files.")).toBeInTheDocument();
    });

    it("reports imports of files that were not uploaded", () => {
        render(<RelationsList graph={graphOf(["a.ts"], [], { unresolved: { "a.ts": ["./gone", "./missing"] } })} />);

        expect(screen.getByTestId("relations-unresolved")).toHaveTextContent("a.ts → ./gone, ./missing");
    });

    it("links every file name to its results", async () => {
        render(<RelationsList graph={graphOf(["a.py", "b.py"], [edge("a.py", "b.py")])} />);

        await userEvent.click(screen.getByRole("button", { name: "b.py" }));

        expect(jumpToFile).toHaveBeenCalledWith("b.py");
    });
});
