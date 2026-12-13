const getJestMappersFromTSConfig = require("tsconfig-paths-jest-mapper");
const moduleNameMapper = getJestMappersFromTSConfig();

/** @type {import('jest').Config} */
const config = {
  testEnvironment: "jsdom",
  testMatch: ["<rootDir>/src/**/*.test.ts?(x)"],
  transform: {
    "^.+\\.[tj]sx?$": "babel-jest",
  },
  // Frontend Common ships ES modules only. Keep other packages on Jest's CJS path.
  transformIgnorePatterns: ["/node_modules/(?!@saltbox/saltbox-frontend-common/)"],
  moduleNameMapper: {
    ...moduleNameMapper,
    "^@babel/runtime/helpers/esm/(.*)$": "@babel/runtime/helpers/$1",
    "^(antd|rc-drawer)/es/(.*)$": "$1/lib/$2",
    "\\.(css|scss)$": "identity-obj-proxy",
    "^lodash-es/(.*)$": "<rootDir>/node_modules/lodash/$1",
    "lodash-es": "lodash",
  },
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json"],
  collectCoverage: true,
  coverageProvider: "v8",
  coverageDirectory: "coverage",
  // TODO: uncomment when / if the overall coverage become more than 50%-80%
  // collectCoverageFrom: [
  //   "src/**/*.{ts,tsx}",
  //   "!src/**/*.test.{ts,tsx}",
  //   "!src/**/*.d.ts",
  //   "!src/**/index.ts",
  // ],
  testPathIgnorePatterns: ["/node_modules/", "/dist/"],
  clearMocks: true,
};

module.exports = config;
