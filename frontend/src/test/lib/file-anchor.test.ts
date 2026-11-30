import { fileAnchorId, jumpToFile } from "@/lib/file-anchor";

afterEach(() => {
    document.body.innerHTML = "";
});

function addDetails(path: string, open = false) {
    const details = document.createElement("details");
    details.id = fileAnchorId(path);
    details.tabIndex = -1;
    details.open = open;
    document.body.appendChild(details);
    return details;
}

describe("file anchors", () => {
    it("makes a valid, stable id that survives slashes and odd characters", () => {
        expect(fileAnchorId("src/a b.py")).toBe("file-src%2Fa%20b.py");
        expect(fileAnchorId("src/a.py")).toBe(fileAnchorId("src/a.py"));
        expect(fileAnchorId("a/b.py")).not.toBe(fileAnchorId("a-b.py"));
    });

    it("opens a collapsed section, scrolls to it, and focuses it", () => {
        const details = addDetails("src/a.py");
        details.scrollIntoView = jest.fn();

        jumpToFile("src/a.py");

        expect(details.open).toBe(true);
        expect(details.scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
        expect(document.activeElement).toBe(details);
    });

    it("does nothing for a file that is not on the page", () => {
        expect(() => jumpToFile("missing.py")).not.toThrow();
    });

    it("works in environments without scrollIntoView", () => {
        const details = addDetails("a.py");
        (details as { scrollIntoView?: unknown }).scrollIntoView = undefined;

        expect(() => jumpToFile("a.py")).not.toThrow();
        expect(details.open).toBe(true);
    });
});
