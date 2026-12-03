import type { TermProgressDTO } from '@shared/api-types';

/**
 * Indicador dos quatro bimestres com o mesmo traço do símbolo: uma linha por
 * bimestre, preenchida conforme as notas lançadas. Quando os quatro estão
 * completos, a pauta termina no sinal de conferência. O bimestre em foco
 * ganha o detalhe dourado.
 */
export function PautaProgress({
  progress,
  highlightTerm,
  className,
}: {
  progress: TermProgressDTO[];
  highlightTerm?: number;
  className?: string;
}) {
  const x1 = 8;
  const x2 = 46;
  const ys = [6, 14, 22, 30];
  const complete = progress.length > 0 && progress.every((p) => p.filled === p.total);
  const label = `Progresso por bimestre: ${progress
    .map((p) => `${p.term}º ${p.filled === p.total ? 'completo' : `${p.filled} de ${p.total}`}`)
    .join(', ')}`;

  return (
    <svg
      className={`pauta-progress${className ? ` ${className}` : ''}`}
      viewBox="0 0 64 36"
      width="64"
      height="36"
      role="img"
      aria-label={label}
      focusable="false"
    >
      {progress.map((p, i) => {
        const y = ys[i] ?? 6 + i * 8;
        const ratio = p.total > 0 ? p.filled / p.total : 0;
        const end = x1 + (x2 - x1) * ratio;
        return (
          <g key={p.term}>
            <line x1={x1} y1={y} x2={x2} y2={y} className="pauta-progress__track" />
            {ratio > 0 && (
              <line x1={x1} y1={y} x2={end} y2={y} className={`pauta-progress__fill${ratio === 1 ? ' is-done' : ''}`} />
            )}
            {highlightTerm === p.term && <circle cx={2.5} cy={y} r={2.5} className="pauta-progress__focus" />}
          </g>
        );
      })}
      {complete && <path d="M49 26L53 30L61 17" className="pauta-progress__check" />}
    </svg>
  );
}
