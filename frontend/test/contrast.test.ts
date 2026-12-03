/**
 * Contraste (WCAG 2.2, nível AA) das combinações de cores usadas na interface,
 * nos temas claro e escuro, lido direto de src/styles/tokens.css.
 * Texto: mínimo 4,5:1. Contornos, foco e partes de componentes: mínimo 3:1.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`Bloco ${selector} não encontrado`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]!] = m[2]!.toLowerCase();
  return out;
}

const light = tokens(':root');
const dark = { ...light, ...tokens("[data-theme='dark']") };

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** [cor do texto, cor do fundo] — texto comum (4,5:1). */
const TEXT_PAIRS: [string, string][] = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'surface-2'],
  ['text', 'surface-3'],
  ['text', 'primary-soft'],
  ['text', 'info-soft'],
  ['text', 'warning-soft'],
  ['text', 'danger-soft'],
  ['text', 'success-soft'],
  ['text-muted', 'bg'],
  ['text-muted', 'surface'],
  ['text-muted', 'surface-2'],
  ['link', 'bg'],
  ['link', 'surface'],
  ['link', 'surface-2'],
  ['link', 'info-soft'],
  ['on-primary', 'primary'],
  ['on-primary', 'primary-hover'],
  ['on-accent', 'accent'],
  ['on-accent', 'accent-hover'],
  ['on-danger', 'danger'],
  ['on-danger', 'danger-hover'],
  ['danger', 'surface'],
  ['danger', 'danger-soft'],
  ['warning-text', 'warning-soft'],
  ['success', 'surface'],
  ['success', 'success-soft'],
  ['info-text', 'surface'],
  ['info-text', 'info-soft'],
  ['pending-text', 'pending-soft'],
  ['pending-text', 'surface'],
  ['disabled-text', 'disabled-bg'],
  ['header-text', 'header-bg'],
  ['header-text', 'header-bg-2'],
  ['header-muted', 'header-bg'],
  ['header-muted', 'header-bg-2'],
];

/** Contornos de campos, foco e elementos gráficos (3:1). */
const UI_PAIRS: [string, string][] = [
  ['focus', 'bg'],
  ['focus', 'surface'],
  ['header-focus', 'header-bg'],
  ['header-focus', 'header-bg-2'],
  ['border-strong', 'surface'],
  ['border-strong', 'bg'],
  ['primary', 'surface'],
  ['primary', 'bg'],
  ['danger', 'danger-soft'],
  ['warning-border', 'warning-soft'],
  ['warning-border', 'surface'],
];

describe.each([
  ['claro', light],
  ['escuro', dark],
])('tema %s', (_name, theme) => {
  it.each(TEXT_PAIRS)('texto %s sobre %s tem contraste ≥ 4,5:1', (fg, bg) => {
    expect(theme[fg], `token --${fg}`).toBeDefined();
    expect(theme[bg], `token --${bg}`).toBeDefined();
    expect(contrast(theme[fg]!, theme[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(UI_PAIRS)('elemento %s sobre %s tem contraste ≥ 3:1', (fg, bg) => {
    expect(contrast(theme[fg]!, theme[bg]!)).toBeGreaterThanOrEqual(3);
  });
});

describe('cores fixas da marca', () => {
  it('texto escuro sobre o amarelo da marca e branco sobre o azul', () => {
    expect(contrast('#14263d', '#ffc83d')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ffffff', '#08366d')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ffffff', '#1556c7')).toBeGreaterThanOrEqual(4.5);
  });

  it('texto grande dourado sobre o azul da entrada tem ≥ 3:1', () => {
    expect(contrast('#ffc83d', '#1556c7')).toBeGreaterThanOrEqual(3);
  });
});
