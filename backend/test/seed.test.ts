import { describe, expect, it } from 'vitest';
import { CLASSES, findStudentByName, gradeKey } from '../src/data/catalog.js';
import { buildClassSeed, seedGrades } from '../src/data/seed.js';
import { createSessionData } from '../src/domain/store.js';
import * as school from '../src/domain/school.js';

describe('base de demonstração determinística', () => {
  it('gera sempre os mesmos valores', () => {
    for (const cls of CLASSES) {
      expect([...buildClassSeed(cls)]).toEqual([...buildClassSeed(cls)]);
    }
  });

  it('tem 3 turmas, 20 alunos, 4 disciplinas e 4 bimestres por turma', () => {
    expect(CLASSES).toHaveLength(3);
    for (const cls of CLASSES) {
      expect(cls.students).toHaveLength(20);
      expect(cls.disciplines).toHaveLength(4);
      expect(cls.disciplines.map((d) => d.name).slice(0, 3)).toEqual(['Português', 'Matemática', 'Física']);
    }
    expect(seedGrades().size).toBe(3 * 20 * 4 * 4);
  });

  it('3º A tem só as duas pendências da história (Ana e Bruno, Matemática, 4º bimestre)', () => {
    const data = createSessionData(seedGrades());
    const groups = school.pendingGroups(data, CLASSES[0]!);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ disciplineId: 'mat', term: 4, missing: 2, filled: 18, total: 20 });
    expect(groups[0]!.students.map((s) => s.name)).toEqual(['Ana Martins', 'Bruno Lima']);
    const cls = CLASSES[0]!;
    const ana = findStudentByName(cls, 'Ana Martins');
    const bruno = findStudentByName(cls, 'Bruno Lima');
    const terms = (id: string) => [1, 2, 3, 4].map((t) => seedGrades().get(gradeKey(cls.id, 'mat', id, t)));
    expect(terms(ana.id)).toEqual([60, 70, 80, null]);
    expect(terms(bruno.id)).toEqual([50, 60, 50, null]);
  });

  it('3º A: o único caso de desempenho surge ao lançar a nota de Bruno', () => {
    const data = createSessionData(seedGrades());
    expect(school.classSummary(data, CLASSES[0]!).reviewCount).toBe(0);
  });

  it('2º B está completa e 1º A tem pendências em disciplinas diferentes', () => {
    const data = createSessionData(seedGrades());
    const b = school.classSummary(data, CLASSES[1]!);
    expect(b.status).toBe('ready');
    expect(b.pendingCount).toBe(0);
    expect(b.reviewCount).toBe(2);
    const a1 = school.classSummary(data, CLASSES[2]!);
    expect(a1.status).toBe('pending');
    expect(new Set(a1.pendingGroups.map((g) => g.disciplineId)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(a1.pendingGroups.map((g) => g.term)).size).toBeGreaterThanOrEqual(2);
  });

  it('a tela inicial começa pela 3º A: "Faltam 2 notas" em Matemática · 4º bimestre · 18 de 20', () => {
    const data = createSessionData(seedGrades());
    const ov = school.overview(data);
    expect(ov.nextAction.kind).toBe('resolve');
    if (ov.nextAction.kind !== 'resolve') return;
    expect(ov.nextAction.classId).toBe('3a-inf');
    expect(ov.nextAction.pendingCount).toBe(2);
    expect(ov.nextAction.groups[0]).toMatchObject({ disciplineName: 'Matemática', term: 4, filled: 18, total: 20 });
  });
});
