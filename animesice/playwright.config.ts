import { defineConfig, devices } from "@playwright/test";

const appPort = process.env.E2E_APP_PORT || "3000";
const backendPort = process.env.MOCK_BACKEND_PORT || "3001";
const localBaseUrl = `http://localhost:${appPort}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // CI já usa retries (navegação SPA ocasionalmente disputa com animações; o retry cobre).
  retries: process.env.CI ? 2 : 1,
  workers: Number(process.env.PLAYWRIGHT_WORKERS || 2),
  reporter: "html",
  use: {
    baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL || localBaseUrl,
    trace: "on-first-retry",
    // Respeitar prefers-reduced-motion mantém os testes estáveis; a abertura
    // e as transições de página mantêm seus caminhos reduzidos.
    contextOptions: {
      reducedMotion: "reduce",
    },
  },
  projects: [
    {
      name: "fast",
      grepInvert: /@full|@media|@visual/,
      testIgnore: [
        "**/crystal-video-sources.spec.ts",
        "**/episode-watch-controls.spec.ts",
        "**/episode-stream-endpoint.spec.ts",
        "**/episode-stream-source-selection.spec.ts",
        "**/gacha-box-reveal.spec.ts",
        "**/gacha-foil-gems.spec.ts",
        "**/zz-capture.spec.ts",
      ],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "full",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 5"] },
    },
  ],
  webServer: {
    // Start the mock backend, build the RustJX release bundle/binary, and serve on appPort.
    command: `MOCK_BACKEND_PORT=${backendPort} E2E_APP_PORT=${appPort} sh e2e/start-test-server.sh`,
    url: localBaseUrl,
    reuseExistingServer: !process.env.CI,
    timeout: 240 * 1000,
  },
});
