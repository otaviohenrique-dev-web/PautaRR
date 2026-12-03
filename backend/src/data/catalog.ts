/**
 * Cadastro ILUSTRATIVO da demonstração: turmas, cursos, disciplinas,
 * professores e alunos são fictícios. Não representam a oferta real nem
 * pessoas reais da Escola Técnica Rezende Rammel.
 */
import type { ClassInfoDTO, DisciplineDTO, StudentDTO } from '../../../shared/src/api-types.js';

export const SCHOOL_NAME = 'Escola Técnica Rezende Rammel';
export const PRODUCT_NAME = 'Pauta RR';
export const SCHOOL_YEAR = 2026;
/** Bimestre em fechamento na demonstração. */
export const CURRENT_TERM = 4;

export interface CatalogClass {
  id: string;
  label: string;
  course: string;
  courseShort: string;
  disciplines: DisciplineDTO[];
  students: StudentDTO[];
}

function discipline(id: string, name: string, teacher: string, technical = false): DisciplineDTO {
  return { id, name, teacher, technical };
}

function students(classId: string, names: string[]): StudentDTO[] {
  const sorted = [...names].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return sorted.map((name, index) => ({
    id: `${classId}-${String(index + 1).padStart(2, '0')}`,
    number: index + 1,
    name,
  }));
}

export const CLASSES: readonly CatalogClass[] = Object.freeze([
  {
    id: '3a-inf',
    label: '3º A',
    course: 'Técnico em Informática',
    courseShort: 'Informática',
    disciplines: [
      discipline('por', 'Português', 'Helena Duarte'),
      discipline('mat', 'Matemática', 'Ricardo Alves'),
      discipline('fis', 'Física', 'Marta Siqueira'),
      discipline('prw', 'Programação Web', 'Diego Fontes', true),
    ],
    students: students('3a-inf', [
      'Ana Martins',
      'Beatriz Nogueira',
      'Bruno Lima',
      'Caio Ferreira',
      'Camila Rocha',
      'Daniel Souza',
      'Eduarda Castro',
      'Felipe Araújo',
      'Gabriela Pinto',
      'Gustavo Ribeiro',
      'Isabela Freitas',
      'João Pedro Sales',
      'Júlia Mendes',
      'Larissa Teixeira',
      'Lucas Barbosa',
      'Mariana Lopes',
      'Matheus Cardoso',
      'Natália Gomes',
      'Rafael Moreira',
      'Vitória Campos',
    ]),
  },
  {
    id: '2b-ele',
    label: '2º B',
    course: 'Técnico em Eletrotécnica',
    courseShort: 'Eletrotécnica',
    disciplines: [
      discipline('por', 'Português', 'Cláudia Ramos'),
      discipline('mat', 'Matemática', 'Simone Prado'),
      discipline('fis', 'Física', 'Marta Siqueira'),
      discipline('cel', 'Circuitos Elétricos', 'Jorge Medeiros', true),
    ],
    students: students('2b-ele', [
      'Alice Monteiro',
      'Arthur Lacerda',
      'Bianca Correia',
      'Carlos Eduardo Reis',
      'Clara Batista',
      'Davi Nascimento',
      'Enzo Carvalho',
      'Fernanda Dias',
      'Guilherme Pacheco',
      'Heitor Machado',
      'Igor Santana',
      'Laura Fonseca',
      'Leonardo Pires',
      'Lívia Cunha',
      'Manuela Xavier',
      'Miguel Antunes',
      'Pedro Henrique Costa',
      'Rebeca Tavares',
      'Samuel Moura',
      'Sofia Almeida',
    ]),
  },
  {
    id: '1a-mec',
    label: '1º A',
    course: 'Técnico em Mecânica',
    courseShort: 'Mecânica',
    disciplines: [
      discipline('por', 'Português', 'Helena Duarte'),
      discipline('mat', 'Matemática', 'Ricardo Alves'),
      discipline('fis', 'Física', 'Renato Vieira'),
      discipline('dtc', 'Desenho Técnico', 'Lúcia Barros', true),
    ],
    students: students('1a-mec', [
      'Amanda Queiroz',
      'André Luiz Matos',
      'Bernardo Farias',
      'Cecília Moraes',
      'Diogo Rangel',
      'Emanuel Torres',
      'Esther Bezerra',
      'Fábio Junqueira',
      'Giovana Leite',
      'Henrique Coelho',
      'Ingrid Sampaio',
      'Kauã Oliveira',
      'Letícia Brito',
      'Murilo Assis',
      'Nicole Peixoto',
      'Paulo Guimarães',
      'Raquel Dantas',
      'Renan Figueiredo',
      'Thiago Couto',
      'Yasmin Albuquerque',
    ]),
  },
]);

export function findClass(classId: string): CatalogClass | undefined {
  return CLASSES.find((c) => c.id === classId);
}

export function findStudent(studentId: string): { cls: CatalogClass; student: StudentDTO } | undefined {
  for (const cls of CLASSES) {
    const student = cls.students.find((s) => s.id === studentId);
    if (student) return { cls, student };
  }
  return undefined;
}

export function findStudentByName(cls: CatalogClass, name: string): StudentDTO {
  const student = cls.students.find((s) => s.name === name);
  if (!student) throw new Error(`Aluno fictício não encontrado: ${name}`);
  return student;
}

export function classInfo(cls: CatalogClass): ClassInfoDTO {
  return {
    id: cls.id,
    label: cls.label,
    course: cls.course,
    courseShort: cls.courseShort,
    disciplines: cls.disciplines,
    studentCount: cls.students.length,
  };
}

export function gradeKey(classId: string, disciplineId: string, studentId: string, term: number): string {
  return `${classId}|${disciplineId}|${studentId}|${term}`;
}
