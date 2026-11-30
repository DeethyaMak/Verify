/**
 * The build-time backend address. Kept in its own file because Jest cannot parse `import.meta`;
 * tests use src/test/mocks/api-base-env.ts instead.
 */
export const configuredApiBase: string | undefined = import.meta.env.VITE_API_BASE;
