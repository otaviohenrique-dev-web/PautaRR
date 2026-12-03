import { describe, expect, it } from 'vitest';
import {
  countLabel,
  formatDate,
  formatDateTime,
  formatTime,
  gradeInputText,
  gradeLabel,
  joinList,
  normalizeSearch,
  termLabel,
  termShort,
} from '../src/lib/format';

describe('formatação para a interface', () => {
  it('mostra o horário no formato "14h32"', () => {
    expect(formatTime(new Date(2026, 11, 3, 14, 32))).toBe('14h32');
    expect(formatTime(new Date(2026, 11, 3, 9, 5))).toBe('09h05');
    expect(formatTime(new Date(2026, 11, 3, 0, 7))).toBe('00h07');
  });

  it('mostra data e "data às hora"', () => {
    const d = new Date(2026, 11, 3, 14, 32);
    expect(formatDate(d)).toBe('03/12/2026');
    expect(formatDateTime(d)).toBe('03/12/2026 às 14h32');
  });

  it('diferencia nota em branco de nota zero', () => {
    expect(gradeLabel(null)).toBe('em branco');
    expect(gradeLabel(0)).toBe('0,0');
    expect(gradeInputText(null)).toBe('');
    expect(gradeInputText(0)).toBe('0,0');
    expect(gradeInputText(75)).toBe('7,5');
    expect(gradeLabel(100)).toBe('10,0');
  });

  it('escreve plurais e listas em português', () => {
    expect(countLabel(1, 'nota', 'notas')).toBe('1 nota');
    expect(countLabel(2, 'nota', 'notas')).toBe('2 notas');
    expect(joinList([])).toBe('');
    expect(joinList(['Ana'])).toBe('Ana');
    expect(joinList(['Ana', 'Bruno'])).toBe('Ana e Bruno');
    expect(joinList(['Português', 'Física', 'Matemática'])).toBe('Português, Física e Matemática');
    expect(termLabel(4)).toBe('4º bimestre');
    expect(termShort(2)).toBe('2º bim.');
  });

  it('busca alunos sem acento e sem diferenciar maiúsculas', () => {
    expect(normalizeSearch('  Kauã OLIVEIRA ')).toBe('kaua oliveira');
    expect(normalizeSearch('Letícia')).toContain('leticia');
  });
});
