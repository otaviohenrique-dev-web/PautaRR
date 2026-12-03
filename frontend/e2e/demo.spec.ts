/**
 * História completa da demonstração (do login à impressão), com uma falha de
 * salvamento simulada e a nova tentativa, mais os cenários de apoio.
 */
import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { entrarNaDemonstracao, lancarNota, resolverPendencias, SALVO } from './helpers';

type PrintSpy = Window & { __impressoes?: number };

test('história completa: pendências, notas, erro ao salvar, fechamento, relatório e reinício', async ({ page, baseURL }, testInfo) => {
  await entrarNaDemonstracao(page);

  // 1. Início: próxima ação calculada a partir dos dados.
  const proxima = page.getByTestId('next-action');
  await expect(proxima.getByRole('heading', { name: 'Faltam 2 notas para fechar a turma 3º A' })).toBeVisible();
  await expect(page.getByTestId('next-action-detail')).toHaveText('Matemática · 4º bimestre · 18 de 20 notas lançadas');
  await expect(page.getByTestId('class-row-3a-inf')).toContainText('Faltam 2 notas');

  // 2. Um clique abre a grade filtrada nas duas pendências, com o contexto visível.
  await resolverPendencias(page);
  await expect(page.getByLabel('Turma', { exact: true })).toHaveValue('3a-inf');
  await expect(page.getByLabel('Disciplina', { exact: true })).toHaveValue('mat');
  await expect(page.getByLabel('Bimestre', { exact: true })).toHaveValue('4');
  await expect(page.getByRole('button', { name: 'Ver os 20 alunos' })).toBeVisible();
  const linhas = page.getByTestId('grade-table').locator('tbody tr');
  await expect(linhas).toHaveCount(2);
  const linhaAna = page.getByTestId('row-Ana Martins');
  for (const nota of ['6,0', '7,0', '8,0']) await expect(linhaAna).toContainText(nota);
  await expect(page.getByTestId('avg-Ana Martins')).toHaveText('Pendente');
  await expect(page.getByTestId('term-progress')).toHaveText('18 de 20 notas lançadas');

  // 3. Ana: prévia imediata; o primeiro envio falha e a nota continua no campo.
  let falhas = 0;
  await page.route('**/api/turmas/3a-inf/disciplinas/mat/notas/3a-inf-01/4', async (route) => {
    if (route.request().method() === 'PUT' && falhas === 0) {
      falhas++;
      await route.abort('failed');
      return;
    }
    await route.continue();
  });
  const ana = page.getByTestId('grade-input-Ana Martins');
  await ana.fill('9');
  await expect(page.getByTestId('avg-Ana Martins')).toHaveText('7,5');
  await expect(linhaAna).toContainText('prévia');
  await ana.press('Enter');
  const statusAna = page.getByTestId('grade-status-Ana Martins');
  await expect(statusAna).toContainText('Não foi possível salvar. Sua nota continua aqui.');
  await expect(statusAna).not.toContainText('Salvo às');
  await expect(ana).toHaveValue('9');
  // Enter levou o foco para o próximo aluno (fluxo só com teclado).
  await expect(page.getByTestId('grade-input-Bruno Lima')).toBeFocused();

  await statusAna.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(statusAna).toContainText(SALVO);
  expect(falhas).toBe(1);
  await expect(ana).toHaveValue('9,0');
  await expect(page.getByTestId('avg-Ana Martins')).toHaveText('7,5');
  await expect(linhaAna).not.toContainText('prévia');
  await expect(linhaAna).toContainText('Média completa');

  // "Como foi calculada?" mostra a conta e os critérios da DEMO.
  await linhaAna.getByRole('button', { name: /Como foi calculada\?/ }).click();
  const calculo = page.getByTestId('calc-dialog');
  await expect(calculo.getByTestId('calc-formula')).toHaveText('(6,0 + 7,0 + 8,0 + 9,0) ÷ 4 = 7,5');
  await expect(calculo).toContainText('Critérios ilustrativos da DEMO');
  await calculo.getByRole('button', { name: 'Fechar' }).click();
  await expect(calculo).toBeHidden();

  // 4. Bruno: nota baixa válida → média 5,0 com "Revisar desempenho" (não é pendência).
  await lancarNota(page, 'Bruno Lima', '4');
  await expect(page.getByTestId('grade-status-Bruno Lima')).toContainText(SALVO);
  await expect(page.getByTestId('avg-Bruno Lima')).toHaveText('5,0');
  const linhaBruno = page.getByTestId('row-Bruno Lima');
  await expect(linhaBruno).toContainText('Revisar desempenho');
  await expect(linhaBruno).toContainText('Média 5,0, abaixo de 6,0');
  await expect(linhaBruno).not.toContainText('Pendente');
  await linhaBruno.getByRole('button', { name: /Como foi calculada\?/ }).click();
  await expect(page.getByTestId('calc-formula')).toHaveText('(5,0 + 6,0 + 5,0 + 4,0) ÷ 4 = 5,0');
  await expect(page.getByTestId('calc-dialog')).toContainText('não é falta de nota');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('calc-dialog')).toBeHidden();

  // As duas linhas continuam na tela depois de salvar; a turma ficou completa.
  await expect(linhas).toHaveCount(2);
  await expect(page.getByTestId('term-progress')).toHaveText('20 de 20 notas lançadas');

  // 5. Fechamento: revisar o caso, registrar ciência e simular.
  await page.getByTestId('class-complete').getByRole('link', { name: /Ir para o fechamento da turma 3º A/ }).click();
  await expect(page).toHaveURL(/\/fechamento\?turma=3a-inf/);
  await expect(page.getByText('320 de 320 notas lançadas e confirmadas')).toBeVisible();
  const casos = page.getByTestId('review-cases');
  await expect(casos).toContainText('Bruno Lima — Matemática: média 5,0');
  await expect(casos).toContainText('(5,0 + 6,0 + 5,0 + 4,0) ÷ 4 = 5,0');
  const simular = page.getByTestId('simulate-button');
  await expect(simular).toBeDisabled();
  await page.getByLabel(/Estou ciente do caso/).check();
  await expect(simular).toBeEnabled();
  await simular.click();
  await expect(page.getByTestId('closing-result')).toContainText(/Fechamento simulado em \d{2}\/\d{2}\/\d{4} às \d{2}h\d{2}/);

  // Depois do fechamento, o servidor também recusa alterações.
  const bloqueio = await page.request.put('/api/turmas/3a-inf/disciplinas/mat/notas/3a-inf-01/4', {
    data: { value: '10' },
    headers: { Origin: baseURL ?? '' },
  });
  expect(bloqueio.status()).toBe(423);

  // 6. Relatório A4 com a marca da demonstração; imprimir chama a janela do navegador.
  await page.getByRole('link', { name: 'Abrir relatório para impressão' }).click();
  await expect(page).toHaveURL(/\/relatorios\/turma\/3a-inf$/);
  const folha = page.getByTestId('report-sheet');
  await expect(folha.locator('.report-stamp')).toHaveText('DEMONSTRAÇÃO — SEM VALIDADE ESCOLAR');
  await expect(page.getByTestId('report-table')).toContainText('5,0*');
  await expect(folha).toContainText('Fechamento simulado em');
  await page.evaluate(() => {
    const w = window as PrintSpy;
    w.__impressoes = 0;
    w.print = () => {
      w.__impressoes = (w.__impressoes ?? 0) + 1;
    };
  });
  await page.getByTestId('print-button').click();
  expect(await page.evaluate(() => (window as PrintSpy).__impressoes)).toBe(1);

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.app-header')).toBeHidden();
  await expect(page.locator('.report-toolbar')).toBeHidden();
  await expect(page.locator('.print-watermark')).toBeVisible();
  const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  expect(pdf.byteLength).toBeGreaterThan(10_000);
  writeFileSync(testInfo.outputPath('resumo-turma-3A.pdf'), pdf);
  await page.emulateMedia({ media: 'screen' });

  // Boletim individual (aberto pelo nome do aluno).
  await page.getByTestId('report-table').getByRole('link', { name: 'Bruno Lima' }).click();
  await expect(page).toHaveURL(/\/relatorios\/aluno\/3a-inf-03$/);
  await expect(page.getByTestId('boletim-table')).toContainText('Revisar desempenho');
  await expect(page.getByTestId('report-sheet')).toContainText('DEMONSTRAÇÃO — SEM VALIDADE ESCOLAR');
  await page.emulateMedia({ media: 'print' });
  writeFileSync(testInfo.outputPath('boletim-bruno.pdf'), await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }));
  await page.emulateMedia({ media: 'screen' });

  // 7. De volta ao Início: a turma aparece com "Fechamento simulado".
  await page.getByRole('link', { name: 'Início', exact: true }).click();
  const turma = page.getByTestId('class-row-3a-inf');
  await expect(turma).toContainText('Fechamento simulado');

  // Reabrir simulação: confirmação explica o efeito.
  await turma.getByRole('button', { name: 'Reabrir simulação' }).click();
  const reabrir = page.getByTestId('confirm-reopen');
  await expect(reabrir).toContainText('volta a aceitar alterações de notas');
  await reabrir.getByRole('button', { name: 'Sim, reabrir simulação' }).click();
  await expect(turma).toContainText('Pronta para fechar');

  // Reiniciar demonstração: confirmação e volta ao exemplo inicial.
  await page.getByRole('button', { name: 'Reiniciar demonstração', exact: true }).click();
  const reiniciar = page.getByTestId('confirm-reset');
  await expect(reiniciar).toContainText('desta sessão');
  await reiniciar.getByRole('button', { name: 'Sim, reiniciar demonstração' }).click();
  await expect(page.getByTestId('home-message')).toContainText('Demonstração reiniciada');
  await expect(page.getByRole('heading', { name: 'Faltam 2 notas para fechar a turma 3º A' })).toBeVisible();
});

test('nota inválida é recusada e há aviso antes de sair sem salvar', async ({ page }) => {
  await entrarNaDemonstracao(page);
  await resolverPendencias(page);
  const ana = page.getByTestId('grade-input-Ana Martins');
  await ana.fill('10,1');
  await ana.press('Enter');
  await expect(ana).toHaveAttribute('aria-invalid', 'true');
  await expect(ana).toBeFocused();
  await expect(ana).toHaveValue('10,1'); // não é corrigida em silêncio
  await expect(page.getByTestId('avg-Ana Martins')).toHaveText('Pendente');

  await page.getByRole('link', { name: 'Início', exact: true }).click();
  const aviso = page.getByTestId('unsaved-dialog');
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText('Ana Martins — 4º bimestre: 10,1');
  await aviso.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(page).toHaveURL(/\/lancar-notas/);

  await ana.fill('0');
  await ana.press('Enter');
  await expect(page.getByTestId('grade-status-Ana Martins')).toContainText(SALVO);
  await expect(page.getByTestId('avg-Ana Martins')).toHaveText('5,3');
  await page.getByRole('link', { name: 'Início', exact: true }).click();
  await expect(page).toHaveURL(/\/inicio$/);
});

test('correção mostra o valor anterior; desfazer e histórico da sessão', async ({ page }) => {
  await entrarNaDemonstracao(page);
  await resolverPendencias(page);
  await lancarNota(page, 'Ana Martins', '9');
  await expect(page.getByTestId('grade-status-Ana Martins')).toContainText(SALVO);
  await lancarNota(page, 'Ana Martins', '8.5');
  await expect(page.getByTestId('grade-before-Ana Martins')).toHaveText('Antes: 9,0');
  await expect(page.getByTestId('grade-input-Ana Martins')).toHaveValue('8,5');

  await expect(page.getByText('Vai desfazer: Ana Martins · Matemática (3º A) · 4º bim. — 8,5 volta para 9,0.')).toBeVisible();
  await page.getByTestId('undo-button').click();
  await expect(page.locator('.notice').filter({ hasText: 'Desfeito: Ana Martins · Matemática · 4º bimestre voltou para 9,0.' })).toBeVisible();
  await expect(page.getByTestId('grade-input-Ana Martins')).toHaveValue('9,0');
  await expect(page.getByTestId('avg-Ana Martins')).toHaveText('7,5');

  const historico = page.getByTestId('history-panel');
  await historico.locator('summary').click();
  await expect(historico).toContainText('Desfazer (voltou ao valor anterior)');
  await expect(historico).toContainText('Alteração desfeita');
  await expect(historico.locator('tbody tr')).toHaveCount(3);
});

test('sessão expirada: avisa, mantém o que foi digitado e leva a entrar de novo', async ({ page, context }) => {
  await entrarNaDemonstracao(page);
  await resolverPendencias(page);
  await context.clearCookies();
  await lancarNota(page, 'Ana Martins', '9');
  const aviso = page.getByTestId('session-expired');
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText('Sua sessão terminou');
  await aviso.getByRole('button', { name: 'Ver o que eu digitei' }).click();
  await expect(page.getByTestId('grade-input-Ana Martins')).toHaveValue('9');
  await expect(page.getByTestId('grade-status-Ana Martins')).toContainText('a sessão terminou');
  await page.getByRole('button', { name: 'Entrar novamente' }).click();
  await expect(page).toHaveURL(/\/entrar\?voltar=/);
});

test('cada visitante tem sua própria cópia dos dados', async ({ browser, baseURL }) => {
  const options = { baseURL, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport: { width: 1366, height: 768 } };
  const a = await browser.newContext(options);
  const b = await browser.newContext(options);
  try {
    const pa = await a.newPage();
    const pb = await b.newPage();
    await entrarNaDemonstracao(pa);
    await entrarNaDemonstracao(pb);
    await resolverPendencias(pa);
    await lancarNota(pa, 'Ana Martins', '9');
    await expect(pa.getByTestId('grade-status-Ana Martins')).toContainText(SALVO);

    await pb.reload();
    await expect(pb.getByRole('heading', { name: 'Faltam 2 notas para fechar a turma 3º A' })).toBeVisible();
    await pa.goto('/inicio');
    await expect(pa.getByRole('heading', { name: 'Falta 1 nota para fechar a turma 3º A' })).toBeVisible();
  } finally {
    await a.close();
    await b.close();
  }
});

test('sair encerra a sessão e protege as páginas internas', async ({ page }) => {
  await entrarNaDemonstracao(page);
  await page.getByRole('link', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.getByText('Você saiu.')).toBeVisible();
  await page.goto('/fechamento?turma=3a-inf');
  await expect(page).toHaveURL(/\/entrar\?voltar=%2Ffechamento/);
  const resposta = await page.request.get('/api/inicio');
  expect(resposta.status()).toBe(401);
});

test('tema escuro é escolhido e lembrado', async ({ page }) => {
  await entrarNaDemonstracao(page);
  await page.locator('#tema-topo').selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#tema-topo')).toHaveValue('dark');
});
