import type { Config } from "jest";

const config: Config = {
  displayName: "rls",
  preset: "ts-jest",
  testEnvironment: "node",
  rootDir: ".",
  testMatch: ["<rootDir>/src/**/*.rls.integration.test.ts"],
  testTimeout: 60_000,
  maxWorkers: 1,
  globalSetup: "./src/test-support/setup/rlsGlobalSetup.ts",
  globalTeardown: "./src/test-support/setup/rlsGlobalTeardown.ts",
  transform: { "^.+\\.tsx?$": ["ts-jest", { tsconfig: "./tsconfig.test.json" }] },
};

export default config;
