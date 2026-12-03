import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useSearchParams } from 'react-router';
import { ArrowRight, Calculator, History, LockOpen, Search, Undo2, Users } from 'lucide-react';
import type {
  ClassInfoDTO,
  GradeGridDTO,
  GridRowDTO,
  HistoryDTO,
  OverviewDTO,
  SaveGradeResponseDTO,
  UndoResponseDTO,
} from '@shared/api-types';
import { DEMO_RULES, formatTenths, reviewThresholdTenths } from '@shared/rules';
import { DisciplineCalc } from '../../components/Calc';
import { ReopenDialog } from '../../components/DemoActions';
import { PautaProgress } from '../../components/PautaProgress';
import { Dialog, Notice, PageHeader, Spinner, StatusChip } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { countLabel, formatDateTime, formatTime, gradeLabel, joinList, normalizeSearch, termLabel } from '../../lib/format';
import { COMPACT_QUERY, useDocumentTitle, useMediaQuery, useResource } from '../../lib/hooks';
import { closingHref } from '../../lib/links';
import { GradeInput, type MoveDirection } from './GradeInput';
import { applySave, useGradeEditor, type GradeEditor, type RowView } from './useGradeEditor';

const LAST_SELECTION_KEY = 'pautarr.lancar';
const TERMS = [1, 2, 3, 4];

interface Selection {
  turma: string;
  disciplina: string;
  bimestre: number;
}

function readLastSelection(): Selection | null {
  try {
    const raw = sessionStorage.getItem(LAST_SELECTION_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Selection;
    return v.turma && v.disciplina && v.bimestre ? v : null;
  } catch {
    return null;
  }
}

function situation(view: RowView) {
  const threshold = formatTenths(reviewThresholdTenths(DEMO_RULES));
  if (view.average.status === 'pending') {
    return (
      <>
        <StatusChip tone="pending">Nota pendente</StatusChip>
        <span className="cell-note">Falta: {joinList(view.average.missingTerms.map((t) => `${t}º bim.`))}</span>
      </>
    );
  }
  if (view.average.needsReview) {
    return (
      <>
        <StatusChip tone="review">Revisar desempenho</StatusChip>
        <span className="cell-note">
          Média {view.average.displayText}, abaixo de {threshold}
        </span>
      </>
    );
  }
  return <StatusChip tone="ok">Média completa</StatusChip>;
}

function AverageCell({ view, onExplain, studentName }: { view: RowView; onExplain: () => void; studentName: string }) {
  return (
    <div className="avg-cell">
      {view.average.status === 'pending' ? (
        <span className="avg avg--pending" data-testid={`avg-${studentName}`}>
          Pendente
        </span>
      ) : (
        <span className={`avg num${view.average.needsReview ? ' avg--review' : ''}`} data-testid={`avg-${studentName}`}>
          {view.average.displayText}
        </span>
      )}
      {view.preview && <span className="tag-preview">prévia</span>}
      <button type="button" className="btn btn--link btn--sm" onClick={onExplain}>
        <Calculator aria-hidden="true" size={16} /> Como foi calculada?
        <span className="visually-hidden"> (média de {studentName})</span>
      </button>
    </div>
  );
}

interface GridViewProps {
  rows: GridRowDTO[];
  grid: GradeGridDTO;
  term: number;
  editor: GradeEditor;
  locked: boolean;
  registerInput: (studentId: string, el: HTMLInputElement | null) => void;
  move: (studentId: string, dir: MoveDirection) => void;
  explain: (row: GridRowDTO) => void;
}

function renderInput(props: GridViewProps, row: GridRowDTO, large: boolean) {
  const { term, editor, locked, registerInput, move } = props;
  const server = row.grades[term - 1]!;
  return (
    <GradeInput
      studentName={row.student.name}
      term={term}
      server={server}
      cell={editor.getCell(row.student.id, term)}
      locked={locked}
      large={large}
      inputRef={(el) => registerInput(row.student.id, el)}
      onDraft={(text) => editor.setDraft(row.student.id, term, text)}
      onCommit={(text) => editor.commit(row.student.id, term, text)}
      onRetry={() => editor.retry(row.student.id, term)}
      onRevert={() => editor.revert(row.student.id, term)}
      onMove={(dir) => move(row.student.id, dir)}
    />
  );
}

function GradeTable(props: GridViewProps) {
  const { rows, term, editor, explain, grid } = props;
  return (
    <div className="grade-table-wrap">
      <table className="table grade-table" data-testid="grade-table">
        <caption className="visually-hidden">
          Notas de {grid.discipline.name}, turma {grid.class.label}. Coluna editável: {termLabel(term)}.
        </caption>
        <colgroup>
          <col className="col-num" />
          <col className="col-name" />
          {TERMS.map((t) => (
            <col key={t} className={t === term ? 'col-term col-term--editable' : 'col-term'} />
          ))}
          <col className="col-avg" />
          <col className="col-status" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Nº</th>
            <th scope="col">Aluno</th>
            {TERMS.map((t) => (
              <th key={t} scope="col" className={`num${t === term ? ' is-editable' : ''}`}>
                {t === term ? (
                  <span className="editable-head">
                    {termLabel(t)}
                    <span className="editable-head__tag">editável</span>
                  </span>
                ) : (
                  `${t}º bim.`
                )}
              </th>
            ))}
            <th scope="col">Média anual</th>
            <th scope="col">Situação</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const view = editor.rowView(row, term);
            return (
              <tr key={row.student.id} data-testid={`row-${row.student.name}`}>
                <td className="num cell-muted">{row.student.number}</td>
                <th scope="row" className="cell-name">
                  {row.student.name}
                </th>
                {TERMS.map((t) =>
                  t === term ? (
                    <td key={t} className="is-editable">
                      {renderInput(props, row, false)}
                    </td>
                  ) : (
                    <td key={t} className="num">
                      {row.grades[t - 1]?.value === null ? <span className="missing">em branco</span> : formatTenths(row.grades[t - 1]!.value)}
                    </td>
                  ),
                )}
                <td>
                  <AverageCell view={view} studentName={row.student.name} onExplain={() => explain(row)} />
                </td>
                <td>{situation(view)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GradeCards(props: GridViewProps) {
  const { rows, term, editor, explain } = props;
  return (
    <ul className="grade-cards" data-testid="grade-cards">
      {rows.map((row) => {
        const view = editor.rowView(row, term);
        return (
          <li key={row.student.id} className="card grade-card" data-testid={`row-${row.student.name}`}>
            <div className="grade-card__head">
              <span className="grade-card__num">Nº {row.student.number}</span>
              <h3 className="grade-card__name">{row.student.name}</h3>
            </div>
            <dl className="grade-card__terms">
              {TERMS.filter((t) => t !== term).map((t) => (
                <div key={t}>
                  <dt>{t}º bim.</dt>
                  <dd className="num">{gradeLabel(row.grades[t - 1]?.value ?? null)}</dd>
                </div>
              ))}
            </dl>
            <div className="grade-card__editable">
              <p className="grade-card__label">{termLabel(term)} (editável)</p>
              {renderInput(props, row, true)}
            </div>
            <div className="grade-card__foot">
              <div>
                <span className="grade-card__label">Média anual</span>
                <AverageCell view={view} studentName={row.student.name} onExplain={() => explain(row)} />
              </div>
              <div className="grade-card__situation">{situation(view)}</div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function HistoryPanel({ history }: { history: HistoryDTO | null }) {
  const entries = history?.entries ?? [];
  return (
    <details className="history card" data-testid="history-panel">
      <summary>
        <History aria-hidden="true" size={18} /> Histórico desta sessão ({entries.length})
      </summary>
      {entries.length === 0 ? (
        <p className="history__empty">Nenhuma alteração ainda. Cada nota salva aparece aqui com o valor anterior.</p>
      ) : (
        <div className="table-scroll">
          <table className="table table--compact">
            <caption className="visually-hidden">Alterações feitas nesta sessão, da mais recente para a mais antiga</caption>
            <thead>
              <tr>
                <th scope="col">Horário</th>
                <th scope="col">Aluno</th>
                <th scope="col">Disciplina</th>
                <th scope="col">Período</th>
                <th scope="col">Antes</th>
                <th scope="col">Depois</th>
                <th scope="col">Observação</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="num">{formatTime(e.at)}</td>
                  <td>{e.studentName}</td>
                  <td>
                    {e.disciplineName} · {e.classLabel}
                  </td>
                  <td>{e.term}º bim.</td>
                  <td className="num">{gradeLabel(e.before)}</td>
                  <td className="num">{gradeLabel(e.after)}</td>
                  <td>{e.kind === 'undo' ? 'Desfazer (voltou ao valor anterior)' : e.undone ? 'Alteração desfeita' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

export function GradesPage() {
  useDocumentTitle('Lançar notas');
  const [params, setParams] = useSearchParams();
  const compact = useMediaQuery(COMPACT_QUERY);
  const turma = params.get('turma');
  const disciplina = params.get('disciplina');
  const bimestre = Number(params.get('bimestre') ?? '4');
  const term = TERMS.includes(bimestre) ? bimestre : 4;
  const filterOn = params.get('filtro') === 'pendentes';
  const [search, setSearch] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [calcRow, setCalcRow] = useState<GridRowDTO | null>(null);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoMessage, setUndoMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [snapshot, setSnapshot] = useState<{ key: string; ids: Set<string> } | null>(null);
  const inputs = useRef(new Map<string, HTMLInputElement>());

  const classes = useResource('turmas', (signal) => api<{ classes: ClassInfoDTO[] }>('/turmas', { signal }));
  const gridKey = turma && disciplina ? `${turma}|${disciplina}` : null;
  const gridRes = useResource(gridKey, (signal) =>
    api<GradeGridDTO>(`/turmas/${encodeURIComponent(turma ?? '')}/disciplinas/${encodeURIComponent(disciplina ?? '')}/notas`, { signal }),
  );
  const historyRes = useResource('historico', (signal) => api<HistoryDTO>('/historico', { signal }));
  const grid = gridRes.data;

  // Sem seleção na URL: usa a última escolha ou a próxima ação sugerida.
  useEffect(() => {
    if (turma && disciplina) return;
    let active = true;
    void (async () => {
      let target = readLastSelection();
      if (!target) {
        try {
          const ov = await api<OverviewDTO>('/inicio');
          const a = ov.nextAction;
          const first = a.kind === 'resolve' ? a.groups[0] : undefined;
          if (a.kind === 'resolve' && first) target = { turma: a.classId, disciplina: first.disciplineId, bimestre: first.term };
          else {
            const c = ov.classes.find((x) => x.class.id === (a.kind === 'close' ? a.classId : '')) ?? ov.classes[0];
            if (c) target = { turma: c.class.id, disciplina: c.class.disciplines[0]?.id ?? 'por', bimestre: ov.currentTerm };
          }
        } catch {
          target = null;
        }
      }
      if (active && target) {
        setParams({ turma: target.turma, disciplina: target.disciplina, bimestre: String(target.bimestre) }, { replace: true });
      }
    })();
    return () => {
      active = false;
    };
  }, [turma, disciplina, setParams]);

  useEffect(() => {
    if (turma && disciplina) {
      try {
        sessionStorage.setItem(LAST_SELECTION_KEY, JSON.stringify({ turma, disciplina, bimestre: term }));
      } catch {
        /* sem armazenamento */
      }
    }
  }, [turma, disciplina, term]);

  const onSaved = useCallback(
    (res: SaveGradeResponseDTO, name: string, t: number) => {
      const avg = res.row.average;
      const avgText = avg.status === 'complete' ? `Média anual ${avg.displayText}.` : 'Média anual pendente.';
      setAnnouncement(`Nota de ${name} no ${t}º bimestre salva: ${gradeLabel(res.row.grades[t - 1]?.value ?? null)}. ${avgText}`);
      setUndoMessage(null);
      void historyRes.reload();
    },
    [historyRes],
  );
  const onFailed = useCallback((message: string, name: string, t: number) => {
    setAnnouncement(`Nota de ${name} no ${t}º bimestre não foi salva. ${message}`);
  }, []);

  const editor = useGradeEditor({ grid, updateGrid: gridRes.setData, onSaved, onFailed });
  const { clearConfirmed } = editor;

  useEffect(() => {
    clearConfirmed();
  }, [gridKey, term, clearConfirmed]);

  // Lista de pendências "congelada": quem estava em branco continua visível após salvar.
  const snapshotKey = grid ? `${grid.class.id}|${grid.discipline.id}|${term}` : '';
  const takeSnapshot = useCallback(() => {
    if (!grid) return;
    const ids = new Set(grid.rows.filter((r) => r.grades[term - 1]?.value === null).map((r) => r.student.id));
    setSnapshot({ key: `${grid.class.id}|${grid.discipline.id}|${term}`, ids });
  }, [grid, term]);

  useEffect(() => {
    if (!filterOn) {
      setSnapshot(null);
      return;
    }
    if (grid && snapshot?.key !== snapshotKey) takeSnapshot();
  }, [filterOn, grid, snapshot?.key, snapshotKey, takeSnapshot]);

  const missingNow = grid ? grid.rows.filter((r) => r.grades[term - 1]?.value === null).length : 0;
  const visibleRows = useMemo(() => {
    if (!grid) return [];
    const q = normalizeSearch(search);
    return grid.rows.filter((r) => {
      if (filterOn && snapshot && !snapshot.ids.has(r.student.id)) return false;
      if (q && !normalizeSearch(r.student.name).includes(q)) return false;
      return true;
    });
  }, [grid, filterOn, snapshot, search]);
  const resolvedInSnapshot = snapshot && grid ? grid.rows.filter((r) => snapshot.ids.has(r.student.id) && r.grades[term - 1]?.value !== null).length : 0;

  const updateParams = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next);
  };

  const classList = classes.data?.classes ?? [];
  const currentClass = classList.find((c) => c.id === turma) ?? grid?.class;
  const locked = grid?.classStatus === 'closed';

  // Aviso antes de sair com notas não salvas (navegação interna e fechamento da aba).
  const hasUnsaved = editor.unsavedCount > 0;
  const hasPending = hasUnsaved || editor.savingCount > 0;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (!hasPending || nextLocation.pathname.startsWith('/entrar')) return false;
    if (currentLocation.pathname !== nextLocation.pathname) return true;
    const a = new URLSearchParams(currentLocation.search);
    const b = new URLSearchParams(nextLocation.search);
    return ['turma', 'disciplina', 'bimestre'].some((k) => a.get(k) !== b.get(k));
  });

  useEffect(() => {
    if (blocker.state === 'blocked' && !hasPending) blocker.proceed();
  }, [blocker, hasPending]);

  useEffect(() => {
    if (!hasPending) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasPending]);

  const registerInput = useCallback((studentId: string, el: HTMLInputElement | null) => {
    if (el) inputs.current.set(studentId, el);
    else inputs.current.delete(studentId);
  }, []);

  const move = useCallback(
    (studentId: string, dir: MoveDirection) => {
      const index = visibleRows.findIndex((r) => r.student.id === studentId);
      const target = visibleRows[dir === 'next' ? index + 1 : index - 1];
      if (!target) return;
      const el = inputs.current.get(target.student.id);
      if (el) {
        el.focus();
        el.select();
      }
    },
    [visibleRows],
  );

  const undo = async () => {
    setUndoBusy(true);
    setUndoMessage(null);
    try {
      const res = await api<UndoResponseDTO>('/historico/desfazer', { method: 'POST' });
      gridRes.setData((g) => (g && g.class.id === res.classId && g.discipline.id === res.disciplineId ? applySave(g, res) : g));
      editor.resetCell(res.classId, res.disciplineId, res.undone.studentId, res.undone.term);
      historyRes.setData(() => res.history);
      const text = `Desfeito: ${res.undone.studentName} · ${res.undone.disciplineName} · ${res.undone.term}º bimestre voltou para ${gradeLabel(res.undone.before)}.`;
      setUndoMessage({ tone: 'success', text });
      setAnnouncement(text);
    } catch (e) {
      setUndoMessage({ tone: 'danger', text: errorMessage(e) });
    } finally {
      setUndoBusy(false);
    }
  };

  const undoable = historyRes.data?.undoable ?? null;
  const progress = grid?.termProgress.find((p) => p.term === term);
  const unsavedNames = editor.unsavedList
    .map((u) => {
      const [, , studentId, t] = u.key.split('|');
      const name = grid?.rows.find((r) => r.student.id === studentId)?.student.name ?? 'Aluno';
      return `${name} — ${t}º bimestre: ${u.draft === '' ? 'em branco' : u.draft}`;
    })
    .slice(0, 6);

  const viewProps: GridViewProps | null = grid
    ? { rows: visibleRows, grid, term, editor, locked: Boolean(locked), registerInput, move, explain: setCalcRow }
    : null;
  const calcView = calcRow && grid ? editor.rowView(grid.rows.find((r) => r.student.id === calcRow.student.id) ?? calcRow, term) : null;

  return (
    <>
      <PageHeader
        title="Lançar notas"
        subtitle={
          grid ? (
            <>
              {grid.class.label} · {grid.discipline.name} · {termLabel(term)}
            </>
          ) : (
            'Escolha a turma, a disciplina e o bimestre.'
          )
        }
      />

      <div className="selectors card" role="group" aria-label="Escolha o que lançar">
        <div className="field">
          <label htmlFor="sel-ano" className="field__label">
            Ano
          </label>
          <select id="sel-ano" className="select" defaultValue="2026" aria-describedby="ano-nota">
            <option value="2026">2026</option>
          </select>
          <span id="ano-nota" className="field__hint">Só 2026 nesta demonstração</span>
        </div>
        <div className="field">
          <label htmlFor="sel-turma" className="field__label">
            Turma
          </label>
          <select
            id="sel-turma"
            className="select"
            value={turma ?? ''}
            onChange={(e) => {
              const next = classList.find((c) => c.id === e.target.value);
              const keep = next?.disciplines.some((d) => d.id === disciplina);
              updateParams({ turma: e.target.value, disciplina: keep ? disciplina : (next?.disciplines[0]?.id ?? null) });
            }}
          >
            {classList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} — {c.courseShort}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="sel-disciplina" className="field__label">
            Disciplina
          </label>
          <select id="sel-disciplina" className="select" value={disciplina ?? ''} onChange={(e) => updateParams({ disciplina: e.target.value })}>
            {(currentClass?.disciplines ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="sel-bimestre" className="field__label">
            Bimestre
          </label>
          <select id="sel-bimestre" className="select" value={String(term)} onChange={(e) => updateParams({ bimestre: e.target.value })}>
            {TERMS.map((t) => (
              <option key={t} value={t}>
                {termLabel(t)}
              </option>
            ))}
          </select>
        </div>
        <p className="selectors__teacher">
          Professor(a) responsável: <strong>{grid?.discipline.teacher ?? '—'}</strong>
          <span className="selectors__note"> · turmas, disciplinas e nomes fictícios</span>
        </p>
      </div>

      {gridRes.error && (
        <Notice
          tone="danger"
          title="Não foi possível carregar as notas."
          actions={
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => void gridRes.reload()}>
              Tentar novamente
            </button>
          }
        >
          {gridRes.error}
        </Notice>
      )}
      {!grid && !gridRes.error && <Spinner label="Carregando notas…" />}

      {grid && viewProps && (
        <>
          <div className="term-summary card">
            <PautaProgress progress={grid.termProgress} highlightTerm={term} />
            <div>
              <p className="term-summary__main" aria-live="polite">
                <strong className="num" data-testid="term-progress">
                  {progress?.filled ?? 0} de {progress?.total ?? 0} notas lançadas
                </strong>{' '}
                no {termLabel(term)} de {grid.discipline.name}
              </p>
              <p className="term-summary__sub">
                {grid.termProgress
                  .map((p) => `${p.term}º bim.: ${p.filled === p.total ? 'completo' : `${p.filled}/${p.total}`}`)
                  .join(' · ')}
              </p>
            </div>
          </div>

          {locked && (
            <Notice
              tone="info"
              title={`Turma ${grid.class.label} com fechamento simulado${grid.closedAt ? ` em ${formatDateTime(grid.closedAt)}` : ''}.`}
              actions={
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => setReopenOpen(true)}>
                  <LockOpen aria-hidden="true" size={18} /> Reabrir simulação
                </button>
              }
            >
              As notas estão bloqueadas para edição (também no servidor). Para corrigir uma nota, reabra a simulação.
            </Notice>
          )}

          {!locked && grid.classStatus === 'ready' && (
            <Notice
              tone="success"
              testId="class-complete"
              title={`Turma ${grid.class.label} completa: todas as notas do ano lançadas.`}
              actions={
                <Link className="btn btn--primary btn--sm" to={closingHref(grid.class.id)}>
                  Ir para o fechamento da turma {grid.class.label} <ArrowRight aria-hidden="true" size={18} />
                </Link>
              }
            >
              Próximo passo: conferir as médias, revisar os avisos de desempenho e simular o fechamento.
            </Notice>
          )}

          <div className="filters">
            <div className="field field--search">
              <label htmlFor="busca-aluno" className="field__label">
                Buscar aluno
              </label>
              <div className="input-icon">
                <Search aria-hidden="true" size={18} />
                <input
                  id="busca-aluno"
                  className="input"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Digite parte do nome"
                  autoComplete="off"
                />
              </div>
            </div>
            <div className="filter-toggle">
              <input
                id="so-pendentes"
                type="checkbox"
                checked={filterOn}
                onChange={(e) => updateParams({ filtro: e.target.checked ? 'pendentes' : null })}
              />
              <label htmlFor="so-pendentes">
                Só quem está com nota em branco no {termLabel(term)} <span className="num">({missingNow})</span>
              </label>
            </div>
            {(filterOn || search) && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  setSearch('');
                  updateParams({ filtro: null });
                }}
              >
                <Users aria-hidden="true" size={18} /> Ver os {grid.rows.length} alunos
              </button>
            )}
          </div>

          {filterOn && snapshot && (
            <Notice
              tone="info"
              testId="filter-notice"
              actions={
                resolvedInSnapshot > 0 ? (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={takeSnapshot}>
                    Atualizar lista
                  </button>
                ) : undefined
              }
            >
              {snapshot.ids.size === 0
                ? `Nenhuma nota em branco no ${termLabel(term)} de ${grid.discipline.name}.`
                : `Mostrando ${countLabel(snapshot.ids.size, 'pessoa que estava', 'pessoas que estavam')} com nota em branco no ${termLabel(term)}${
                    resolvedInSnapshot > 0 ? ` (${resolvedInSnapshot} já ${resolvedInSnapshot === 1 ? 'lançada' : 'lançadas'})` : ''
                  }. As linhas continuam aqui depois de salvar, para você conferir.`}
            </Notice>
          )}

          <p className="visually-hidden" role="status" aria-live="polite">
            {announcement}
          </p>

          {visibleRows.length === 0 ? (
            <p className="empty-state">Nenhum aluno encontrado com esse filtro.</p>
          ) : compact ? (
            <GradeCards {...viewProps} />
          ) : (
            <GradeTable {...viewProps} />
          )}

          <p className="keyboard-hint">
            Teclado: <kbd>Enter</kbd> salva e vai para o próximo aluno · <kbd>Tab</kbd> avança · <kbd>Shift</kbd>+<kbd>Enter</kbd> ou{' '}
            <kbd>↑</kbd>/<kbd>↓</kbd> mudam de aluno · <kbd>Esc</kbd> desfaz o que ainda não foi salvo.
          </p>

          <div className="undo-bar card">
            <div>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={undo}
                disabled={!undoable || undoBusy || editor.savingCount > 0}
                data-testid="undo-button"
              >
                <Undo2 aria-hidden="true" size={18} /> Desfazer última alteração
              </button>
            </div>
            <p className="undo-bar__text">
              {undoable
                ? `Vai desfazer: ${undoable.studentName} · ${undoable.disciplineName} (${undoable.classLabel}) · ${undoable.term}º bim. — ${gradeLabel(undoable.after)} volta para ${gradeLabel(undoable.before)}.`
                : 'Nenhuma alteração desta sessão para desfazer.'}
            </p>
          </div>
          {undoMessage && (
            <Notice tone={undoMessage.tone} role={undoMessage.tone === 'danger' ? 'alert' : 'status'}>
              {undoMessage.text}
            </Notice>
          )}
          <HistoryPanel history={historyRes.data} />
        </>
      )}

      {grid && calcRow && calcView && (
        <Dialog
          open
          onClose={() => setCalcRow(null)}
          title={`Como foi calculada a média de ${calcRow.student.name} em ${grid.discipline.name}`}
          size="lg"
          testId="calc-dialog"
        >
          <DisciplineCalc terms={calcView.terms} average={calcView.average} preview={calcView.preview} />
        </Dialog>
      )}

      {grid && (
        <ReopenDialog
          open={reopenOpen}
          classId={grid.class.id}
          classLabel={grid.class.label}
          onCancel={() => setReopenOpen(false)}
          onDone={() => {
            setReopenOpen(false);
            void gridRes.reload();
          }}
        />
      )}

      <Dialog
        open={blocker.state === 'blocked' && hasUnsaved}
        onClose={() => blocker.reset?.()}
        title="Há notas que ainda não foram salvas"
        hideClose
        testId="unsaved-dialog"
        footer={
          <>
            <button type="button" className="btn btn--primary" onClick={() => blocker.reset?.()} autoFocus>
              Continuar editando
            </button>
            <button type="button" className="btn btn--danger" onClick={() => blocker.proceed?.()}>
              Sair sem salvar
            </button>
          </>
        }
      >
        <p>Se você sair agora, estas notas serão perdidas:</p>
        <ul className="plain-list">
          {unsavedNames.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <p>Para salvar, volte ao campo e pressione Enter (ou use “Tentar novamente”).</p>
      </Dialog>
      {blocker.state === 'blocked' && !hasUnsaved && <Spinner label="Salvando antes de sair…" />}
    </>
  );
}
