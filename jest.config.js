export default {
    testEnvironment: 'jsdom',
    testMatch: ['**/tests/**/*.test.js'],
    // Source files are native ES modules; run them as-is (see the `test` script).
    transform: {},
    collectCoverageFrom: ['js/**/*.js', '!js/main.js', '!js/theme-init.js'],
    coverageDirectory: 'coverage',
    coverageReporters: ['text', 'lcov', 'html'],
    setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],
    verbose: true,
    testTimeout: 10000
};
