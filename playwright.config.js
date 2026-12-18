import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.js',
  timeout: 240000,
  workers: 1,
  use: {
    channel: 'chrome',
    viewport: { width: 1440, height: 810 },
    baseURL: 'http://localhost:4188',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    // Compila siempre antes de probar: si no, se revisaría una versión vieja sin darse cuenta.
    command: 'npx vite build --outDir .prueba --emptyOutDir && npx vite preview --outDir .prueba --port 4188 --strictPort',
    timeout: 180000,
    url: 'http://localhost:4188',
    reuseExistingServer: false,
  },
})
