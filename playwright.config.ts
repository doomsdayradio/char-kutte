import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.KUTTE_TEST_URL ?? "http://127.0.0.1:3217";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  expect: { timeout: 30000 },
  use: {
    baseURL,
    ...devices["Desktop Chrome"],
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run dev -- --hostname 127.0.0.1 --port ${new URL(baseURL).port}`,
    url: `${baseURL}/editor`,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
