/**
 * Pauta RR — regras de cálculo (módulo puro, sem dependências).
 *
 * Usado pelo servidor (validação e resultado definitivo) e pelo navegador
 * (prévia imediata enquanto a pessoa digita). Nada aqui acessa rede, disco
 * ou relógio: as mesmas entradas sempre produzem as mesmas saídas.
 *
 * IMPORTANTE: estes são CRITÉRIOS ILUSTRATIVOS DA DEMO. Não são regras
 * oficiais da Escola Técnica Rezende Rammel e precisam ser confirmados
 * com a escola antes de qualquer uso real.
 *
 * Representação: toda nota é guardada como número inteiro de DÉCIMOS
 * (7,5 → 75; 10,0 → 100; 0,0 → 0). Isso evita erros de ponto flutuante.
 * `null` significa nota ausente (campo em branco). Zero é nota válida.
 */

export interface GradeRules {
  /** Identificador da configuração. */
  readonly id: string;
  /** Rótulo exibido junto às explicações. */
  readonly label: string;
  /** Menor nota aceita, em unidades (0). */
  readonly gradeMin: number;
  /** Maior nota aceita, em unidades (10). */
  readonly gradeMax: number;
  /** Quantidade de períodos (bimestres) no ano. */
  readonly termCount: number;
  /** Peso de cada bimestre, na ordem. Pesos iguais = média simples. */
  readonly termWeights: readonly number[];
  /** Médias anuais exibidas abaixo deste valor geram "Revisar desempenho". */
  readonly reviewThreshold: number;
}

/**
 * Casas decimais aceitas e exibidas. Fixo nesta versão: as notas são
 * guardadas em décimos, então mudar isto exigiria mudar a representação.
 */
export const GRADE_DECIMALS = 1 as const;

export const DEMO_RULES: GradeRules = Object.freeze({
  id: 'demo-2026',
  label: 'Critérios ilustrativos da DEMO',
  gradeMin: 0,
  gradeMax: 10,
  termCount: 4,
  termWeights: Object.freeze([1, 1, 1, 1]),
  reviewThreshold: 6,
});

/* ------------------------------------------------------------------ */
/* Validação de entrada                                                */
/* ------------------------------------------------------------------ */

export type GradeParseErrorCode =
  | 'not_a_number'
  | 'negative'
  | 'out_of_range'
  | 'too_many_decimals'
  | 'incomplete';

export type GradeParseResult =
  | { ok: true; value: number | null }
  | { ok: false; code: GradeParseErrorCode; message: string };

const NUMBER_RE = /^(\d+)(?:[.,](\d+))?$/;
const MINUS_RE = /^[-−–—]/;

function rangeText(rules: GradeRules): string {
  return `de ${formatTenths(rules.gradeMin * 10)} a ${formatTenths(rules.gradeMax * 10)}`;
}

export function gradeErrorMessage(code: GradeParseErrorCode, rules: GradeRules = DEMO_RULES): string {
  switch (code) {
    case 'not_a_number':
      return `Use apenas números ${rangeText(rules)}, como 7,5. Para deixar em branco, apague o campo.`;
    case 'negative':
      return `A nota não pode ser negativa. Use valores ${rangeText(rules)}.`;
    case 'out_of_range':
      return `A nota máxima é ${formatTenths(rules.gradeMax * 10)}. Use valores ${rangeText(rules)}.`;
    case 'too_many_decimals':
      return 'Use no máximo uma casa decimal, como 7,5.';
    case 'incomplete':
      return 'Complete a nota com um número antes e depois da vírgula, como 7,0 ou 0,5.';
  }
}

function fail(code: GradeParseErrorCode, rules: GradeRules): GradeParseResult {
  return { ok: false, code, message: gradeErrorMessage(code, rules) };
}

/**
 * Converte o que a pessoa digitou em nota (décimos) ou `null` (em branco).
 *
 * Aceita vírgula ou ponto e até uma casa decimal significativa
 * ("7,50" é o mesmo valor que "7,5" e é aceito; "7,25" é recusado).
 * Nunca corrige silenciosamente: texto, valores fora da faixa e precisão
 * excessiva são recusados com uma mensagem explicativa.
 */
export function parseGradeInput(raw: unknown, rules: GradeRules = DEMO_RULES): GradeParseResult {
  if (raw === null || raw === undefined) return { ok: true, value: null };

  let text: string;
  if (typeof raw === 'string') {
    text = raw;
  } else if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return fail('not_a_number', rules);
    text = String(raw);
  } else {
    return fail('not_a_number', rules);
  }

  const s = text.trim();
  if (s === '') return { ok: true, value: null };

  if (MINUS_RE.test(s)) {
    return NUMBER_RE.test(s.slice(1).trim()) ? fail('negative', rules) : fail('not_a_number', rules);
  }
  if (/^[.,]\d+$/.test(s) || /^\d+[.,]$/.test(s)) return fail('incomplete', rules);

  const match = NUMBER_RE.exec(s);
  if (!match) return fail('not_a_number', rules);

  const intPart = match[1] ?? '0';
  const fracPart = (match[2] ?? '').replace(/0+$/, '');
  if (fracPart.length > GRADE_DECIMALS) return fail('too_many_decimals', rules);

  const intDigits = intPart.replace(/^0+(?=\d)/, '');
  if (intDigits.length > 3) return fail('out_of_range', rules);

  const tenths = Number(intDigits) * 10 + (fracPart ? Number(fracPart) : 0);
  if (tenths > rules.gradeMax * 10) return fail('out_of_range', rules);
  if (tenths < rules.gradeMin * 10) return fail('out_of_range', rules);

  return { ok: true, value: tenths };
}

/** 75 → "7,5"; 100 → "10,0"; 0 → "0,0"; null → "—". */
export function formatTenths(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  return `${sign}${Math.floor(abs / 10)},${abs % 10}`;
}

/* ------------------------------------------------------------------ */
/* Frações exatas (valores em décimos = num / den)                     */
/* ------------------------------------------------------------------ */

export interface Fraction {
  readonly num: number;
  readonly den: number;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

export function fraction(num: number, den = 1): Fraction {
  if (!Number.isInteger(num) || !Number.isInteger(den) || den === 0) {
    throw new RangeError('Fração inválida');
  }
  const sign = den < 0 ? -1 : 1;
  const g = gcd(num, den);
  return { num: (sign * num) / g, den: (sign * den) / g };
}

export function addFractions(a: Fraction, b: Fraction): Fraction {
  return fraction(a.num * b.den + b.num * a.den, a.den * b.den);
}

export function divideFraction(a: Fraction, divisor: number): Fraction {
  return fraction(a.num, a.den * divisor);
}

/**
 * Arredonda para décimos inteiros com "empate para cima"
 * (half-up): 72,5 décimos (7,25) → 73 (7,3); 72,4 → 72.
 * Feito só com inteiros, sem erro de ponto flutuante.
 */
export function roundHalfUp(f: Fraction): number {
  const { num, den } = fraction(f.num, f.den);
  if (num >= 0) return Math.floor((2 * num + den) / (2 * den));
  return -Math.floor((2 * -num + den - 1) / (2 * den)); // simétrico, não usado com notas
}

/**
 * Escreve o valor exato da fração em unidades, em pt-BR.
 * Ex.: {num: 291, den: 4} décimos → "7,275". Se a dízima não terminar
 * em `maxDecimals` casas, devolve uma aproximação com `exact: false`.
 */
export function fractionToDecimal(f: Fraction, maxDecimals = 6): { text: string; exact: boolean } {
  const { num, den } = fraction(f.num, f.den);
  const unitDen = den * 10; // décimos → unidades
  const negative = num < 0;
  let rest = Math.abs(num);
  const intPart = Math.floor(rest / unitDen);
  rest %= unitDen;
  let digits = '';
  for (let i = 0; i < maxDecimals && rest !== 0; i++) {
    rest *= 10;
    digits += String(Math.floor(rest / unitDen));
    rest %= unitDen;
  }
  const exact = rest === 0;
  if (digits === '') digits = '0';
  return { text: `${negative ? '-' : ''}${intPart},${digits}`, exact };
}

/* ------------------------------------------------------------------ */
/* Médias                                                              */
/* ------------------------------------------------------------------ */

export interface PendingAverage {
  status: 'pending';
  /** Bimestres sem nota (1 = 1º bimestre). */
  missingTerms: number[];
  filledCount: number;
}

export interface CompleteAverage {
  status: 'complete';
  /** Valor integral, sem arredondamento, em décimos. */
  exact: Fraction;
  /** Valor exibido (arredondado), em décimos. */
  display: number;
  /** Valor integral escrito em pt-BR (ex.: "7,275"). */
  exactText: string;
  /** Valor exibido em pt-BR (ex.: "7,3"). */
  displayText: string;
  /** Verdadeiro quando o valor exibido difere do integral. */
  isRounded: boolean;
}

export type DisciplineAverage =
  | PendingAverage
  | (CompleteAverage & {
      /** Média exibida abaixo do limite → "Revisar desempenho". */
      needsReview: boolean;
    });

export type OverallAverage =
  | { status: 'pending'; pendingCount: number; partCount: number }
  | CompleteAverage;

function completeFrom(exact: Fraction): CompleteAverage {
  const display = roundHalfUp(exact);
  const decimal = fractionToDecimal(exact);
  return {
    status: 'complete',
    exact,
    display,
    exactText: decimal.exact ? decimal.text : `≈${decimal.text}`,
    displayText: formatTenths(display),
    isRounded: !(exact.den === 1 && exact.num === display),
  };
}

export function reviewThresholdTenths(rules: GradeRules = DEMO_RULES): number {
  return Math.round(rules.reviewThreshold * 10);
}

/**
 * Média anual de uma disciplina: soma das notas dos bimestres dividida
 * pela soma dos pesos (pesos iguais → dividir por 4). Se faltar nota,
 * o resultado é "pendente" e informa quais bimestres faltam.
 */
export function computeDisciplineAverage(
  terms: readonly (number | null)[],
  rules: GradeRules = DEMO_RULES,
): DisciplineAverage {
  const missingTerms: number[] = [];
  let filledCount = 0;
  for (let i = 0; i < rules.termCount; i++) {
    const value = terms[i];
    if (value === null || value === undefined) missingTerms.push(i + 1);
    else filledCount++;
  }
  if (missingTerms.length > 0) return { status: 'pending', missingTerms, filledCount };

  let num = 0;
  let den = 0;
  for (let i = 0; i < rules.termCount; i++) {
    const weight = rules.termWeights[i] ?? 1;
    num += weight * (terms[i] as number);
    den += weight;
  }
  const base = completeFrom(fraction(num, den));
  return { ...base, needsReview: base.display < reviewThresholdTenths(rules) };
}

/**
 * Média geral anual do aluno: média simples das médias anuais de todas
 * as disciplinas, usando os valores integrais (sem arredondar antes).
 * Só existe quando todas as disciplinas estão completas.
 */
export function computeOverallAverage(parts: readonly DisciplineAverage[]): OverallAverage {
  const pendingCount = parts.filter((p) => p.status === 'pending').length;
  if (parts.length === 0 || pendingCount > 0) {
    return { status: 'pending', pendingCount, partCount: parts.length };
  }
  let sum = fraction(0, 1);
  for (const part of parts) {
    if (part.status === 'complete') sum = addFractions(sum, part.exact);
  }
  return completeFrom(divideFraction(sum, parts.length));
}

/* ------------------------------------------------------------------ */
/* Explicações em palavras simples                                     */
/* ------------------------------------------------------------------ */

function sameWeights(rules: GradeRules): boolean {
  return rules.termWeights.every((w) => w === rules.termWeights[0]);
}

/** "(6,0 + 7,0 + 8,0 + 9,0) ÷ 4 = 7,5" (com "→ 6,0" quando há arredondamento). */
export function describeDisciplineFormula(
  terms: readonly (number | null)[],
  average: DisciplineAverage,
  rules: GradeRules = DEMO_RULES,
): string {
  const parts = terms.slice(0, rules.termCount).map((t) => (t === null || t === undefined ? '?' : formatTenths(t)));
  if (average.status === 'pending') {
    return `(${parts.join(' + ')}) ÷ ${rules.termCount} = Pendente`;
  }
  const weightsSum = rules.termWeights.reduce((a, b) => a + b, 0);
  const sumText = sameWeights(rules)
    ? `(${parts.join(' + ')}) ÷ ${rules.termCount}`
    : `(${parts.map((p, i) => `${p} × ${rules.termWeights[i]}`).join(' + ')}) ÷ ${weightsSum}`;
  return average.isRounded
    ? `${sumText} = ${average.exactText} → ${average.displayText}`
    : `${sumText} = ${average.displayText}`;
}

/** "(7,5 + 7,275 + 8,0 + 9,1) ÷ 4 = 7,96875 → 8,0" usando valores integrais. */
export function describeOverallFormula(parts: readonly DisciplineAverage[], overall: OverallAverage): string {
  const texts = parts.map((p) => (p.status === 'complete' ? p.exactText : 'Pendente'));
  if (overall.status === 'pending') return `(${texts.join(' + ')}) ÷ ${parts.length} = Pendente`;
  const base = `(${texts.join(' + ')}) ÷ ${parts.length}`;
  return overall.isRounded ? `${base} = ${overall.exactText} → ${overall.displayText}` : `${base} = ${overall.displayText}`;
}

export interface RuleTexts {
  grades: string;
  disciplineAverage: string;
  pending: string;
  overall: string;
  rounding: string;
  review: string;
  reviewWhyDisplayed: string;
  notOfficial: string;
}

/** Textos das regras em linguagem simples, gerados a partir da configuração. */
export function ruleTexts(rules: GradeRules = DEMO_RULES): RuleTexts {
  const threshold = formatTenths(reviewThresholdTenths(rules));
  const equal = sameWeights(rules);
  return {
    grades: `As notas vão ${rangeText(rules)}, com até uma casa decimal. Pode usar vírgula ou ponto. Zero é uma nota válida; campo vazio quer dizer nota ainda não lançada.`,
    disciplineAverage: equal
      ? `A média anual de cada disciplina é a soma das notas dos ${rules.termCount} bimestres dividida por ${rules.termCount}. Todos os bimestres valem o mesmo.`
      : `A média anual de cada disciplina é a soma das notas multiplicadas pelos pesos (${rules.termWeights.join(', ')}), dividida pela soma dos pesos.`,
    pending: 'Se faltar alguma nota, a média aparece como "Pendente" e indicamos qual bimestre falta.',
    overall:
      'A média geral do aluno é a média simples das médias anuais de todas as disciplinas. Ela só aparece quando todas as disciplinas estão completas.',
    rounding:
      'Mostramos uma casa decimal. Quando a casa seguinte é 5 ou mais, arredondamos para cima (7,25 vira 7,3; 7,24 vira 7,2). Nas contas intermediárias usamos o valor completo, sem arredondar.',
    review: `Média anual abaixo de ${threshold} em uma disciplina gera o aviso "Revisar desempenho", mesmo que a média geral do aluno seja alta.`,
    reviewWhyDisplayed: `Para o aviso usamos a média exibida (já arredondada), para que o número na tela e o aviso sempre concordem. Exemplo: uma média de 5,95 aparece como 6,0 e não gera aviso.`,
    notOfficial:
      'O aviso é só um alerta para acompanhamento. Não é decisão de aprovação, reprovação, frequência ou recuperação.',
  };
}
