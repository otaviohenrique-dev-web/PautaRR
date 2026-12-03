import { formatTenths } from '@shared/rules';

/** "14h32" no fuso do navegador. */
export function formatTime(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  const parts = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}h${minute}`;
}

/** "03/12/2026". */
export function formatDate(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

/** "03/12/2026 às 14h32". */
export function formatDateTime(iso: string | Date): string {
  return `${formatDate(iso)} às ${formatTime(iso)}`;
}

/** Valor do campo de nota a partir do valor confirmado (null → vazio). */
export function gradeInputText(value: number | null): string {
  return value === null ? '' : formatTenths(value);
}

/** Nota para leitura: 7,5 ou "em branco". */
export function gradeLabel(value: number | null): string {
  return value === null ? 'em branco' : formatTenths(value);
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

/** "1 nota" / "2 notas". */
export function countLabel(count: number, singular: string, pluralForm: string): string {
  return `${count} ${plural(count, singular, pluralForm)}`;
}

export function termLabel(term: number): string {
  return `${term}º bimestre`;
}

export function termShort(term: number): string {
  return `${term}º bim.`;
}

/** Lista em português: "A", "A e B", "A, B e C". */
export function joinList(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

/** Busca sem acento e sem diferenciar maiúsculas. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
