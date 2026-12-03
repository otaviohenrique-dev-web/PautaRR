/**
 * Contrato JSON da API do Pauta RR (/api), compartilhado entre servidor e
 * navegador. Notas são inteiros em décimos (7,5 → 75) ou `null` (em branco).
 * Documentação completa: docs/API.md.
 */
import type { DisciplineAverage, GradeRules, OverallAverage } from './rules.js';

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/* ---------------- Autenticação e configuração ---------------- */

export interface UserDTO {
  name: string;
  email: string;
  role: 'direcao-demo';
}

export interface SessionDTO {
  user: UserDTO;
  /** Momento em que a sessão expira se não houver uso (ISO 8601). */
  idleExpiresAt: string;
  /** Limite absoluto da sessão (ISO 8601). */
  expiresAt: string;
  idleMinutes: number;
}

export interface PublicConfigDTO {
  demoMode: boolean;
  /** Conta pública de exemplo. Só existe quando demoMode = true. */
  demoAccount: { email: string; password: string } | null;
  productName: string;
  schoolName: string;
  year: number;
  currentTerm: number;
  rules: GradeRules;
  sessionIdleMinutes: number;
}

/* ---------------- Cadastro ilustrativo ---------------- */

export interface DisciplineDTO {
  id: string;
  name: string;
  teacher: string;
  technical: boolean;
}

export interface StudentDTO {
  id: string;
  /** Número na chamada (ordem alfabética). */
  number: number;
  name: string;
}

export interface ClassInfoDTO {
  id: string;
  /** Ex.: "3º A". */
  label: string;
  /** Ex.: "Técnico em Informática". */
  course: string;
  /** Ex.: "Informática". */
  courseShort: string;
  disciplines: DisciplineDTO[];
  studentCount: number;
}

export type ClassStatus = 'pending' | 'ready' | 'closed';

export interface TermProgressDTO {
  term: number;
  filled: number;
  total: number;
}

export interface PendingGroupDTO {
  disciplineId: string;
  disciplineName: string;
  term: number;
  missing: number;
  filled: number;
  total: number;
  students: Pick<StudentDTO, 'id' | 'name' | 'number'>[];
}

export interface ClassSummaryDTO {
  class: ClassInfoDTO;
  /** Progresso por bimestre, somando todas as disciplinas. */
  termProgress: TermProgressDTO[];
  filledGrades: number;
  totalGrades: number;
  pendingCount: number;
  pendingGroups: PendingGroupDTO[];
  /** Casos "Revisar desempenho" entre as médias já completas. */
  reviewCount: number;
  status: ClassStatus;
  closedAt: string | null;
}

export type NextActionDTO =
  | { kind: 'resolve'; classId: string; pendingCount: number; groups: PendingGroupDTO[] }
  | { kind: 'close'; classId: string; reviewCount: number }
  | { kind: 'done' };

export interface OverviewDTO {
  year: number;
  currentTerm: number;
  classes: ClassSummaryDTO[];
  nextAction: NextActionDTO;
}

/* ---------------- Lançamento de notas ---------------- */

export interface GradeCellDTO {
  term: number;
  value: number | null;
  /** Incrementa a cada alteração confirmada. */
  version: number;
  updatedAt: string | null;
  /** Última alteração feita nesta sessão (para consultar o valor anterior). */
  lastChange: { before: number | null; after: number | null; at: string } | null;
}

export interface GridRowDTO {
  student: StudentDTO;
  grades: GradeCellDTO[];
  average: DisciplineAverage;
}

export interface GradeGridDTO {
  year: number;
  class: ClassInfoDTO;
  discipline: DisciplineDTO;
  rows: GridRowDTO[];
  /** Progresso desta disciplina em cada bimestre. */
  termProgress: TermProgressDTO[];
  classPendingCount: number;
  classStatus: ClassStatus;
  closedAt: string | null;
}

export interface SaveGradeRequestDTO {
  /** Exatamente o que foi digitado ("9", "9,0", "9.0" ou "" para apagar). */
  value: string;
}

export interface HistoryEntryDTO {
  id: string;
  at: string;
  kind: 'edit' | 'undo';
  classId: string;
  classLabel: string;
  disciplineId: string;
  disciplineName: string;
  studentId: string;
  studentName: string;
  term: number;
  before: number | null;
  after: number | null;
  /** Para kind = 'edit': se já foi desfeita. */
  undone: boolean;
  /** Para kind = 'undo': qual alteração foi desfeita. */
  undoOf: string | null;
}

export interface SaveGradeResponseDTO {
  row: GridRowDTO;
  termProgress: TermProgressDTO[];
  classPendingCount: number;
  classStatus: ClassStatus;
  /** `null` quando o valor enviado já era o valor registrado. */
  entry: HistoryEntryDTO | null;
}

export interface HistoryDTO {
  entries: HistoryEntryDTO[];
  /** Próxima alteração que "Desfazer" vai reverter, se houver. */
  undoable: HistoryEntryDTO | null;
}

export interface UndoResponseDTO {
  undone: HistoryEntryDTO;
  entry: HistoryEntryDTO;
  row: GridRowDTO;
  classId: string;
  disciplineId: string;
  termProgress: TermProgressDTO[];
  classPendingCount: number;
  classStatus: ClassStatus;
  history: HistoryDTO;
}

/* ---------------- Fechamento e relatórios ---------------- */

export interface StudentAveragesDTO {
  student: StudentDTO;
  /** Na mesma ordem de class.disciplines. */
  averages: DisciplineAverage[];
  overall: OverallAverage;
  overallFormula: string;
  reviewDisciplineIds: string[];
}

export interface ReviewCaseDTO {
  student: StudentDTO;
  discipline: DisciplineDTO;
  terms: (number | null)[];
  average: DisciplineAverage;
  formula: string;
}

export interface ClosingInfoDTO {
  closedAt: string;
  acknowledgedCases: number;
}

export interface ClosingReviewDTO {
  year: number;
  class: ClassInfoDTO;
  status: ClassStatus;
  closing: ClosingInfoDTO | null;
  filledGrades: number;
  totalGrades: number;
  pendingCount: number;
  pendingGroups: PendingGroupDTO[];
  students: StudentAveragesDTO[];
  reviewCases: ReviewCaseDTO[];
  generatedAt: string;
}

export interface CloseClassRequestDTO {
  /** Ciência dos casos de desempenho (obrigatória se houver casos). */
  acknowledged: boolean;
}

export interface StudentReportDTO {
  year: number;
  class: ClassInfoDTO;
  student: StudentDTO;
  disciplines: {
    discipline: DisciplineDTO;
    terms: (number | null)[];
    average: DisciplineAverage;
    formula: string;
  }[];
  overall: OverallAverage;
  overallFormula: string;
  classStatus: ClassStatus;
  closing: ClosingInfoDTO | null;
  generatedAt: string;
}
