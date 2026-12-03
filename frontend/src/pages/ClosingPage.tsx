import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowRight, ClipboardCheck, FileText, LoaderCircle, PenLine, TriangleAlert } from 'lucide-react';
import type { ClassInfoDTO, ClosingReviewDTO, OverviewDTO, StudentAveragesDTO } from '@shared/api-types';
import { DEMO_RULES, formatTenths, reviewThresholdTenths } from '@shared/rules';
import { DemoCriteria, OverallCalc } from '../components/Calc';
import { ReopenButton, ReopenDialog } from '../components/DemoActions';
import { Dialog, Notice, PageHeader, Spinner, StatusChip } from '../components/ui';
import { api, ApiError, errorMessage } from '../lib/api';
import { countLabel, formatDateTime, joinList } from '../lib/format';
import { COMPACT_QUERY, useDocumentTitle, useMediaQuery, useResource } from '../lib/hooks';
import { classReportHref, gradesHref, studentReportHref } from '../lib/links';

function AverageValue({ average }: { average: StudentAveragesDTO['averages'][number] }) {
  if (average.status === 'pending') return <span className="avg avg--pending">Pendente</span>;
  if (average.needsReview) {
    return (
      <span className="avg avg--review num">
        <TriangleAlert aria-hidden="true" size={16} /> {average.displayText}
        <span className="visually-hidden"> (revisar desempenho)</span>
      </span>
    );
  }
  return <span className="avg num">{average.displayText}</span>;
}

function OverallValue({ s, onExplain }: { s: StudentAveragesDTO; onExplain: () => void }) {
  return (
    <span className="overall-cell">
      {s.overall.status === 'complete' ? <strong className="num">{s.overall.displayText}</strong> : <span className="avg avg--pending">Pendente</span>}
      <button type="button" className="btn btn--link btn--sm" onClick={onExplain}>
        ver conta<span className="visually-hidden"> da média geral de {s.student.name}</span>
      </button>
    </span>
  );
}

function AveragesTable({ review, onExplain }: { review: ClosingReviewDTO; onExplain: (s: StudentAveragesDTO) => void }) {
  const names = review.class.disciplines;
  return (
    <div className="table-wrap">
      <table className="table averages-table" data-testid="averages-table">
        <caption className="visually-hidden">Médias anuais por disciplina e média geral da turma {review.class.label}</caption>
        <thead>
          <tr>
            <th scope="col">Nº</th>
            <th scope="col">Aluno (abre o boletim)</th>
            {names.map((d) => (
              <th key={d.id} scope="col" className="num">
                {d.name}
              </th>
            ))}
            <th scope="col" className="num">
              Média geral
            </th>
          </tr>
        </thead>
        <tbody>
          {review.students.map((s) => (
            <tr key={s.student.id} className={s.reviewDisciplineIds.length > 0 ? 'row--review' : undefined}>
              <td className="num cell-muted">{s.student.number}</td>
              <th scope="row" className="cell-name">
                <Link to={studentReportHref(s.student.id)}>{s.student.name}</Link>
              </th>
              {s.averages.map((a, i) => (
                <td key={names[i]?.id ?? i} className="num">
                  <AverageValue average={a} />
                </td>
              ))}
              <td className="num">
                <OverallValue s={s} onExplain={() => onExplain(s)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AveragesCards({ review, onExplain }: { review: ClosingReviewDTO; onExplain: (s: StudentAveragesDTO) => void }) {
  return (
    <ul className="cards">
      {review.students.map((s) => (
        <li key={s.student.id} className="card student-card">
          <h3 className="student-card__name">
            <span className="cell-muted">Nº {s.student.number}</span> <Link to={studentReportHref(s.student.id)}>{s.student.name}</Link>
          </h3>
          <dl className="student-card__grid">
            {review.class.disciplines.map((d, i) => (
              <div key={d.id}>
                <dt>{d.name}</dt>
                <dd>{s.averages[i] && <AverageValue average={s.averages[i]!} />}</dd>
              </div>
            ))}
          </dl>
          <p className="student-card__overall">
            Média geral: <OverallValue s={s} onExplain={() => onExplain(s)} />
          </p>
        </li>
      ))}
    </ul>
  );
}

export function ClosingPage() {
  useDocumentTitle('Fechamento');
  const [params, setParams] = useSearchParams();
  const classId = params.get('turma');
  const compact = useMediaQuery(COMPACT_QUERY);
  const classes = useResource('turmas', (signal) => api<{ classes: ClassInfoDTO[] }>('/turmas', { signal }));
  const review = useResource(classId ? `fechamento:${classId}` : null, (signal) =>
    api<ClosingReviewDTO>(`/turmas/${encodeURIComponent(classId ?? '')}/fechamento`, { signal }),
  );
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [explain, setExplain] = useState<StudentAveragesDTO | null>(null);
  const [justClosed, setJustClosed] = useState(false);
  const resultRef = useRef<HTMLHeadingElement>(null);

  // Sem turma escolhida: usa a turma sugerida na tela inicial.
  useEffect(() => {
    if (classId) return;
    let active = true;
    api<OverviewDTO>('/inicio')
      .then((ov) => {
        if (!active) return;
        const a = ov.nextAction;
        const id = a.kind === 'done' ? ov.classes[0]?.class.id : a.classId;
        if (id) setParams({ turma: id }, { replace: true });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [classId, setParams]);

  useEffect(() => {
    setAck(false);
    setCloseError(null);
    setJustClosed(false);
  }, [classId]);

  useEffect(() => {
    if (justClosed) resultRef.current?.focus();
  }, [justClosed]);

  const data = review.data;
  const threshold = formatTenths(reviewThresholdTenths(DEMO_RULES));
  const needsAck = (data?.reviewCases.length ?? 0) > 0;
  const canClose = data?.status === 'ready' && (!needsAck || ack);

  const simulate = async () => {
    if (!data) return;
    setBusy(true);
    setCloseError(null);
    try {
      const result = await api<ClosingReviewDTO>(`/turmas/${encodeURIComponent(data.class.id)}/fechamento`, {
        method: 'POST',
        body: { acknowledged: ack },
      });
      review.setData(() => result);
      setJustClosed(true);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'pending_grades') void review.reload();
      setCloseError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Fechamento anual (simulação)"
        subtitle="Confira pendências, médias e avisos antes de simular o fechamento do ano da turma."
      />

      <div className="selectors selectors--single card">
        <div className="field">
          <label htmlFor="fech-turma" className="field__label">
            Turma
          </label>
          <select id="fech-turma" className="select" value={classId ?? ''} onChange={(e) => setParams({ turma: e.target.value })}>
            {(classes.data?.classes ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} — {c.course}
              </option>
            ))}
          </select>
        </div>
        {data && (
          <div className="closing-status">
            {data.status === 'closed' && <StatusChip tone="closed">Fechamento simulado</StatusChip>}
            {data.status === 'ready' && <StatusChip tone="ready">Pronta para fechar</StatusChip>}
            {data.status === 'pending' && <StatusChip tone="pending">{countLabel(data.pendingCount, 'nota pendente', 'notas pendentes')}</StatusChip>}
            <span className="num">
              {data.filledGrades} de {data.totalGrades} notas lançadas e confirmadas
            </span>
          </div>
        )}
      </div>

      {review.error && <Notice tone="danger" title="Não foi possível carregar o fechamento.">{review.error}</Notice>}
      {!data && !review.error && <Spinner />}

      {data && (
        <>
          {data.status === 'closed' && data.closing && (
            <section className="closing-result card" aria-labelledby="resultado-fechamento" data-testid="closing-result">
              <h2 id="resultado-fechamento" className="section-title" ref={resultRef} tabIndex={-1}>
                <ClipboardCheck aria-hidden="true" size={24} /> Fechamento simulado em {formatDateTime(data.closing.closedAt)}
              </h2>
              <p>
                As notas da turma {data.class.label} estão bloqueadas para edição, inclusive no servidor.
                {data.closing.acknowledgedCases > 0 &&
                  ` Você registrou ciência de ${countLabel(data.closing.acknowledgedCases, 'caso', 'casos')} de desempenho.`}{' '}
                Nada foi enviado a sistemas oficiais.
              </p>
              <div className="button-row">
                <Link className="btn btn--primary btn--lg" to={classReportHref(data.class.id)}>
                  <FileText aria-hidden="true" size={20} /> Abrir relatório para impressão
                </Link>
                <ReopenButton onClick={() => setReopenOpen(true)} />
                <Link className="btn btn--ghost" to="/inicio">
                  Voltar ao início
                </Link>
              </div>
            </section>
          )}

          <section className="section" aria-labelledby="pendencias-titulo">
            <h2 id="pendencias-titulo" className="section-title">
              1. Pendências
            </h2>
            {data.pendingGroups.length === 0 ? (
              <Notice tone="success">
                Nenhuma pendência: as {data.totalGrades} notas dos {DEMO_RULES.termCount} bimestres estão lançadas e confirmadas pelo servidor.
              </Notice>
            ) : (
              <>
                <Notice tone="warning" title={`Ainda ${data.pendingCount === 1 ? 'falta 1 nota' : `faltam ${data.pendingCount} notas`}. O fechamento fica bloqueado até lançá-las.`} />
                <ul className="impediments" data-testid="impediments">
                  {data.pendingGroups.map((g) => (
                    <li key={`${g.disciplineId}-${g.term}`} className="card impediment">
                      <div>
                        <p className="impediment__title">
                          {g.disciplineName} · {g.term}º bimestre — {countLabel(g.missing, 'nota em branco', 'notas em branco')}
                        </p>
                        <p className="impediment__names">{joinList(g.students.map((s) => s.name))}</p>
                      </div>
                      <Link className="btn btn--primary btn--sm" to={gradesHref(data.class.id, g.disciplineId, g.term, true)}>
                        <PenLine aria-hidden="true" size={18} /> Corrigir agora
                        <span className="visually-hidden">
                          {' '}
                          {g.disciplineName} {g.term}º bimestre
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="section" aria-labelledby="medias-titulo">
            <h2 id="medias-titulo" className="section-title">
              2. Médias da turma
            </h2>
            <p className="section-intro">
              Média anual de cada disciplina e média geral do aluno. Clique no nome para abrir o boletim individual. Valores com{' '}
              <TriangleAlert aria-hidden="true" size={16} className="inline-icon" /> estão abaixo de {threshold}.
            </p>
            {compact ? <AveragesCards review={data} onExplain={setExplain} /> : <AveragesTable review={data} onExplain={setExplain} />}
          </section>

          <section className="section" aria-labelledby="casos-titulo">
            <h2 id="casos-titulo" className="section-title">
              3. Casos para revisar desempenho ({data.reviewCases.length})
            </h2>
            {data.reviewCases.length === 0 ? (
              <p>Nenhuma média anual abaixo de {threshold} entre as disciplinas completas.</p>
            ) : (
              <>
                <p className="section-intro">
                  Estes alunos têm todas as notas lançadas, mas a média anual ficou abaixo de {threshold}. É um alerta para acompanhamento — não é
                  decisão de aprovação, reprovação, frequência ou recuperação.
                </p>
                <ul className="review-cases" data-testid="review-cases">
                  {data.reviewCases.map((c) => (
                    <li key={`${c.student.id}-${c.discipline.id}`} className="card review-case">
                      <StatusChip tone="review">Revisar desempenho</StatusChip>
                      <p className="review-case__title">
                        <Link to={studentReportHref(c.student.id)}>{c.student.name}</Link> — {c.discipline.name}: média{' '}
                        {c.average.status === 'complete' ? c.average.displayText : '—'}
                      </p>
                      <p className="review-case__formula num">{c.formula}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {data.status !== 'closed' && (
            <section className="section closing-action card" aria-labelledby="simular-titulo">
              <h2 id="simular-titulo" className="section-title">
                4. Simular o fechamento do ano
              </h2>
              <p>
                A simulação bloqueia a edição das notas da turma {data.class.label} até você reabrir. Nada é enviado a sistemas oficiais e não há
                decisão de aprovação.
              </p>
              {needsAck && data.status === 'ready' && (
                <div className="ack">
                  <input id="ciencia" type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                  <label htmlFor="ciencia">
                    Estou ciente {data.reviewCases.length === 1 ? 'do caso' : `dos ${data.reviewCases.length} casos`} de “Revisar desempenho”
                    listado{data.reviewCases.length === 1 ? '' : 's'} acima.
                  </label>
                </div>
              )}
              <button
                type="button"
                className="btn btn--primary btn--lg"
                onClick={simulate}
                disabled={!canClose || busy}
                aria-describedby="simular-ajuda"
                data-testid="simulate-button"
              >
                {busy ? <LoaderCircle className="spin" aria-hidden="true" size={20} /> : <ClipboardCheck aria-hidden="true" size={20} />}
                Simular fechamento do ano
              </button>
              <p id="simular-ajuda" className="field__hint">
                {data.status === 'pending'
                  ? `Disponível quando ${data.pendingCount === 1 ? 'a nota pendente for lançada' : `as ${data.pendingCount} notas pendentes forem lançadas`}.`
                  : needsAck && !ack
                    ? 'Marque a ciência dos casos de desempenho para continuar.'
                    : 'Tudo certo para simular.'}
              </p>
              {closeError && (
                <Notice tone="danger" role="alert">
                  {closeError}
                </Notice>
              )}
              {data.status === 'pending' && data.pendingGroups[0] && (
                <Link className="btn btn--secondary" to={gradesHref(data.class.id, data.pendingGroups[0].disciplineId, data.pendingGroups[0].term, true)}>
                  Resolver pendências <ArrowRight aria-hidden="true" size={18} />
                </Link>
              )}
            </section>
          )}

          <DemoCriteria include={['disciplineAverage', 'overall', 'rounding', 'review', 'reviewWhyDisplayed', 'notOfficial']} />

          <ReopenDialog
            open={reopenOpen}
            classId={data.class.id}
            classLabel={data.class.label}
            onCancel={() => setReopenOpen(false)}
            onDone={(result) => {
              setReopenOpen(false);
              setAck(false);
              setJustClosed(false);
              review.setData(() => result);
            }}
          />
          {explain && (
            <Dialog open onClose={() => setExplain(null)} title={`Média geral de ${explain.student.name}`} size="lg" testId="overall-dialog">
              <OverallCalc
                parts={data.class.disciplines.map((d, i) => ({ name: d.name, average: explain.averages[i]! }))}
                overall={explain.overall}
              />
            </Dialog>
          )}
        </>
      )}
    </>
  );
}
