import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { ArrowRight, BookOpen, FileText, PenLine, ClipboardCheck } from 'lucide-react';
import type { ClassSummaryDTO, NextActionDTO, OverviewDTO, PendingGroupDTO } from '@shared/api-types';
import { useAuth } from '../app/auth';
import { ResetDemoButton, ReopenButton, ReopenDialog } from '../components/DemoActions';
import { PautaProgress } from '../components/PautaProgress';
import { QuickGuide, useGuide } from '../components/guide';
import { Notice, PageHeader, Spinner, StatusChip } from '../components/ui';
import { api } from '../lib/api';
import { countLabel, formatDateTime, joinList } from '../lib/format';
import { COMPACT_QUERY, useDocumentTitle, useMediaQuery, useResource } from '../lib/hooks';
import { classReportHref, closingHref, gradesHref } from '../lib/links';

function pendingSummary(groups: PendingGroupDTO[]): string {
  return joinList(groups.map((g) => `${g.disciplineName} (${g.term}º bim.)`));
}

function ProgressLine({ filled, total }: { filled: number; total: number }) {
  const pct = total > 0 ? Math.round((filled / total) * 100) : 0;
  return (
    <div className="progress-line" aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

function NextAction({ overview }: { overview: OverviewDTO }) {
  const action: NextActionDTO = overview.nextAction;
  const find = (id: string) => overview.classes.find((c) => c.class.id === id);

  if (action.kind === 'resolve') {
    const summary = find(action.classId);
    const first = action.groups[0];
    if (!summary || !first) return null;
    const teacher = summary.class.disciplines.find((d) => d.id === first.disciplineId)?.teacher;
    const single = action.groups.length === 1;
    const cta = single
      ? `Resolver ${countLabel(first.missing, 'pendência', 'pendências')}`
      : `Resolver ${countLabel(first.missing, 'pendência', 'pendências')} de ${first.disciplineName}`;
    return (
      <section className="next-action" aria-labelledby="proxima-acao" data-testid="next-action">
        <p className="next-action__eyebrow">Onde agir agora</p>
        <h2 id="proxima-acao" className="next-action__title">
          {action.pendingCount === 1 ? 'Falta 1 nota' : `Faltam ${action.pendingCount} notas`} para fechar a turma {summary.class.label}
        </h2>
        <p className="next-action__detail" data-testid="next-action-detail">
          {first.disciplineName} · {first.term}º bimestre · {first.filled} de {first.total} notas lançadas
        </p>
        <ProgressLine filled={first.filled} total={first.total} />
        <p className="next-action__meta">
          {summary.class.course} · Professor(a) responsável: {teacher ?? '—'} · Em branco:{' '}
          {joinList(first.students.map((s) => s.name))}
        </p>
        <div className="next-action__actions">
          <Link className="btn btn--primary btn--lg" to={gradesHref(summary.class.id, first.disciplineId, first.term, true)}>
            {cta} <ArrowRight aria-hidden="true" size={20} />
          </Link>
        </div>
        {!single && (
          <div className="next-action__more">
            <p>Outras pendências desta turma:</p>
            <ul>
              {action.groups.slice(1).map((g) => (
                <li key={`${g.disciplineId}-${g.term}`}>
                  <Link to={gradesHref(summary.class.id, g.disciplineId, g.term, true)}>
                    {g.disciplineName} · {g.term}º bimestre — {countLabel(g.missing, 'nota em branco', 'notas em branco')}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    );
  }

  if (action.kind === 'close') {
    const summary = find(action.classId);
    if (!summary) return null;
    return (
      <section className="next-action next-action--ready" aria-labelledby="proxima-acao" data-testid="next-action">
        <p className="next-action__eyebrow">Onde agir agora</p>
        <h2 id="proxima-acao" className="next-action__title">
          A turma {summary.class.label} está pronta para o fechamento anual
        </h2>
        <p className="next-action__detail">
          {summary.filledGrades} de {summary.totalGrades} notas lançadas
          {action.reviewCount > 0 && ` · ${countLabel(action.reviewCount, 'caso', 'casos')} para revisar desempenho`}
        </p>
        <ProgressLine filled={summary.filledGrades} total={summary.totalGrades} />
        <div className="next-action__actions">
          <Link className="btn btn--primary btn--lg" to={closingHref(summary.class.id)}>
            Revisar e simular o fechamento <ArrowRight aria-hidden="true" size={20} />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="next-action next-action--done" aria-labelledby="proxima-acao" data-testid="next-action">
      <p className="next-action__eyebrow">Tudo em dia</p>
      <h2 id="proxima-acao" className="next-action__title">
        Todas as turmas estão com fechamento simulado
      </h2>
      <p className="next-action__detail">Abra os relatórios ou reabra uma simulação na tabela abaixo.</p>
    </section>
  );
}

function statusChip(s: ClassSummaryDTO) {
  if (s.status === 'closed') return <StatusChip tone="closed">Fechamento simulado</StatusChip>;
  if (s.status === 'ready') return <StatusChip tone="ready">Pronta para fechar</StatusChip>;
  return <StatusChip tone="pending">{s.pendingCount === 1 ? 'Falta 1 nota' : `Faltam ${s.pendingCount} notas`}</StatusChip>;
}

function ClassAction({ s, onReopen }: { s: ClassSummaryDTO; onReopen: (s: ClassSummaryDTO) => void }) {
  const first = s.pendingGroups[0];
  if (s.status === 'pending' && first) {
    return (
      <Link className="btn btn--primary btn--sm" to={gradesHref(s.class.id, first.disciplineId, first.term, true)}>
        <PenLine aria-hidden="true" size={18} /> Resolver pendências<span className="visually-hidden"> da turma {s.class.label}</span>
      </Link>
    );
  }
  if (s.status === 'ready') {
    return (
      <Link className="btn btn--primary btn--sm" to={closingHref(s.class.id)}>
        <ClipboardCheck aria-hidden="true" size={18} /> Simular fechamento<span className="visually-hidden"> da turma {s.class.label}</span>
      </Link>
    );
  }
  return (
    <div className="action-group">
      <Link className="btn btn--secondary btn--sm" to={classReportHref(s.class.id)}>
        <FileText aria-hidden="true" size={18} /> Ver relatório<span className="visually-hidden"> da turma {s.class.label}</span>
      </Link>
      <ReopenButton className="btn btn--ghost btn--sm" onClick={() => onReopen(s)} />
    </div>
  );
}

function current(s: ClassSummaryDTO, term: number) {
  return s.termProgress.find((t) => t.term === term) ?? { term, filled: 0, total: 0 };
}

function ClassTable({ overview, onReopen }: { overview: OverviewDTO; onReopen: (s: ClassSummaryDTO) => void }) {
  const term = overview.currentTerm;
  return (
    <div className="table-wrap">
      <table className="table" data-testid="classes-table">
        <caption className="visually-hidden">Suas turmas: progresso do {term}º bimestre e fechamento anual</caption>
        <thead>
          <tr>
            <th scope="col">Turma</th>
            <th scope="col">Curso</th>
            <th scope="col">Progresso do {term}º bimestre</th>
            <th scope="col">Pendências no ano</th>
            <th scope="col">Fechamento anual</th>
            <th scope="col">Ação</th>
          </tr>
        </thead>
        <tbody>
          {overview.classes.map((s) => {
            const p = current(s, term);
            return (
              <tr key={s.class.id} data-testid={`class-row-${s.class.id}`}>
                <th scope="row" className="cell-strong">
                  {s.class.label}
                </th>
                <td>{s.class.course}</td>
                <td>
                  <div className="progress-cell">
                    <PautaProgress progress={s.termProgress} highlightTerm={term} />
                    <span>
                      <strong className="num">
                        {p.filled} de {p.total}
                      </strong>{' '}
                      notas
                    </span>
                  </div>
                </td>
                <td>
                  {s.pendingCount === 0 ? (
                    'Nenhuma'
                  ) : (
                    <>
                      <strong className="num">{countLabel(s.pendingCount, 'nota', 'notas')}</strong>
                      <span className="cell-note">{pendingSummary(s.pendingGroups)}</span>
                    </>
                  )}
                </td>
                <td>
                  {statusChip(s)}
                  {s.status === 'closed' && s.closedAt && <span className="cell-note">em {formatDateTime(s.closedAt)}</span>}
                  {s.status === 'ready' && s.reviewCount > 0 && (
                    <span className="cell-note">{countLabel(s.reviewCount, 'caso', 'casos')} para revisar</span>
                  )}
                </td>
                <td>
                  <ClassAction s={s} onReopen={onReopen} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ClassCards({ overview, onReopen }: { overview: OverviewDTO; onReopen: (s: ClassSummaryDTO) => void }) {
  const term = overview.currentTerm;
  return (
    <ul className="cards" data-testid="classes-cards">
      {overview.classes.map((s) => {
        const p = current(s, term);
        return (
          <li key={s.class.id} className="card class-card" data-testid={`class-card-${s.class.id}`}>
            <div className="class-card__head">
              <h3 className="class-card__title">
                {s.class.label} <span className="class-card__course">{s.class.course}</span>
              </h3>
              {statusChip(s)}
            </div>
            <div className="progress-cell">
              <PautaProgress progress={s.termProgress} highlightTerm={term} />
              <span>
                <strong className="num">
                  {p.filled} de {p.total}
                </strong>{' '}
                notas no {term}º bimestre
              </span>
            </div>
            <p className="class-card__pending">
              {s.pendingCount === 0
                ? 'Nenhuma pendência no ano.'
                : `Pendências: ${countLabel(s.pendingCount, 'nota', 'notas')} — ${pendingSummary(s.pendingGroups)}`}
            </p>
            {s.status === 'closed' && s.closedAt && <p className="cell-note">Fechamento simulado em {formatDateTime(s.closedAt)}</p>}
            <ClassAction s={s} onReopen={onReopen} />
          </li>
        );
      })}
    </ul>
  );
}

export function HomePage() {
  const { config } = useAuth();
  const term = config?.currentTerm ?? 4;
  useDocumentTitle('Início');
  const location = useLocation();
  const flash = (location.state as { flash?: string } | null)?.flash ?? null;
  const overview = useResource('inicio', (signal) => api<OverviewDTO>('/inicio', { signal }));
  const guide = useGuide();
  const compact = useMediaQuery(COMPACT_QUERY);
  const [message, setMessage] = useState<string | null>(flash);
  const [reopen, setReopen] = useState<ClassSummaryDTO | null>(null);

  useEffect(() => {
    if (flash) setMessage(flash);
  }, [flash]);

  const data = overview.data;

  return (
    <>
      <PageHeader
        title={`Fechamento do ${data?.currentTerm ?? term}º bimestre`}
        subtitle="Onde preciso agir agora? Comece pela próxima ação e confira suas turmas logo abaixo."
        aside={<span className="year-badge">Ano letivo {data?.year ?? config?.year ?? 2026}</span>}
      />
      {message && (
        <Notice tone="success" role="status" testId="home-message">
          {message}
        </Notice>
      )}
      {overview.loading && !data && <Spinner />}
      {overview.error && (
        <Notice
          tone="danger"
          title="Não foi possível carregar as turmas."
          actions={
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => void overview.reload()}>
              Tentar novamente
            </button>
          }
        >
          {overview.error}
        </Notice>
      )}

      {data && (
        <>
          <NextAction overview={data} />
          {guide.open && <QuickGuide onClose={guide.hide} />}

          <section className="section" aria-labelledby="turmas-titulo">
            <h2 id="turmas-titulo" className="section-title">
              Suas turmas
            </h2>
            <p className="section-intro">
              Progresso do {data.currentTerm}º bimestre e situação do fechamento anual. O fechamento anual só é possível com as notas dos
              quatro bimestres. Turmas, cursos e nomes são ilustrativos.
            </p>
            {compact ? (
              <ClassCards overview={data} onReopen={setReopen} />
            ) : (
              <ClassTable overview={data} onReopen={setReopen} />
            )}
          </section>
        </>
      )}

      <section className="section demo-box" aria-labelledby="demo-titulo">
        <h2 id="demo-titulo" className="section-title">
          Sobre esta demonstração
        </h2>
        <p>
          Você está usando uma cópia própria de dados fictícios. Ela é descartada ao sair, quando a sessão expira ou quando o serviço
          reinicia. Os critérios de cálculo são ilustrativos e precisam ser confirmados com a escola.
        </p>
        <div className="demo-box__actions">
          <ResetDemoButton
            onDone={(ov) => {
              overview.setData(() => ov);
              setMessage('Demonstração reiniciada: os dados de exemplo foram restaurados.');
              window.scrollTo({ top: 0 });
            }}
          />
          {!guide.open && (
            <button type="button" className="btn btn--ghost" onClick={guide.show}>
              <BookOpen aria-hidden="true" size={18} /> Abrir guia rápido
            </button>
          )}
          <Link className="btn btn--ghost" to="/ajuda">
            Ajuda e limites da demonstração
          </Link>
        </div>
      </section>

      {reopen && (
        <ReopenDialog
          open
          classId={reopen.class.id}
          classLabel={reopen.class.label}
          onCancel={() => setReopen(null)}
          onDone={() => {
            const label = reopen.class.label;
            setReopen(null);
            void overview.reload();
            setMessage(`Simulação reaberta: a turma ${label} aceita alterações de notas novamente.`);
          }}
        />
      )}
    </>
  );
}
