/**
 * Serviço da escola fictícia: lê e altera os dados DE UMA SESSÃO.
 * Todas as médias vêm do módulo puro compartilhado (shared/src/rules.ts);
 * aqui fica o resultado definitivo que o navegador exibe.
 */
import type {
  ClassStatus,
  ClassSummaryDTO,
  ClosingReviewDTO,
  GradeCellDTO,
  GradeGridDTO,
  GridRowDTO,
  HistoryDTO,
  HistoryEntryDTO,
  NextActionDTO,
  OverviewDTO,
  PendingGroupDTO,
  ReviewCaseDTO,
  SaveGradeResponseDTO,
  StudentAveragesDTO,
  StudentReportDTO,
  TermProgressDTO,
  UndoResponseDTO,
} from '../../../shared/src/api-types.js';
import {
  computeDisciplineAverage,
  computeOverallAverage,
  DEMO_RULES,
  describeDisciplineFormula,
  describeOverallFormula,
  parseGradeInput,
  type GradeRules,
} from '../../../shared/src/rules.js';
import {
  CLASSES,
  CURRENT_TERM,
  SCHOOL_YEAR,
  classInfo,
  findClass,
  findStudent,
  gradeKey,
  type CatalogClass,
} from '../data/catalog.js';
import { DomainError } from './errors.js';
import type { HistoryEntry, SessionData } from './store.js';

const rules: GradeRules = DEMO_RULES;
const TERMS = Array.from({ length: rules.termCount }, (_, i) => i + 1);

/* ---------------- Consultas básicas ---------------- */

export function requireClass(classId: string): CatalogClass {
  const cls = findClass(classId);
  if (!cls) throw new DomainError(404, 'class_not_found', 'Turma não encontrada.');
  return cls;
}

function requireDiscipline(cls: CatalogClass, disciplineId: string) {
  const disc = cls.disciplines.find((d) => d.id === disciplineId);
  if (!disc) throw new DomainError(404, 'discipline_not_found', 'Disciplina não encontrada nesta turma.');
  return disc;
}

function requireStudentInClass(cls: CatalogClass, studentId: string) {
  const student = cls.students.find((s) => s.id === studentId);
  if (!student) throw new DomainError(404, 'student_not_found', 'Aluno não encontrado nesta turma.');
  return student;
}

function parseTerm(term: string | number): number {
  const n = typeof term === 'number' ? term : Number(term);
  if (!Number.isInteger(n) || n < 1 || n > rules.termCount) {
    throw new DomainError(400, 'invalid_term', `Bimestre inválido. Use de 1 a ${rules.termCount}.`);
  }
  return n;
}

function valueOf(data: SessionData, key: string): number | null {
  const cell = data.grades.get(key);
  return cell ? cell.value : null;
}

function termsOf(data: SessionData, classId: string, disciplineId: string, studentId: string): (number | null)[] {
  return TERMS.map((t) => valueOf(data, gradeKey(classId, disciplineId, studentId, t)));
}

function cellDTO(data: SessionData, classId: string, disciplineId: string, studentId: string, term: number): GradeCellDTO {
  const key = gradeKey(classId, disciplineId, studentId, term);
  const cell = data.grades.get(key);
  return {
    term,
    value: cell?.value ?? null,
    version: cell?.version ?? 0,
    updatedAt: cell?.updatedAt ?? null,
    lastChange: data.lastChanges.get(key) ?? null,
  };
}

function rowDTO(data: SessionData, cls: CatalogClass, disciplineId: string, studentId: string): GridRowDTO {
  const student = requireStudentInClass(cls, studentId);
  const terms = termsOf(data, cls.id, disciplineId, studentId);
  return {
    student,
    grades: TERMS.map((t) => cellDTO(data, cls.id, disciplineId, studentId, t)),
    average: computeDisciplineAverage(terms, rules),
  };
}

function disciplineTermProgress(data: SessionData, cls: CatalogClass, disciplineId: string): TermProgressDTO[] {
  return TERMS.map((term) => {
    let filled = 0;
    for (const s of cls.students) if (valueOf(data, gradeKey(cls.id, disciplineId, s.id, term)) !== null) filled++;
    return { term, filled, total: cls.students.length };
  });
}

function classTermProgress(data: SessionData, cls: CatalogClass): TermProgressDTO[] {
  return TERMS.map((term) => {
    let filled = 0;
    let total = 0;
    for (const d of cls.disciplines) {
      for (const s of cls.students) {
        total++;
        if (valueOf(data, gradeKey(cls.id, d.id, s.id, term)) !== null) filled++;
      }
    }
    return { term, filled, total };
  });
}

export function pendingGroups(data: SessionData, cls: CatalogClass): PendingGroupDTO[] {
  const groups: PendingGroupDTO[] = [];
  for (const term of TERMS) {
    for (const d of cls.disciplines) {
      const missing = cls.students.filter((s) => valueOf(data, gradeKey(cls.id, d.id, s.id, term)) === null);
      if (missing.length > 0) {
        groups.push({
          disciplineId: d.id,
          disciplineName: d.name,
          term,
          missing: missing.length,
          filled: cls.students.length - missing.length,
          total: cls.students.length,
          students: missing.map(({ id, name, number }) => ({ id, name, number })),
        });
      }
    }
  }
  return groups;
}

function reviewCases(data: SessionData, cls: CatalogClass): ReviewCaseDTO[] {
  const cases: ReviewCaseDTO[] = [];
  for (const s of cls.students) {
    for (const d of cls.disciplines) {
      const terms = termsOf(data, cls.id, d.id, s.id);
      const average = computeDisciplineAverage(terms, rules);
      if (average.status === 'complete' && average.needsReview) {
        cases.push({ student: s, discipline: d, terms, average, formula: describeDisciplineFormula(terms, average, rules) });
      }
    }
  }
  return cases;
}

export function classStatus(data: SessionData, cls: CatalogClass): ClassStatus {
  if (data.closings.has(cls.id)) return 'closed';
  return pendingGroups(data, cls).length > 0 ? 'pending' : 'ready';
}

function countPending(groups: PendingGroupDTO[]): number {
  return groups.reduce((sum, g) => sum + g.missing, 0);
}

export function classSummary(data: SessionData, cls: CatalogClass): ClassSummaryDTO {
  const termProgress = classTermProgress(data, cls);
  const groups = pendingGroups(data, cls);
  const closing = data.closings.get(cls.id) ?? null;
  return {
    class: classInfo(cls),
    termProgress,
    filledGrades: termProgress.reduce((s, t) => s + t.filled, 0),
    totalGrades: termProgress.reduce((s, t) => s + t.total, 0),
    pendingCount: countPending(groups),
    pendingGroups: groups,
    reviewCount: reviewCases(data, cls).length,
    status: closing ? 'closed' : groups.length > 0 ? 'pending' : 'ready',
    closedAt: closing?.closedAt ?? null,
  };
}

/**
 * Próxima ação sugerida na tela inicial:
 * 1. Se a pessoa estava trabalhando em uma turma ainda aberta, continua nela
 *    (pendências restantes ou, se completa, o fechamento).
 * 2. Senão, a turma com MENOS notas faltando (a mais perto de fechar).
 * 3. Senão, a primeira turma pronta para o fechamento.
 */
function nextAction(data: SessionData, summaries: ClassSummaryDTO[]): NextActionDTO {
  const toAction = (s: ClassSummaryDTO): NextActionDTO =>
    s.pendingCount > 0
      ? { kind: 'resolve', classId: s.class.id, pendingCount: s.pendingCount, groups: s.pendingGroups }
      : { kind: 'close', classId: s.class.id, reviewCount: s.reviewCount };

  const focus = summaries.find((s) => s.class.id === data.lastActivityClassId && s.status !== 'closed');
  if (focus) return toAction(focus);

  const withPending = summaries
    .filter((s) => s.status === 'pending')
    .sort((a, b) => a.pendingCount - b.pendingCount);
  if (withPending[0]) return toAction(withPending[0]);

  const ready = summaries.find((s) => s.status === 'ready');
  if (ready) return toAction(ready);
  return { kind: 'done' };
}

export function overview(data: SessionData): OverviewDTO {
  const classes = CLASSES.map((cls) => classSummary(data, cls));
  return { year: SCHOOL_YEAR, currentTerm: CURRENT_TERM, classes, nextAction: nextAction(data, classes) };
}

export function gradeGrid(data: SessionData, classId: string, disciplineId: string): GradeGridDTO {
  const cls = requireClass(classId);
  const discipline = requireDiscipline(cls, disciplineId);
  const groups = pendingGroups(data, cls);
  const closing = data.closings.get(cls.id) ?? null;
  return {
    year: SCHOOL_YEAR,
    class: classInfo(cls),
    discipline,
    rows: cls.students.map((s) => rowDTO(data, cls, discipline.id, s.id)),
    termProgress: disciplineTermProgress(data, cls, discipline.id),
    classPendingCount: countPending(groups),
    classStatus: closing ? 'closed' : groups.length > 0 ? 'pending' : 'ready',
    closedAt: closing?.closedAt ?? null,
  };
}

/* ---------------- Histórico ---------------- */

function entryDTO(entry: HistoryEntry): HistoryEntryDTO {
  const cls = findClass(entry.classId);
  const disc = cls?.disciplines.find((d) => d.id === entry.disciplineId);
  const student = cls?.students.find((s) => s.id === entry.studentId);
  return {
    ...entry,
    classLabel: cls?.label ?? entry.classId,
    disciplineName: disc?.name ?? entry.disciplineId,
    studentName: student?.name ?? entry.studentId,
  };
}

function latestUndoable(data: SessionData): HistoryEntry | undefined {
  for (let i = data.history.length - 1; i >= 0; i--) {
    const entry = data.history[i];
    if (entry && entry.kind === 'edit' && !entry.undone) return entry;
  }
  return undefined;
}

export function history(data: SessionData): HistoryDTO {
  const undoable = latestUndoable(data);
  return {
    entries: data.history.slice(-200).reverse().map(entryDTO),
    undoable: undoable ? entryDTO(undoable) : null,
  };
}

function ensureOpen(data: SessionData, cls: CatalogClass): void {
  if (data.closings.has(cls.id)) {
    throw new DomainError(
      423,
      'class_closed',
      `A turma ${cls.label} está com fechamento simulado e não aceita alterações. Para corrigir uma nota, reabra a simulação na página Fechamento.`,
    );
  }
}

function writeGrade(
  data: SessionData,
  cls: CatalogClass,
  disciplineId: string,
  studentId: string,
  term: number,
  value: number | null,
  kind: HistoryEntry['kind'],
  undoOf: string | null,
): HistoryEntry {
  const key = gradeKey(cls.id, disciplineId, studentId, term);
  const cell = data.grades.get(key) ?? { value: null, version: 0, updatedAt: null };
  const at = new Date().toISOString();
  const before = cell.value;
  data.grades.set(key, { value, version: cell.version + 1, updatedAt: at });
  data.lastChanges.set(key, { before, after: value, at });
  data.historySeq += 1;
  const entry: HistoryEntry = {
    id: `h${data.historySeq}`,
    at,
    kind,
    classId: cls.id,
    disciplineId,
    studentId,
    term,
    before,
    after: value,
    undone: false,
    undoOf,
  };
  data.history.push(entry);
  if (data.history.length > 500) data.history.splice(0, data.history.length - 500);
  data.lastActivityClassId = cls.id;
  return entry;
}

/* ---------------- Alterações ---------------- */

export function saveGrade(
  data: SessionData,
  classId: string,
  disciplineId: string,
  studentId: string,
  termParam: string | number,
  rawValue: unknown,
): SaveGradeResponseDTO {
  const cls = requireClass(classId);
  requireDiscipline(cls, disciplineId);
  requireStudentInClass(cls, studentId);
  const term = parseTerm(termParam);
  ensureOpen(data, cls);

  if (typeof rawValue !== 'string' && typeof rawValue !== 'number' && rawValue !== null) {
    throw new DomainError(400, 'invalid_body', 'Envie a nota no campo "value", como texto (ex.: "7,5").');
  }
  const parsed = parseGradeInput(rawValue, rules);
  if (!parsed.ok) {
    throw new DomainError(422, 'invalid_grade', parsed.message, { reason: parsed.code });
  }

  const key = gradeKey(cls.id, disciplineId, studentId, term);
  const current = valueOf(data, key);
  const entry = current === parsed.value ? null : writeGrade(data, cls, disciplineId, studentId, term, parsed.value, 'edit', null);
  if (entry) data.lastActivityClassId = cls.id;

  const groups = pendingGroups(data, cls);
  return {
    row: rowDTO(data, cls, disciplineId, studentId),
    termProgress: disciplineTermProgress(data, cls, disciplineId),
    classPendingCount: countPending(groups),
    classStatus: groups.length > 0 ? 'pending' : 'ready',
    entry: entry ? entryDTO(entry) : null,
  };
}

export function undoLast(data: SessionData): UndoResponseDTO {
  const target = latestUndoable(data);
  if (!target) throw new DomainError(409, 'nothing_to_undo', 'Não há alteração desta sessão para desfazer.');
  const cls = requireClass(target.classId);
  ensureOpen(data, cls);

  target.undone = true;
  const entry = writeGrade(data, cls, target.disciplineId, target.studentId, target.term, target.before, 'undo', target.id);
  const groups = pendingGroups(data, cls);
  return {
    undone: entryDTO(target),
    entry: entryDTO(entry),
    row: rowDTO(data, cls, target.disciplineId, target.studentId),
    classId: cls.id,
    disciplineId: target.disciplineId,
    termProgress: disciplineTermProgress(data, cls, target.disciplineId),
    classPendingCount: countPending(groups),
    classStatus: groups.length > 0 ? 'pending' : 'ready',
    history: history(data),
  };
}

/* ---------------- Fechamento e relatórios ---------------- */

function studentAverages(data: SessionData, cls: CatalogClass): StudentAveragesDTO[] {
  return cls.students.map((student) => {
    const averages = cls.disciplines.map((d) => computeDisciplineAverage(termsOf(data, cls.id, d.id, student.id), rules));
    const overall = computeOverallAverage(averages);
    return {
      student,
      averages,
      overall,
      overallFormula: describeOverallFormula(averages, overall),
      reviewDisciplineIds: cls.disciplines
        .filter((_, i) => {
          const a = averages[i];
          return a?.status === 'complete' && a.needsReview;
        })
        .map((d) => d.id),
    };
  });
}

export function closingReview(data: SessionData, classId: string): ClosingReviewDTO {
  const cls = requireClass(classId);
  const groups = pendingGroups(data, cls);
  const progress = classTermProgress(data, cls);
  const closing = data.closings.get(cls.id) ?? null;
  return {
    year: SCHOOL_YEAR,
    class: classInfo(cls),
    status: closing ? 'closed' : groups.length > 0 ? 'pending' : 'ready',
    closing,
    filledGrades: progress.reduce((s, t) => s + t.filled, 0),
    totalGrades: progress.reduce((s, t) => s + t.total, 0),
    pendingCount: countPending(groups),
    pendingGroups: groups,
    students: studentAverages(data, cls),
    reviewCases: reviewCases(data, cls),
    generatedAt: new Date().toISOString(),
  };
}

export function closeClass(data: SessionData, classId: string, acknowledged: unknown): ClosingReviewDTO {
  const cls = requireClass(classId);
  if (data.closings.has(cls.id)) {
    throw new DomainError(409, 'already_closed', `A turma ${cls.label} já está com fechamento simulado.`);
  }
  const groups = pendingGroups(data, cls);
  if (groups.length > 0) {
    const missing = countPending(groups);
    throw new DomainError(
      409,
      'pending_grades',
      `Ainda ${missing === 1 ? 'falta 1 nota' : `faltam ${missing} notas`} para fechar a turma ${cls.label}.`,
      { pendingCount: missing, pendingGroups: groups },
    );
  }
  const cases = reviewCases(data, cls);
  if (cases.length > 0 && acknowledged !== true) {
    throw new DomainError(
      422,
      'acknowledgement_required',
      'Confirme que você está ciente dos casos de "Revisar desempenho" antes de simular o fechamento.',
      { reviewCount: cases.length },
    );
  }
  data.closings.set(cls.id, { closedAt: new Date().toISOString(), acknowledgedCases: cases.length });
  data.lastActivityClassId = cls.id;
  return closingReview(data, cls.id);
}

export function reopenClass(data: SessionData, classId: string): ClosingReviewDTO {
  const cls = requireClass(classId);
  if (!data.closings.has(cls.id)) {
    throw new DomainError(409, 'not_closed', `A turma ${cls.label} não está com fechamento simulado.`);
  }
  data.closings.delete(cls.id);
  data.lastActivityClassId = cls.id;
  return closingReview(data, cls.id);
}

export function studentReport(data: SessionData, studentId: string): StudentReportDTO {
  const found = findStudent(studentId);
  if (!found) throw new DomainError(404, 'student_not_found', 'Aluno não encontrado.');
  const { cls, student } = found;
  const disciplines = cls.disciplines.map((discipline) => {
    const terms = termsOf(data, cls.id, discipline.id, student.id);
    const average = computeDisciplineAverage(terms, rules);
    return { discipline, terms, average, formula: describeDisciplineFormula(terms, average, rules) };
  });
  const averages = disciplines.map((d) => d.average);
  const overall = computeOverallAverage(averages);
  const closing = data.closings.get(cls.id) ?? null;
  return {
    year: SCHOOL_YEAR,
    class: classInfo(cls),
    student,
    disciplines,
    overall,
    overallFormula: describeOverallFormula(averages, overall),
    classStatus: classStatus(data, cls),
    closing,
    generatedAt: new Date().toISOString(),
  };
}
