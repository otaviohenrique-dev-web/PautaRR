export function gradesHref(classId: string, disciplineId: string, term: number, pendingOnly = false): string {
  const params = new URLSearchParams({ turma: classId, disciplina: disciplineId, bimestre: String(term) });
  if (pendingOnly) params.set('filtro', 'pendentes');
  return `/lancar-notas?${params.toString()}`;
}

export function closingHref(classId: string): string {
  return `/fechamento?turma=${encodeURIComponent(classId)}`;
}

export function classReportHref(classId: string): string {
  return `/relatorios/turma/${encodeURIComponent(classId)}`;
}

export function studentReportHref(studentId: string): string {
  return `/relatorios/aluno/${encodeURIComponent(studentId)}`;
}
