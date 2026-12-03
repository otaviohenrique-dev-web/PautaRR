/**
 * Base determinística de notas para 2026 (dados fictícios).
 *
 * - 3º A (Informática): só duas notas em branco — Ana Martins e Bruno Lima,
 *   Matemática, 4º bimestre (a história da demonstração).
 * - 2º B (Eletrotécnica): turma completa, pronta para o fechamento simulado.
 * - 1º A (Mecânica): pendências em disciplinas e bimestres diferentes.
 *
 * As notas "comuns" vêm de um gerador pseudoaleatório com semente fixa:
 * toda execução produz exatamente os mesmos valores.
 */
import { computeDisciplineAverage, DEMO_RULES } from '../../../shared/src/rules.js';
import { CLASSES, findStudentByName, gradeKey, type CatalogClass } from './catalog.js';

/** Notas em décimos (7,5 → 75) ou null (em branco). */
export type GradeTerms = (number | null)[];

interface Override {
  student: string;
  discipline: string;
  terms: GradeTerms;
  note: string;
}

/** Casos escritos à mão para contar a história e exercitar as regras. */
export const SEED_OVERRIDES: Readonly<Record<string, readonly Override[]>> = Object.freeze({
  '3a-inf': [
    { student: 'Ana Martins', discipline: 'mat', terms: [60, 70, 80, null], note: 'pendência: ao lançar 9,0, a média vira 7,5' },
    { student: 'Bruno Lima', discipline: 'mat', terms: [50, 60, 50, null], note: 'pendência: ao lançar 4,0, a média vira 5,0 (revisar)' },
    { student: 'Bruno Lima', discipline: 'por', terms: [78, 82, 75, 80], note: 'média geral alta apesar do aviso' },
    { student: 'Bruno Lima', discipline: 'fis', terms: [70, 72, 68, 74], note: '' },
    { student: 'Bruno Lima', discipline: 'prw', terms: [90, 94, 88, 92], note: '' },
  ],
  '2b-ele': [
    { student: 'Pedro Henrique Costa', discipline: 'cel', terms: [55, 60, 50, 55], note: 'média 5,5 → revisar desempenho' },
    { student: 'Sofia Almeida', discipline: 'fis', terms: [60, 50, 65, 55], note: '5,75 exibida como 5,8 → revisar' },
    { student: 'Igor Santana', discipline: 'mat', terms: [60, 59, 60, 59], note: '5,95 exibida como 6,0 → sem aviso' },
    { student: 'Laura Fonseca', discipline: 'mat', terms: [72, 73, 72, 73], note: '7,25 exibida como 7,3 (empate para cima)' },
  ],
  '1a-mec': [
    { student: 'Letícia Brito', discipline: 'dtc', terms: [0, 70, 75, 80], note: 'zero é nota válida → média 5,6' },
    { student: 'Bernardo Farias', discipline: 'por', terms: [72, 68, 75, null], note: 'pendência' },
    { student: 'Giovana Leite', discipline: 'por', terms: [80, 85, 78, null], note: 'pendência' },
    { student: 'Nicole Peixoto', discipline: 'por', terms: [65, 70, 72, null], note: 'pendência' },
    { student: 'Kauã Oliveira', discipline: 'fis', terms: [68, null, 74, 70], note: 'pendência em bimestre anterior' },
    { student: 'Emanuel Torres', discipline: 'dtc', terms: [82, 79, 85, null], note: 'pendência' },
    { student: 'Renan Figueiredo', discipline: 'dtc', terms: [70, 66, 73, null], note: 'pendência' },
  ],
});

function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gera quatro notas "comuns": média exibida de pelo menos 6,2 e nenhuma
 * nota abaixo de 4,0 — assim só os casos escritos à mão geram avisos.
 */
function generateTerms(random: () => number): GradeTerms {
  for (;;) {
    const base = 66 + Math.floor(random() * 27); // 6,6 a 9,2
    const terms: number[] = [];
    for (let t = 0; t < DEMO_RULES.termCount; t++) {
      const noise = Math.round((random() * 2 - 1) * 9);
      terms.push(Math.max(40, Math.min(100, base + noise)));
    }
    const avg = computeDisciplineAverage(terms);
    if (avg.status === 'complete' && avg.display >= 62) return terms;
  }
}

export function buildClassSeed(cls: CatalogClass): Map<string, number | null> {
  const random = mulberry32(hashSeed(`pauta-rr-2026:${cls.id}`));
  const grades = new Map<string, number | null>();
  for (const student of cls.students) {
    for (const disc of cls.disciplines) {
      const terms = generateTerms(random);
      terms.forEach((value, i) => grades.set(gradeKey(cls.id, disc.id, student.id, i + 1), value));
    }
  }
  for (const override of SEED_OVERRIDES[cls.id] ?? []) {
    const student = findStudentByName(cls, override.student);
    if (!cls.disciplines.some((d) => d.id === override.discipline)) {
      throw new Error(`Disciplina ${override.discipline} não existe em ${cls.id}`);
    }
    override.terms.forEach((value, i) =>
      grades.set(gradeKey(cls.id, override.discipline, student.id, i + 1), value),
    );
  }
  return grades;
}

let cachedSeed: ReadonlyMap<string, number | null> | null = null;

/** Notas iniciais de todas as turmas (imutável; cada sessão recebe uma cópia). */
export function seedGrades(): ReadonlyMap<string, number | null> {
  if (!cachedSeed) {
    const all = new Map<string, number | null>();
    for (const cls of CLASSES) {
      for (const [key, value] of buildClassSeed(cls)) all.set(key, value);
    }
    cachedSeed = all;
  }
  return cachedSeed;
}
