/**
 * Símbolo original do Pauta RR: uma pauta de quatro linhas cuja última linha
 * termina em um sinal de conferência, com um pequeno detalhe dourado
 * inspirado na chama. Mesma geometria de public/brand/*.svg.
 */
export const SYMBOL_PATHS = {
  lines: ['M12 15H42', 'M12 25H40', 'M12 35H34'],
  check: 'M12 45H28L35 52L51 28',
  flame: 'M54.5 7.5C57.2 10.8 59 13.9 59 16.9A4.5 4.5 0 0 1 50 16.9C50 13.9 51.8 10.8 54.5 7.5Z',
} as const;

interface BrandSymbolProps {
  /** "on-light": para fundos claros; "on-dark": para fundos azuis/escuros. */
  variant?: 'on-light' | 'on-dark';
  size?: number;
  className?: string;
  title?: string;
}

export function BrandSymbol({ variant = 'on-light', size = 40, className, title }: BrandSymbolProps) {
  const lineColor = variant === 'on-dark' ? '#FFFFFF' : '#08366D';
  const checkColor = variant === 'on-dark' ? '#9CC2FF' : '#1556C7';
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      <g fill="none" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
        {SYMBOL_PATHS.lines.map((d) => (
          <path key={d} d={d} stroke={lineColor} />
        ))}
        <path d={SYMBOL_PATHS.check} stroke={checkColor} />
      </g>
      <path d={SYMBOL_PATHS.flame} fill="#FFC83D" stroke={variant === 'on-dark' ? 'none' : '#D99A00'} strokeWidth={1} />
    </svg>
  );
}

/** Assinatura: símbolo + "Pauta RR" + descritor. */
export function BrandLockup({ variant = 'on-dark', compact = false }: { variant?: 'on-light' | 'on-dark'; compact?: boolean }) {
  return (
    <span className={`brand-lockup brand-lockup--${variant}${compact ? ' brand-lockup--compact' : ''}`}>
      <BrandSymbol variant={variant} size={compact ? 32 : 40} />
      <span className="brand-lockup__text">
        <span className="brand-lockup__name">Pauta RR</span>
        {!compact && <span className="brand-lockup__descriptor">Notas e fechamento escolar</span>}
      </span>
    </span>
  );
}
