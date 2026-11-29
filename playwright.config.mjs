// npm test: abre o app de verdade no Chrome, em modo demonstração e sem Supabase, no celular, no tablet e no notebook.
// Usa o Chromium do Playwright (npx playwright install chromium) ou, se não tiver, o Chrome instalado.
import { defineConfig, chromium } from '@playwright/test';
import { existsSync } from 'node:fs';

const channel = existsSync(chromium.executablePath()) ? undefined : 'chrome';
export default defineConfig({
  testDir: 'tests',
  timeout: 90000,
  expect: { timeout: 10000 },
  workers: 2,
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results',
  webServer: { command: 'node tests/servidor.mjs', url: 'http://localhost:8155/', reuseExistingServer: true },
  use: { baseURL: 'http://localhost:8155', channel, serviceWorkers: 'block', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', screenshot: 'only-on-failure', reducedMotion: 'reduce' },
  projects: [
    { name: 'celular', use: { viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: 'tablet', use: { viewport: { width: 820, height: 1180 }, screen: { width: 820, height: 1180 }, hasTouch: true, isMobile: true } },
    { name: 'notebook', use: { viewport: { width: 1366, height: 768 }, screen: { width: 1366, height: 768 } } }
  ]
});
