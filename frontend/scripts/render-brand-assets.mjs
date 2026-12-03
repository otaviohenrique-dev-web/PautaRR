/**
 * Gera os PNGs da identidade a partir dos SVGs em public/:
 *   favicon-32.png, apple-touch-icon.png (180), icon-192.png, icon-512.png e
 *   og-image.png (1200×630, cartão de compartilhamento).
 *
 * Uso: npm run brand:png   (no Windows usa o Microsoft Edge instalado;
 * em outros sistemas, defina PW_CHANNEL=chrome ou instale o Chromium do Playwright).
 * Opcional: BRAND_PREVIEW_DIR=<pasta> grava também prévias em 16 px para conferência.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const pub = path.join(root, 'public');
const read = (rel) => readFileSync(path.join(pub, rel), 'utf8');
const svgUri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

const fontFile = path.join(
  root,
  'node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2',
);
const fontUri = `data:font/woff2;base64,${readFileSync(fontFile).toString('base64')}`;

const favicon = svgUri(read('favicon.svg'));
const symbolDark = svgUri(read('brand/pauta-rr-simbolo-escuro.svg'));
const pattern = svgUri(read('brand/fundo-escolar.svg'));

const NAVY = '#08366D';

function iconHtml(size) {
  const symbol = Math.round(size * 0.74);
  return `<!doctype html><html><body style="margin:0">
    <div style="width:${size}px;height:${size}px;background:${NAVY};display:grid;place-items:center">
      <img src="${symbolDark}" width="${symbol}" height="${symbol}" alt="">
    </div></body></html>`;
}

const ogHtml = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  @font-face { font-family: 'Atkinson Hyperlegible Next'; src: url(${fontUri}) format('woff2'); font-weight: 200 800; }
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1200px; height: 630px; overflow: hidden; color: #fff;
    font-family: 'Atkinson Hyperlegible Next', sans-serif;
    background-color: ${NAVY};
    background-image: url(${pattern}), radial-gradient(120% 140% at 0% 0%, #1556C7 0%, #0B4596 45%, ${NAVY} 100%);
    background-size: 360px 360px, cover;
  }
  .wrap { position: absolute; inset: 0; padding: 72px 96px; display: flex; align-items: center; gap: 64px; }
  .mark { flex: 0 0 auto; width: 260px; height: 260px; border-radius: 48px; display: grid; place-items: center;
    background: rgba(255,255,255,0.08); border: 2px solid rgba(255,255,255,0.2); }
  .mark img { width: 212px; height: 212px; }
  h1 { font-size: 112px; font-weight: 800; letter-spacing: -0.02em; line-height: 1; }
  .desc { margin-top: 14px; font-size: 44px; font-weight: 600; color: #CFE0FF; }
  .rule { width: 128px; height: 8px; margin: 34px 0 28px; border-radius: 8px; background: #FFC83D; }
  .school { font-size: 34px; line-height: 1.3; }
  .school strong { color: #FFC83D; font-weight: 800; }
  .badge { display: inline-block; margin-top: 24px; padding: 6px 18px; border: 2px solid rgba(255,200,61,0.85);
    border-radius: 999px; font-size: 24px; font-weight: 700; background: rgba(255,255,255,0.08); }
</style></head><body>
  <div class="wrap">
    <div class="mark"><img src="${symbolDark}" alt=""></div>
    <div>
      <h1>Pauta RR</h1>
      <p class="desc">Notas e fechamento escolar</p>
      <div class="rule"></div>
      <p class="school">Demonstração para a<br><strong>Escola Técnica Rezende Rammel</strong></p>
      <p class="badge">Demonstração • Dados fictícios</p>
    </div>
  </div>
</body></html>`;

const channel = process.env.PW_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : undefined);
const browser = await chromium.launch({ channel });
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function render(html, width, height, file, transparent = false) {
  await page.setViewportSize({ width, height });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null : img.decode())));
  });
  const png = await page.screenshot({ type: 'png', omitBackground: transparent, clip: { x: 0, y: 0, width, height } });
  writeFileSync(file, png);
  console.log(`✓ ${path.relative(root, file)} (${width}×${height})`);
}

const faviconHtml = (size) =>
  `<!doctype html><html><body style="margin:0;background:transparent"><img src="${favicon}" width="${size}" height="${size}" style="display:block" alt=""></body></html>`;

try {
  await render(faviconHtml(32), 32, 32, path.join(pub, 'favicon-32.png'), true);
  await render(iconHtml(180), 180, 180, path.join(pub, 'apple-touch-icon.png'));
  await render(iconHtml(192), 192, 192, path.join(pub, 'icon-192.png'));
  await render(iconHtml(512), 512, 512, path.join(pub, 'icon-512.png'));
  await render(ogHtml, 1200, 630, path.join(pub, 'og-image.png'));

  const previewDir = process.env.BRAND_PREVIEW_DIR;
  if (previewDir) {
    mkdirSync(previewDir, { recursive: true });
    const px16 = path.join(previewDir, 'favicon-16.png');
    await render(faviconHtml(16), 16, 16, px16, true);
    // Prévia ampliada dos pixels reais (16 e 32 px vistos em 8× e 4×) para conferir a leitura.
    const png16 = `data:image/png;base64,${readFileSync(px16).toString('base64')}`;
    const png32 = `data:image/png;base64,${readFileSync(path.join(pub, 'favicon-32.png')).toString('base64')}`;
    const zoom = `<!doctype html><html><body style="margin:0;background:#fff;display:flex;align-items:center;gap:16px;padding:16px">
      <img src="${png16}" style="width:128px;height:128px;image-rendering:pixelated" alt="">
      <img src="${png32}" style="width:128px;height:128px;image-rendering:pixelated" alt="">
      <img src="${png16}" width="16" height="16" alt=""><img src="${png32}" width="32" height="32" alt=""></body></html>`;
    await render(zoom, 380, 160, path.join(previewDir, 'favicon-zoom.png'));
  }
} finally {
  await browser.close();
}
