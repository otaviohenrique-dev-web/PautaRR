import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Printer } from 'lucide-react';
import type { ClosingReviewDTO, StudentReportDTO } from '@shared/api-types';
import { DEMO_RULES, formatTenths, reviewThresholdTenths } from '@shared/rules';
import { BrandSymbol } from '../components/Brand';
import { DemoCriteria } from '../components/Calc';
import { Notice, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { countLabel, formatDateTime, joinList } from '../lib/format';
import { useDocumentTitle, useResource } from '../lib/hooks';
import { closingHref, studentReportHref } from '../lib/links';

const DEMO_MARK = 'DEMONSTRAÇÃO — SEM VALIDADE ESCOLAR';
/** A marca-d'água vai em duas linhas para caber inteira na largura útil do A4. */
const DEMO_MARK_LINES = ['DEMONSTRAÇÃO —', 'SEM VALIDADE ESCOLAR'] as const;
const ILLUSTRATIVE_NOTE = 'Turma, curso, professores e alunos são exemplos ilustrativos.';

function ReportToolbar({ back, backLabel }: { back: string; backLabel: string }) {
  return (
    <div className="report-toolbar no-print">
      <Link className="btn btn--ghost" to={back}>
        <ArrowLeft aria-hidden="true" size={18} /> {backLabel}
      </Link>
      <div className="report-toolbar__print">
        <button type="button" className="btn btn--primary btn--lg" onClick={() => window.print()} data-testid="print-button">
          <Printer aria-hidden="true" size={20} /> Imprimir / Salvar em PDF
        </button>
        <p className="field__hint">Na janela de impressão, escolha a impressora ou “Salvar como PDF”. Papel A4.</p>
      </div>
    </div>
  );
}

function ReportSheet({ children, generatedAt }: { children: ReactNode; generatedAt: string }) {
  return (
    <article className="report-sheet" data-testid="report-sheet">
      <div className="print-watermark" aria-hidden="true">
        {DEMO_MARK_LINES.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </div>
      <header className="report-head">
        <div className="report-head__brand">
          <BrandSymbol variant="on-light" size={40} />
          <div>
            <strong>Pauta RR</strong>
            <span>Notas e fechamento escolar</span>
          </div>
        </div>
        <div className="report-head__school">
          <strong>Escola Técnica Rezende Rammel</strong>
          <span>Demonstração · dados fictícios</span>
        </div>
      </header>
      <p className="report-stamp">{DEMO_MARK}</p>
      {children}
      <footer className="report-foot">
        <p>
          Gerado em {formatDateTime(generatedAt)} pelo Pauta RR (demonstração). Dados fictícios e critérios ilustrativos: não é documento
          oficial da escola. {DEMO_MARK}.
        </p>
      </footer>
    </article>
  );
}

export function ClassReportPage() {
  const { turmaId = '' } = useParams();
  const res = useResource(`relatorio:${turmaId}`, (signal) =>
    api<ClosingReviewDTO>(`/turmas/${encodeURIComponent(turmaId)}/fechamento`, { signal }),
  );
  const data = res.data;
  useDocumentTitle(data ? `Resumo da turma ${data.class.label}` : 'Relatório da turma');
  const threshold = formatTenths(reviewThresholdTenths(DEMO_RULES));

  if (res.error) return <Notice tone="danger" title="Não foi possível abrir o relatório.">{res.error}</Notice>;
  if (!data) return <Spinner label="Montando o relatório…" />;

  return (
    <div className="report">
      <ReportToolbar back={closingHref(data.class.id)} backLabel="Voltar ao fechamento" />
      <ReportSheet generatedAt={data.generatedAt}>
        <h1 className="report-title">
          Resumo da turma {data.class.label} — {data.class.course}
        </h1>
        <p className="report-meta">
          Ano letivo {data.year} · {data.class.studentCount} alunos · Disciplinas: {joinList(data.class.disciplines.map((d) => d.name))}
        </p>
        <p className="report-meta report-meta--note">{ILLUSTRATIVE_NOTE}</p>

        {data.status === 'closed' && data.closing ? (
          <p className="report-status report-status--closed">
            Fechamento simulado em {formatDateTime(data.closing.closedAt)}
            {data.closing.acknowledgedCases > 0 && ` · ciência registrada de ${countLabel(data.closing.acknowledgedCases, 'caso', 'casos')} de desempenho`}.
          </p>
        ) : (
          <p className="report-status report-status--partial">
            Resultado parcial: {data.pendingCount > 0 ? `ainda ${data.pendingCount === 1 ? 'falta 1 nota' : `faltam ${data.pendingCount} notas`}` : 'turma completa'}, fechamento
            ainda não simulado.
          </p>
        )}

        <dl className="report-stats">
          <div>
            <dt>Notas lançadas</dt>
            <dd className="num">
              {data.filledGrades} de {data.totalGrades}
            </dd>
          </div>
          <div>
            <dt>Casos para revisar desempenho</dt>
            <dd className="num">{data.reviewCases.length}</dd>
          </div>
          <div>
            <dt>Situação</dt>
            <dd>{data.status === 'closed' ? 'Fechamento simulado' : data.status === 'ready' ? 'Pronta para fechar' : 'Com pendências'}</dd>
          </div>
        </dl>

        <table className="report-table" data-testid="report-table">
          <caption>Médias anuais por disciplina e média geral</caption>
          <thead>
            <tr>
              <th scope="col">Nº</th>
              <th scope="col">Aluno</th>
              {data.class.disciplines.map((d) => (
                <th key={d.id} scope="col" className="num">
                  {d.name}
                </th>
              ))}
              <th scope="col" className="num">
                Média geral
              </th>
              <th scope="col">Observações</th>
            </tr>
          </thead>
          <tbody>
            {data.students.map((s) => {
              const flagged = data.class.disciplines.filter((d) => s.reviewDisciplineIds.includes(d.id)).map((d) => d.name);
              return (
                <tr key={s.student.id}>
                  <td className="num">{s.student.number}</td>
                  <th scope="row">
                    <Link to={studentReportHref(s.student.id)}>{s.student.name}</Link>
                  </th>
                  {s.averages.map((a, i) => (
                    <td key={data.class.disciplines[i]?.id ?? i} className="num">
                      {a.status === 'complete' ? (a.needsReview ? <strong>{a.displayText}*</strong> : a.displayText) : 'Pendente'}
                    </td>
                  ))}
                  <td className="num">
                    <strong>{s.overall.status === 'complete' ? s.overall.displayText : 'Pendente'}</strong>
                  </td>
                  <td>{flagged.length > 0 ? `Revisar desempenho: ${joinList(flagged)}` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="report-legend">* Média anual abaixo de {threshold}: “Revisar desempenho” (alerta para acompanhamento, não é decisão oficial).</p>

        {data.reviewCases.length > 0 && (
          <section className="report-section">
            <h2>Casos para revisar desempenho</h2>
            <ul>
              {data.reviewCases.map((c) => (
                <li key={`${c.student.id}-${c.discipline.id}`}>
                  <strong>{c.student.name}</strong> — {c.discipline.name}: {c.formula}
                </li>
              ))}
            </ul>
          </section>
        )}
        {data.pendingGroups.length > 0 && (
          <section className="report-section">
            <h2>Pendências</h2>
            <ul>
              {data.pendingGroups.map((g) => (
                <li key={`${g.disciplineId}-${g.term}`}>
                  {g.disciplineName} · {g.term}º bimestre: {joinList(g.students.map((s) => s.name))}
                </li>
              ))}
            </ul>
          </section>
        )}
        <DemoCriteria include={['disciplineAverage', 'overall', 'rounding', 'review', 'notOfficial']} />
      </ReportSheet>
    </div>
  );
}

export function StudentReportPage() {
  const { alunoId = '' } = useParams();
  const res = useResource(`boletim:${alunoId}`, (signal) =>
    api<StudentReportDTO>(`/alunos/${encodeURIComponent(alunoId)}/boletim`, { signal }),
  );
  const data = res.data;
  useDocumentTitle(data ? `Boletim de ${data.student.name}` : 'Boletim');
  const threshold = formatTenths(reviewThresholdTenths(DEMO_RULES));

  if (res.error) return <Notice tone="danger" title="Não foi possível abrir o boletim.">{res.error}</Notice>;
  if (!data) return <Spinner label="Montando o boletim…" />;

  const flagged = data.disciplines.filter((d) => d.average.status === 'complete' && d.average.needsReview);

  return (
    <div className="report">
      <ReportToolbar back={closingHref(data.class.id)} backLabel={`Voltar ao fechamento da turma ${data.class.label}`} />
      <ReportSheet generatedAt={data.generatedAt}>
        <h1 className="report-title">Boletim — {data.student.name}</h1>
        <p className="report-meta">
          Nº {data.student.number} · Turma {data.class.label} · {data.class.course} · Ano letivo {data.year}
        </p>
        <p className="report-meta report-meta--note">{ILLUSTRATIVE_NOTE}</p>
        <p className={`report-status ${data.classStatus === 'closed' ? 'report-status--closed' : 'report-status--partial'}`}>
          {data.classStatus === 'closed' && data.closing
            ? `Turma com fechamento simulado em ${formatDateTime(data.closing.closedAt)}.`
            : 'Turma ainda sem fechamento simulado: resultado parcial.'}
        </p>

        <table className="report-table" data-testid="boletim-table">
          <caption>Notas por bimestre e média anual</caption>
          <thead>
            <tr>
              <th scope="col">Disciplina</th>
              <th scope="col">Professor(a)</th>
              <th scope="col" className="num">
                1º bim.
              </th>
              <th scope="col" className="num">
                2º bim.
              </th>
              <th scope="col" className="num">
                3º bim.
              </th>
              <th scope="col" className="num">
                4º bim.
              </th>
              <th scope="col" className="num">
                Média anual
              </th>
              <th scope="col">Situação</th>
            </tr>
          </thead>
          <tbody>
            {data.disciplines.map((d) => (
              <tr key={d.discipline.id}>
                <th scope="row">{d.discipline.name}</th>
                <td>{d.discipline.teacher}</td>
                {d.terms.map((t, i) => (
                  <td key={i} className="num">
                    {t === null ? 'em branco' : formatTenths(t)}
                  </td>
                ))}
                <td className="num">
                  <strong>{d.average.status === 'complete' ? d.average.displayText : 'Pendente'}</strong>
                </td>
                <td>
                  {d.average.status === 'pending'
                    ? `Pendente (${d.average.missingTerms.map((m) => `${m}º bim.`).join(', ')})`
                    : d.average.needsReview
                      ? 'Revisar desempenho'
                      : 'Média completa'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="report-section report-overall">
          <h2>
            Média geral anual: <span className="num">{data.overall.status === 'complete' ? data.overall.displayText : 'Pendente'}</span>
          </h2>
          <p className="num">Conta: {data.overallFormula}</p>
          <p>Usamos os valores completos das médias das disciplinas e arredondamos só no final.</p>
        </section>

        <section className="report-section">
          <h2>Como cada média foi calculada</h2>
          <ul>
            {data.disciplines.map((d) => (
              <li key={d.discipline.id} className="num">
                {d.discipline.name}: {d.formula}
              </li>
            ))}
          </ul>
        </section>

        {flagged.length > 0 && (
          <section className="report-section">
            <h2>Revisar desempenho</h2>
            <p>
              Média anual abaixo de {threshold} em {joinList(flagged.map((f) => f.discipline.name))}. É um alerta para acompanhamento, mesmo
              com média geral {data.overall.status === 'complete' ? data.overall.displayText : 'pendente'}. Não é decisão de aprovação,
              reprovação, frequência ou recuperação.
            </p>
          </section>
        )}
        <DemoCriteria include={['disciplineAverage', 'overall', 'rounding', 'review', 'notOfficial']} />
      </ReportSheet>
    </div>
  );
}
