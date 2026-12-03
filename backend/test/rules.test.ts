import { describe, expect, it } from 'vitest';
import {
  computeDisciplineAverage,
  computeOverallAverage,
  DEMO_RULES,
  describeDisciplineFormula,
  describeOverallFormula,
  formatTenths,
  fraction,
  fractionToDecimal,
  parseGradeInput,
  roundHalfUp,
  ruleTexts,
  type GradeRules,
} from '../../shared/src/rules.js';

function ok(raw: unknown) {
  const r = parseGradeInput(raw);
  if (!r.ok) throw new Error(`esperava aceitar ${String(raw)}: ${r.message}`);
  return r.value;
}

function err(raw: unknown) {
  const r = parseGradeInput(raw);
  if (r.ok) throw new Error(`esperava recusar ${String(raw)}`);
  return r.code;
}

describe('parseGradeInput — entrada de notas', () => {
  it('aceita zero como nota válida (não é ausência)', () => {
    expect(ok('0')).toBe(0);
    expect(ok('0,0')).toBe(0);
    expect(ok('0.0')).toBe(0);
  });

  it('campo vazio (ou só espaços) é nota ausente', () => {
    expect(ok('')).toBeNull();
    expect(ok('   ')).toBeNull();
    expect(ok(null)).toBeNull();
  });

  it('aceita 10 e 10,0, mas recusa 10,1 (fora da faixa)', () => {
    expect(ok('10')).toBe(100);
    expect(ok('10,0')).toBe(100);
    expect(ok('10.0')).toBe(100);
    expect(err('10,1')).toBe('out_of_range');
    expect(err('10.5')).toBe('out_of_range');
    expect(err('11')).toBe('out_of_range');
    expect(err('100')).toBe('out_of_range');
    expect(err('99999')).toBe('out_of_range');
  });

  it('recusa negativos', () => {
    expect(err('-1')).toBe('negative');
    expect(err('-0,5')).toBe('negative');
    expect(err('−2')).toBe('negative'); // sinal de menos tipográfico
    expect(err(-3)).toBe('negative');
  });

  it('aceita vírgula ou ponto como separador decimal', () => {
    expect(ok('7,5')).toBe(75);
    expect(ok('7.5')).toBe(75);
    expect(ok(' 9,0 ')).toBe(90);
    expect(ok('07,5')).toBe(75);
    expect(ok(7.5)).toBe(75);
  });

  it('recusa precisão excessiva sem corrigir silenciosamente', () => {
    expect(err('7,25')).toBe('too_many_decimals');
    expect(err('7.55')).toBe('too_many_decimals');
    expect(err('9,999')).toBe('too_many_decimals');
    // Zeros à direita não mudam o valor: 7,50 é exatamente 7,5.
    expect(ok('7,50')).toBe(75);
    expect(ok('8,00')).toBe(80);
  });

  it('recusa texto e formatos incompletos com mensagem explicativa', () => {
    expect(err('abc')).toBe('not_a_number');
    expect(err('7a')).toBe('not_a_number');
    expect(err('7,5,0')).toBe('not_a_number');
    expect(err('1e1')).toBe('not_a_number');
    expect(err('+7')).toBe('not_a_number');
    expect(err('7 5')).toBe('not_a_number');
    expect(err({})).toBe('not_a_number');
    expect(err(Number.NaN)).toBe('not_a_number');
    expect(err('7,')).toBe('incomplete');
    expect(err(',5')).toBe('incomplete');
    const r = parseGradeInput('abc');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/números/);
  });
});

describe('formatação pt-BR', () => {
  it('exibe uma casa decimal com vírgula', () => {
    expect(formatTenths(75)).toBe('7,5');
    expect(formatTenths(100)).toBe('10,0');
    expect(formatTenths(0)).toBe('0,0');
    expect(formatTenths(null)).toBe('—');
  });

  it('escreve o valor integral exato', () => {
    expect(fractionToDecimal(fraction(291, 4)).text).toBe('7,275');
    expect(fractionToDecimal(fraction(75, 1)).text).toBe('7,5');
    expect(fractionToDecimal(fraction(100, 1)).text).toBe('10,0');
    const third = fractionToDecimal(fraction(200, 3));
    expect(third.exact).toBe(false);
  });
});

describe('arredondamento (uma casa, empate para cima)', () => {
  it('arredonda 7,25 para 7,3 e 7,24 para 7,2', () => {
    expect(roundHalfUp(fraction(725, 10))).toBe(73); // 72,5 décimos
    expect(roundHalfUp(fraction(724, 10))).toBe(72);
    expect(roundHalfUp(fraction(7275, 100))).toBe(73);
  });

  it('não sofre com erro de ponto flutuante (5,95 → 6,0)', () => {
    const avg = computeDisciplineAverage([60, 59, 60, 59]);
    expect(avg.status).toBe('complete');
    if (avg.status !== 'complete') return;
    expect(avg.exactText).toBe('5,95');
    expect(avg.displayText).toBe('6,0');
    expect(avg.isRounded).toBe(true);
    // A sinalização usa a média EXIBIDA: 6,0 não gera aviso.
    expect(avg.needsReview).toBe(false);
  });

  it('5,925 é exibida como 5,9 e gera aviso', () => {
    const avg = computeDisciplineAverage([59, 59, 59, 60]); // 23,7 / 4 = 5,925
    expect(avg.status === 'complete' && avg.displayText).toBe('5,9');
    expect(avg.status === 'complete' && avg.needsReview).toBe(true);
  });
});

describe('média anual da disciplina', () => {
  it('média incompleta fica "Pendente" e identifica o bimestre', () => {
    const avg = computeDisciplineAverage([60, 70, 80, null]);
    expect(avg).toEqual({ status: 'pending', missingTerms: [4], filledCount: 3 });
    const two = computeDisciplineAverage([null, 70, null, 80]);
    expect(two.status === 'pending' && two.missingTerms).toEqual([1, 3]);
  });

  it('zero conta como nota (não como ausência)', () => {
    const avg = computeDisciplineAverage([0, 70, 75, 80]);
    expect(avg.status).toBe('complete');
    expect(avg.status === 'complete' && avg.displayText).toBe('5,6'); // 5,625 → 5,6
  });

  it('história — Ana Martins: (6,0 + 7,0 + 8,0 + 9,0) ÷ 4 = 7,5', () => {
    const before = computeDisciplineAverage([60, 70, 80, null]);
    expect(before.status).toBe('pending');
    const terms = [60, 70, 80, 90];
    const avg = computeDisciplineAverage(terms);
    expect(avg.status === 'complete' && avg.displayText).toBe('7,5');
    expect(avg.status === 'complete' && avg.needsReview).toBe(false);
    expect(describeDisciplineFormula(terms, avg)).toBe('(6,0 + 7,0 + 8,0 + 9,0) ÷ 4 = 7,5');
  });

  it('história — Bruno Lima: 5,0, 6,0, 5,0 e 4,0 → 5,0 com "Revisar desempenho"', () => {
    const terms = [50, 60, 50, 40];
    const avg = computeDisciplineAverage(terms);
    expect(avg.status === 'complete' && avg.displayText).toBe('5,0');
    expect(avg.status === 'complete' && avg.needsReview).toBe(true);
    expect(describeDisciplineFormula(terms, avg)).toBe('(5,0 + 6,0 + 5,0 + 4,0) ÷ 4 = 5,0');
  });

  it('mostra o arredondamento na fórmula quando há', () => {
    const terms = [72, 73, 72, 73];
    const avg = computeDisciplineAverage(terms);
    expect(describeDisciplineFormula(terms, avg)).toBe('(7,2 + 7,3 + 7,2 + 7,3) ÷ 4 = 7,25 → 7,3');
  });

  it('respeita pesos configurados (configuração testável)', () => {
    const weighted: GradeRules = { ...DEMO_RULES, termWeights: [1, 1, 1, 2] };
    const avg = computeDisciplineAverage([60, 60, 60, 90], weighted); // (6+6+6+18)/5 = 7,2
    expect(avg.status === 'complete' && avg.displayText).toBe('7,2');
    const stricter: GradeRules = { ...DEMO_RULES, reviewThreshold: 7 };
    const flagged = computeDisciplineAverage([65, 65, 65, 65], stricter);
    expect(flagged.status === 'complete' && flagged.needsReview).toBe(true);
  });
});

describe('média geral anual', () => {
  it('só existe quando todas as disciplinas estão completas', () => {
    const parts = [computeDisciplineAverage([60, 70, 80, null]), computeDisciplineAverage([80, 80, 80, 80])];
    const overall = computeOverallAverage(parts);
    expect(overall).toEqual({ status: 'pending', pendingCount: 1, partCount: 2 });
    expect(describeOverallFormula(parts, overall)).toContain('Pendente');
  });

  it('usa os valores integrais das disciplinas (sem arredondar antes)', () => {
    // 7,275 (exibida 7,3) + 7,5 + 8,0 + 9,1 → 31,875 / 4 = 7,96875 → 8,0
    const parts = [
      computeDisciplineAverage([72, 73, 72, 74]), // 29,1/4 = 7,275
      computeDisciplineAverage([75, 75, 75, 75]),
      computeDisciplineAverage([80, 80, 80, 80]),
      computeDisciplineAverage([91, 91, 91, 91]),
    ];
    const overall = computeOverallAverage(parts);
    expect(overall.status).toBe('complete');
    if (overall.status !== 'complete') return;
    expect(overall.exactText).toBe('7,96875');
    expect(overall.displayText).toBe('8,0');
    expect(describeOverallFormula(parts, overall)).toBe('(7,275 + 7,5 + 8,0 + 9,1) ÷ 4 = 7,96875 → 8,0');
  });

  it('arredondar as parcelas antes daria outro resultado (prova da regra)', () => {
    // Parcelas integrais 6,15 (exibida 6,2) e 6,05 (exibida 6,1).
    // Regra correta: (6,15 + 6,05) ÷ 2 = 6,1 → 6,1.
    // Se arredondasse antes: (6,2 + 6,1) ÷ 2 = 6,15 → 6,2 (errado).
    const parts = [computeDisciplineAverage([61, 62, 61, 62]), computeDisciplineAverage([60, 61, 60, 61])];
    const overall = computeOverallAverage(parts);
    expect(overall.status === 'complete' && overall.displayText).toBe('6,1');
  });

  it('história — Bruno: média geral alta não remove o aviso de Matemática', () => {
    const mat = computeDisciplineAverage([50, 60, 50, 40]);
    const por = computeDisciplineAverage([78, 82, 75, 80]);
    const fis = computeDisciplineAverage([70, 72, 68, 74]);
    const prw = computeDisciplineAverage([90, 94, 88, 92]);
    const overall = computeOverallAverage([mat, por, fis, prw]);
    expect(overall.status === 'complete' && overall.display).toBeGreaterThanOrEqual(70);
    expect(mat.status === 'complete' && mat.needsReview).toBe(true);
  });
});

describe('textos das regras', () => {
  it('derivam da configuração', () => {
    const texts = ruleTexts({ ...DEMO_RULES, reviewThreshold: 7 });
    expect(texts.review).toContain('7,0');
    expect(ruleTexts().review).toContain('6,0');
    expect(ruleTexts().notOfficial).toMatch(/Não é decisão/);
  });
});
