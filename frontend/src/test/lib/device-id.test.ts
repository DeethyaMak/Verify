import { getDeviceId } from "@/lib/device-id";

describe("getDeviceId", () => {
    afterEach(() => {
        localStorage.clear();
    });

    it("given no stored device id, when called, then it generates and persists one", () => {
        const id = getDeviceId();

        expect(id).toMatch(/^[0-9a-f-]{36}$/i);
        expect(localStorage.getItem("verify:device-id")).toBe(id);
    });

    it("given a previously stored device id, when called again, then it returns the same id", () => {
        const first = getDeviceId();

        const second = getDeviceId();

        expect(second).toBe(first);
    });

    it("given localStorage throws, when called, then it still returns a usable id instead of throwing", () => {
        const spy = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("storage disabled");
        });

        expect(() => getDeviceId()).not.toThrow();
        expect(getDeviceId()).toMatch(/^[0-9a-f-]{36}$/i);

        spy.mockRestore();
    });
});
