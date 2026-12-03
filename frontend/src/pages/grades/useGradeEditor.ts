/**
 * Estado de edição da grade de notas.
 *
 * - Prévia imediata: o rascunho válido recalcula a média na hora (sem salvar).
 * - Salva ao sair do campo ou com Enter; "Salvo às 14h32" só depois da
 *   confirmação do servidor.
 * - Uma fila por célula garante a ordem: enquanto um envio está em andamento,
 *   só o valor mais recente fica aguardando. Respostas antigas nunca
 *   sobrescrevem uma edição mais nova.
 * - Em falha, o valor digitado continua no campo, com "Tentar novamente".
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import type { GradeGridDTO, GridRowDTO, SaveGradeResponseDTO } from '@shared/api-types';
import { computeDisciplineAverage, parseGradeInput, type DisciplineAverage } from '@shared/rules';
import { api, ApiError } from '../../lib/api';
import { gradeInputText } from '../../lib/format';

export type CellStatus = 'idle' | 'dirty' | 'invalid' | 'saving' | 'saved' | 'error' | 'expired';

export interface CellState {
  draft: string;
  status: CellStatus;
  message: string | null;
  /** Horário da confirmação do servidor (ISO). */
  savedAt: string | null;
}

export interface RowView {
  terms: (number | null)[];
  average: DisciplineAverage;
  /** Verdadeiro quando a média mostrada inclui um rascunho ainda não confirmado. */
  preview: boolean;
}

const UNSAVED: ReadonlySet<CellStatus> = new Set(['dirty', 'invalid', 'error', 'expired']);

export function cellKey(classId: string, disciplineId: string, studentId: string, term: number): string {
  return `${classId}|${disciplineId}|${studentId}|${term}`;
}

/** Aplica a resposta de um salvamento à grade (linha, progresso e situação da turma). */
export function applySave(grid: GradeGridDTO, res: Pick<SaveGradeResponseDTO, 'row' | 'termProgress' | 'classPendingCount' | 'classStatus'>): GradeGridDTO {
  return {
    ...grid,
    rows: grid.rows.map((r) => (r.student.id === res.row.student.id ? res.row : r)),
    termProgress: res.termProgress,
    classPendingCount: res.classPendingCount,
    classStatus: grid.classStatus === 'closed' ? 'closed' : res.classStatus,
  };
}

interface EditorOptions {
  grid: GradeGridDTO | null;
  updateGrid: (updater: (grid: GradeGridDTO | null) => GradeGridDTO | null) => void;
  onSaved?: (res: SaveGradeResponseDTO, studentName: string, term: number) => void;
  onFailed?: (message: string, studentName: string, term: number) => void;
}

export function useGradeEditor({ grid, updateGrid, onSaved, onFailed }: EditorOptions) {
  const [cells, setCells] = useState<Record<string, CellState>>({});
  const cellsRef = useRef(cells);
  cellsRef.current = cells;
  const gridRef = useRef(grid);
  gridRef.current = grid;
  const inflight = useRef(new Map<string, { seq: number; value: number | null }>());
  const queued = useRef(new Map<string, string>());
  const seq = useRef(0);
  const callbacks = useRef({ onSaved, onFailed });
  callbacks.current = { onSaved, onFailed };

  const findRow = useCallback((studentId: string): GridRowDTO | undefined => {
    return gridRef.current?.rows.find((r) => r.student.id === studentId);
  }, []);

  const serverValue = useCallback(
    (studentId: string, term: number): number | null => findRow(studentId)?.grades[term - 1]?.value ?? null,
    [findRow],
  );

  const patch = useCallback((key: string, fallback: string, update: (c: CellState) => CellState) => {
    setCells((prev) => {
      const base: CellState = prev[key] ?? { draft: fallback, status: 'idle', message: null, savedAt: null };
      return { ...prev, [key]: update(base) };
    });
  }, []);

  const getCell = useCallback(
    (studentId: string, term: number): CellState => {
      const g = gridRef.current;
      if (!g) return { draft: '', status: 'idle', message: null, savedAt: null };
      const key = cellKey(g.class.id, g.discipline.id, studentId, term);
      return cells[key] ?? { draft: gradeInputText(serverValue(studentId, term)), status: 'idle', message: null, savedAt: null };
    },
    [cells, serverValue],
  );

  const send = useCallback(
    async (classId: string, disciplineId: string, studentId: string, term: number, text: string): Promise<void> => {
      const key = cellKey(classId, disciplineId, studentId, term);
      const parsed = parseGradeInput(text);
      const value = parsed.ok ? parsed.value : null;
      const mySeq = ++seq.current;
      inflight.current.set(key, { seq: mySeq, value });
      const studentName = findRow(studentId)?.student.name ?? 'aluno';
      patch(key, text, (c) => ({ ...c, status: 'saving', message: null }));

      try {
        const res = await api<SaveGradeResponseDTO>(
          `/turmas/${encodeURIComponent(classId)}/disciplinas/${encodeURIComponent(disciplineId)}/notas/${encodeURIComponent(studentId)}/${term}`,
          { method: 'PUT', body: { value: text } },
        );
        if (inflight.current.get(key)?.seq !== mySeq) return; // resposta antiga: ignorada
        inflight.current.delete(key);
        updateGrid((g) => (g && g.class.id === classId && g.discipline.id === disciplineId ? applySave(g, res) : g));
        callbacks.current.onSaved?.(res, studentName, term);

        const confirmed = res.row.grades[term - 1]?.value ?? null;
        const savedAt = res.row.grades[term - 1]?.updatedAt ?? new Date().toISOString();
        const next = queued.current.get(key);
        if (next !== undefined) {
          queued.current.delete(key);
          const p = parseGradeInput(next);
          if (p.ok && p.value !== confirmed) {
            void send(classId, disciplineId, studentId, term, next);
            return;
          }
        }
        setCells((prev) => {
          const c = prev[key];
          if (!c) return prev;
          const p = parseGradeInput(c.draft);
          const matches = p.ok && p.value === confirmed;
          const updated: CellState = matches
            ? { draft: gradeInputText(confirmed), status: 'saved', message: null, savedAt }
            : { ...c, status: p.ok ? 'dirty' : 'invalid', message: p.ok ? null : p.message };
          return { ...prev, [key]: updated };
        });
      } catch (error) {
        if (inflight.current.get(key)?.seq !== mySeq) return;
        inflight.current.delete(key);
        queued.current.delete(key);
        let status: CellStatus = 'error';
        let message = 'Não foi possível salvar. Sua nota continua aqui.';
        if (error instanceof ApiError) {
          if (error.status === 401) {
            status = 'expired';
            message = 'Não salva: a sessão terminou.';
          } else if (error.status === 422) {
            status = 'invalid';
            message = error.message;
          } else if (error.status === 423) {
            message = error.message;
          }
        }
        patch(key, text, (c) => ({ ...c, status, message }));
        callbacks.current.onFailed?.(message, studentName, term);
      }
    },
    [findRow, patch, updateGrid],
  );

  const setDraft = useCallback(
    (studentId: string, term: number, text: string) => {
      const g = gridRef.current;
      if (!g) return;
      const key = cellKey(g.class.id, g.discipline.id, studentId, term);
      const server = serverValue(studentId, term);
      const p = parseGradeInput(text);
      const same = p.ok && p.value === server;
      patch(key, gradeInputText(server), (c) => ({
        ...c,
        draft: text,
        message: null,
        status: inflight.current.has(key) ? 'saving' : same ? (c.status === 'saved' ? 'saved' : 'idle') : 'dirty',
      }));
    },
    [patch, serverValue],
  );

  /** Valida e salva. Retorna false quando o valor é inválido (o foco deve ficar no campo). */
  const commit = useCallback(
    (studentId: string, term: number, text: string): boolean => {
      const g = gridRef.current;
      if (!g || g.classStatus === 'closed') return true;
      const key = cellKey(g.class.id, g.discipline.id, studentId, term);
      const server = serverValue(studentId, term);
      const parsed = parseGradeInput(text);
      if (!parsed.ok) {
        patch(key, text, (c) => ({ ...c, draft: text, status: 'invalid', message: parsed.message }));
        return false;
      }
      const flight = inflight.current.get(key);
      if (flight) {
        if (flight.value === parsed.value) queued.current.delete(key);
        else queued.current.set(key, text);
        patch(key, text, (c) => ({ ...c, draft: text, status: 'saving', message: null }));
        return true;
      }
      if (parsed.value === server) {
        patch(key, text, (c) => ({
          ...c,
          draft: gradeInputText(server),
          status: c.status === 'saved' ? 'saved' : 'idle',
          message: null,
        }));
        return true;
      }
      patch(key, text, (c) => ({ ...c, draft: text }));
      void send(g.class.id, g.discipline.id, studentId, term, text);
      return true;
    },
    [patch, send, serverValue],
  );

  const retry = useCallback(
    (studentId: string, term: number) => {
      const cell = getCell(studentId, term);
      commit(studentId, term, cell.draft);
    },
    [commit, getCell],
  );

  /** Esc: volta ao valor registrado (se não houver envio em andamento). */
  const revert = useCallback(
    (studentId: string, term: number) => {
      const g = gridRef.current;
      if (!g) return;
      const key = cellKey(g.class.id, g.discipline.id, studentId, term);
      if (inflight.current.has(key)) return;
      queued.current.delete(key);
      setCells((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    },
    [],
  );

  /** Depois de "Desfazer": a célula passa a refletir o valor do servidor. */
  const resetCell = useCallback((classId: string, disciplineId: string, studentId: string, term: number) => {
    const key = cellKey(classId, disciplineId, studentId, term);
    setCells((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  /** Descarta estados já confirmados (ao trocar de turma/disciplina). */
  const clearConfirmed = useCallback(() => {
    setCells((prev) => {
      const next: Record<string, CellState> = {};
      for (const [k, v] of Object.entries(prev)) if (UNSAVED.has(v.status) || v.status === 'saving') next[k] = v;
      return next;
    });
  }, []);

  const rowView = useCallback(
    (row: GridRowDTO, editableTerm: number): RowView => {
      const terms = row.grades.map((g) => g.value);
      const g = gridRef.current;
      if (!g) return { terms, average: row.average, preview: false };
      const cell = cells[cellKey(g.class.id, g.discipline.id, row.student.id, editableTerm)];
      if (cell && cell.status !== 'idle' && cell.status !== 'saved') {
        const p = parseGradeInput(cell.draft);
        if (p.ok && p.value !== terms[editableTerm - 1]) {
          terms[editableTerm - 1] = p.value;
          return { terms, average: computeDisciplineAverage(terms), preview: true };
        }
      }
      return { terms, average: row.average, preview: false };
    },
    [cells],
  );

  const summary = useMemo(() => {
    let unsaved = 0;
    let saving = 0;
    const unsavedList: { key: string; draft: string; status: CellStatus }[] = [];
    for (const [key, c] of Object.entries(cells)) {
      if (c.status === 'saving') saving++;
      if (UNSAVED.has(c.status)) {
        unsaved++;
        unsavedList.push({ key, draft: c.draft, status: c.status });
      }
    }
    return { unsaved, saving, unsavedList };
  }, [cells]);

  return {
    getCell,
    setDraft,
    commit,
    retry,
    revert,
    resetCell,
    clearConfirmed,
    rowView,
    unsavedCount: summary.unsaved,
    savingCount: summary.saving,
    unsavedList: summary.unsavedList,
  };
}

export type GradeEditor = ReturnType<typeof useGradeEditor>;
