import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:4181',
    launchOptions: { executablePath: process.env.CHROME || '/usr/bin/google-chrome' },
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'TEST_GUESTS=1 PORT=4181 DEMO=true npx tsx server.ts',
    port: 4181,
    timeout: 45000,
  },
})
