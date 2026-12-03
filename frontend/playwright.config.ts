/**
 * Teste de ponta a ponta: sobe o backend já compilado (que serve o build do
 * frontend) numa porta própria e percorre a demonstração como uma pessoa faria.
 *
 * Antes de rodar: npm run build (na raiz do projeto).
 * Navegador: no Windows usa o Microsoft Edge instalado (canal "msedge"); em
 * outros sistemas, defina PW_CHANNEL=chrome ou rode "npx playwright install chromium".
 */
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 4310);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const channel = process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined);

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: BASE_URL,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    viewport: { width: 1366, height: 768 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...(channel ? { channel } : {}),
  },
  projects: [
    { name: 'desktop', testIgnore: /mobile\.spec\.ts/ },
    {
      name: 'celular',
      testMatch: /mobile\.spec\.ts/,
      use: { ...devices['Pixel 5'], viewport: { width: 360, height: 780 }, ...(channel ? { channel } : {}) },
    },
  ],
  webServer: {
    command: 'node ../backend/dist/backend/src/server.js',
    url: `${BASE_URL}/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: {
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: String(PORT),
      DEMO_MODE: 'true',
      SESSION_SECRET: 'e2e-segredo-somente-para-testes-locais-0123456789',
      PUBLIC_ORIGIN: BASE_URL,
      LOG_REQUESTS: 'false',
    },
  },
});
