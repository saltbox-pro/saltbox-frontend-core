/** @type {import('jest').Config} */
const config = {
  testEnvironment: "jsdom",
  testMatch: ["<rootDir>/src/**/*.test.ts?(x)"],
  testPathIgnorePatterns: ["/node_modules/", "/dist/"],
  transform: {
    "^.+\\.([jt]sx?|mjs)$": "babel-jest",
  },
  transformIgnorePatterns: ["/node_modules/(?!@saltbox/saltbox-frontend-common/)"],
  moduleNameMapper: {
    "^saltbox-core/(.*)$": "<rootDir>/src/$1",
    "^(antd|rc-drawer)/es/(.*)$": "$1/lib/$2",
    "\\.(css|scss)$": "identity-obj-proxy",
    "^lodash-es/(.*)$": "lodash/$1",
    "^lodash-es$": "lodash",
  },
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json"],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  coverageProvider: "v8",
  coverageDirectory: "coverage",
  // TODO: uncomment when / if the overall coverage become more than 50%-80%
  // collectCoverageFrom: [
  //   "src/**/*.{ts,tsx}",
  //   "!src/**/*.test.{ts,tsx}",
  //   "!src/**/*.d.ts",
  //   "!src/**/index.ts",
  // ],
  clearMocks: true,
};

module.exports = config;
