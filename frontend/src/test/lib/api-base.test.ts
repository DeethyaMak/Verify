import { resolveApiBase } from "@/lib/api-base";

describe("resolveApiBase", () => {
    it("uses the dev server's proxy path when no address is set", () => {
        expect(resolveApiBase(undefined)).toBe("/api");
        expect(resolveApiBase("")).toBe("/api");
        expect(resolveApiBase("   ")).toBe("/api");
    });

    it("uses the configured backend address", () => {
        expect(resolveApiBase("https://api.example.test")).toBe("https://api.example.test");
    });

    it("drops trailing slashes and surrounding spaces, so request paths don't double up", () => {
        expect(resolveApiBase(" https://api.example.test// ")).toBe("https://api.example.test");
    });

    it("accepts a different path on the same site", () => {
        expect(resolveApiBase("/backend/")).toBe("/backend");
    });
});
