/** Celular (360 px) e zoom de 200% numa tela 1366×768 (683 px de largura útil). */
import { expect, test } from '@playwright/test';
import { entrarNaDemonstracao, lancarNota, resolverPendencias, SALVO, semRolagemLateral } from './helpers';

test('celular 360 px: cartões, campo grande e menu sempre visível', async ({ page }) => {
  await entrarNaDemonstracao(page);
  await expect(page.getByTestId('classes-cards')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).toBeVisible();
  await semRolagemLateral(page);

  await resolverPendencias(page);
  await expect(page.getByTestId('grade-cards')).toBeVisible();
  const ana = page.getByTestId('grade-input-Ana Martins');
  await expect(ana).toHaveAttribute('inputmode', 'decimal');
  const caixa = await ana.boundingBox();
  expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(44);
  await lancarNota(page, 'Ana Martins', '9');
  await expect(page.getByTestId('grade-status-Ana Martins')).toContainText(SALVO);
  await expect(page.getByTestId('avg-Ana Martins')).toHaveText('7,5');
  await semRolagemLateral(page);

  await page.getByRole('link', { name: 'Fechamento', exact: true }).click();
  await expect(page).toHaveURL(/\/fechamento/);
  await semRolagemLateral(page);
});

test('zoom de 200% (683 px): telas sem rolagem lateral', async ({ page }) => {
  await page.setViewportSize({ width: 683, height: 384 });
  await entrarNaDemonstracao(page);
  await semRolagemLateral(page);
  for (const rota of ['/lancar-notas?turma=1a-mec&disciplina=por&bimestre=4', '/fechamento?turma=2b-ele', '/ajuda', '/relatorios/turma/2b-ele']) {
    await page.goto(rota);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await semRolagemLateral(page);
  }
});
