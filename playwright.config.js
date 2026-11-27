const { defineConfig, devices } = require('@playwright/test');

// Optional: point the Chromium projects at an already-installed browser
// (useful where `npx playwright install` is not available).
//   PW_CHROMIUM_PATH=/path/to/chromium npm run e2e -- --project=chromium
const chromiumLaunch = process.env.PW_CHROMIUM_PATH
    ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } }
    : {};

module.exports = defineConfig({
    testDir: './tests/e2e',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 1 : undefined,
    reporter: 'html',
    use: {
        baseURL: 'http://localhost:3000',
        trace: 'on-first-retry',
        screenshot: 'only-on-failure'
    },
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'], ...chromiumLaunch }
        },
        {
            name: 'firefox',
            use: { ...devices['Desktop Firefox'] }
        },
        {
            name: 'webkit',
            use: { ...devices['Desktop Safari'] }
        },
        {
            name: 'Mobile Chrome',
            use: { ...devices['Pixel 5'], ...chromiumLaunch }
        }
    ],
    webServer: {
        command: 'npx serve . -l 3000',
        url: 'http://localhost:3000',
        reuseExistingServer: !process.env.CI,
        timeout: 120000
    }
});
