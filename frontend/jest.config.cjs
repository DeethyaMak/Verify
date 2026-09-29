/** @type {import('jest').Config} */
module.exports = {
    preset: "ts-jest",
    testEnvironment: "jsdom",
    rootDir: ".",
    setupFilesAfterEnv: ["<rootDir>/src/test/setupTests.ts"],
    moduleNameMapper: {
        "^@/(.*)$": "<rootDir>/src/$1",
        "\\.(css|less|scss)$": "identity-obj-proxy",
        "^@monaco-editor/react$": "<rootDir>/src/test/mocks/monaco-editor-react.tsx",
    },
    transform: {
        "^.+\\.tsx?$": [
            "ts-jest",
            {
                tsconfig: "<rootDir>/tsconfig.jest.json",
            },
        ],
    },
    testMatch: ["<rootDir>/src/test/**/*.test.{ts,tsx}"],
};
