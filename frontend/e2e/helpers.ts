import { expect, type Page } from '@playwright/test';

/** Entra pela tela de login usando o acesso rápido da conta pública de demonstração. */
export async function entrarNaDemonstracao(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page).toHaveURL(/\/entrar/);
  await expect(page.getByText('Demonstração • Dados fictícios').first()).toBeVisible();
  await page.getByRole('button', { name: 'Entrar na demonstração' }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}

/** Abre a grade a partir da ação principal da tela inicial. */
export async function resolverPendencias(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Resolver 2 pendências' }).click();
  await expect(page).toHaveURL(/\/lancar-notas\?turma=3a-inf&disciplina=mat&bimestre=4&filtro=pendentes/);
  await expect(page.getByTestId('grade-input-Ana Martins')).toBeVisible();
}

/** Digita a nota no campo do aluno e salva com Enter. */
export async function lancarNota(page: Page, aluno: string, nota: string): Promise<void> {
  const campo = page.getByTestId(`grade-input-${aluno}`);
  await campo.fill(nota);
  await campo.press('Enter');
}

export const SALVO = /Salvo às \d{2}h\d{2}/;

/** A página não deve rolar para os lados (só o conteúdo interno de tabelas pode). */
export async function semRolagemLateral(page: Page): Promise<void> {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  expect(scroll, 'largura do documento').toBeLessThanOrEqual(width);
}
