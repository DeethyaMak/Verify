import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";

import { DocumentPicker } from "@/components/documents/document-picker";
import { ReferenceCard } from "@/components/documents/reference-card";
import * as api from "@/lib/api";
import { doc } from "@/test/fixtures/documents";
import { signedIn, signedOut, WithAuth } from "@/test/helpers/auth";

jest.mock("@/lib/api");
const mocked = jest.mocked(api);

function Harness({ initial = [], onChange, card = false }: { initial?: string[]; onChange?: (ids: string[]) => void; card?: boolean }) {
    const [selected, setSelected] = useState<string[]>(initial);
    const change = (ids: string[]) => {
        setSelected(ids);
        onChange?.(ids);
    };
    return card ? <ReferenceCard selected={selected} onChange={change} /> : <DocumentPicker selected={selected} onChange={change} />;
}

function renderPicker(auth = signedIn(), props: Parameters<typeof Harness>[0] = {}) {
    return render(
        <MemoryRouter>
            <WithAuth value={auth}>
                <Harness {...props} />
            </WithAuth>
        </MemoryRouter>
    );
}

const THREE = [doc({ id: "d1", name: "Standards" }), doc({ id: "d2", name: "Rubric", kind: "rubric" }), doc({ id: "d3", name: "Notes", kind: "reference" })];

beforeEach(() => {
    jest.resetAllMocks();
    mocked.listDocuments.mockResolvedValue(THREE);
});

describe("DocumentPicker", () => {
    it("offers a guest a way to sign in, and loads nothing", () => {
        renderPicker(signedOut());

        expect(screen.getByTestId("document-picker-sign-in")).toHaveTextContent("Sign in");
        expect(mocked.listDocuments).not.toHaveBeenCalled();
    });

    it("shows nothing when sign-in is not set up", () => {
        const { container } = renderPicker(signedOut({ configured: false }));

        expect(container).toBeEmptyDOMElement();
    });

    it("points to the Documentation page when the user has no documents", async () => {
        mocked.listDocuments.mockResolvedValue([]);
        renderPicker();

        expect(await screen.findByTestId("document-picker-empty")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /Add your standards or rubric/ })).toHaveAttribute("href", "/documentation");
    });

    it("starts with nothing chosen, which means a normal analysis", async () => {
        renderPicker();

        expect(await screen.findByLabelText(/Standards/)).not.toBeChecked();
        expect(screen.getByRole("status")).toHaveTextContent("None chosen: your code is analyzed as usual.");
    });

    it("reports the choice as ids, in the order picked, and can undo it", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        renderPicker(signedIn(), { onChange });

        await user.click(await screen.findByLabelText(/Rubric/));
        await user.click(screen.getByLabelText(/Standards/));
        expect(onChange).toHaveBeenLastCalledWith(["d2", "d1"]);
        expect(screen.getByRole("status")).toHaveTextContent("judged against these 2 documents");
        await user.click(screen.getByLabelText(/Rubric/));

        expect(onChange).toHaveBeenLastCalledWith(["d1"]);
        expect(screen.getByRole("status")).toHaveTextContent("judged against this document");
    });

    it("stops at the limit and says so, but still lets one be unchecked", async () => {
        const user = userEvent.setup();
        const many = Array.from({ length: 6 }, (_, index) => doc({ id: `m${index}`, name: `Doc ${index}` }));
        mocked.listDocuments.mockResolvedValue(many);
        renderPicker(signedIn(), { initial: ["m0", "m1", "m2", "m3", "m4"] });

        expect(await screen.findByLabelText(/Doc 5/)).toBeDisabled();
        expect(screen.getByLabelText(/Doc 0/)).toBeEnabled();
        expect(screen.getByRole("status")).toHaveTextContent("up to 5");
        await user.click(screen.getByLabelText(/Doc 0/));
        expect(screen.getByLabelText(/Doc 5/)).toBeEnabled();
    });

    it("drops a chosen document that no longer exists", async () => {
        const onChange = jest.fn();
        renderPicker(signedIn(), { initial: ["d1", "gone"], onChange });

        await waitFor(() => expect(onChange).toHaveBeenCalledWith(["d1"]));
    });

    it("says when the documents could not be loaded, and can try again", async () => {
        const user = userEvent.setup();
        mocked.listDocuments.mockRejectedValueOnce(new Error("down")).mockResolvedValue(THREE);
        renderPicker();

        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your documents");
        await user.click(screen.getByRole("button", { name: "Try again" }));

        expect(await screen.findByLabelText(/Standards/)).toBeInTheDocument();
    });
});

describe("ReferenceCard", () => {
    it("is a titled, optional card with a link to manage documents", async () => {
        renderPicker(signedIn(), { card: true });

        expect(await screen.findByRole("heading", { name: "Your documents" })).toBeInTheDocument();
        expect(screen.getByText("Optional")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Manage documents" })).toHaveAttribute("href", "/documentation");
    });

    it("is left out entirely when documents cannot be used", () => {
        renderPicker(signedOut({ configured: false }), { card: true });

        expect(screen.queryByTestId("reference-card")).not.toBeInTheDocument();
    });
});
