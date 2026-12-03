/**
 * Sessões em memória. Cada login cria uma sessão com uma CÓPIA
 * independente das notas de exemplo. Nada é gravado em disco: sair,
 * expirar ou reiniciar o serviço descarta a cópia.
 */
import { randomBytes } from 'node:crypto';

export interface GradeCell {
  value: number | null;
  version: number;
  updatedAt: string | null;
}

export interface Closing {
  closedAt: string;
  acknowledgedCases: number;
}

export interface HistoryEntry {
  id: string;
  at: string;
  kind: 'edit' | 'undo';
  classId: string;
  disciplineId: string;
  studentId: string;
  term: number;
  before: number | null;
  after: number | null;
  undone: boolean;
  undoOf: string | null;
}

export interface LastChange {
  before: number | null;
  after: number | null;
  at: string;
}

export interface SessionData {
  grades: Map<string, GradeCell>;
  closings: Map<string, Closing>;
  history: HistoryEntry[];
  historySeq: number;
  lastChanges: Map<string, LastChange>;
  /** Última turma em que a pessoa agiu (orienta a "próxima ação"). */
  lastActivityClassId: string | null;
}

export interface Session {
  id: string;
  createdAt: number;
  lastSeenAt: number;
  /** Limite absoluto, independente do uso. */
  expiresAt: number;
  data: SessionData;
}

export interface SessionStoreOptions {
  /** Expira após este tempo sem uso. */
  idleMs: number;
  /** Duração máxima de uma sessão. */
  maxAgeMs: number;
  /** Teto de sessões simultâneas (protege a memória do servidor). */
  maxSessions: number;
  now?: () => number;
}

export function createSessionData(seed: ReadonlyMap<string, number | null>): SessionData {
  const grades = new Map<string, GradeCell>();
  for (const [key, value] of seed) grades.set(key, { value, version: 0, updatedAt: null });
  return {
    grades,
    closings: new Map(),
    history: [],
    historySeq: 0,
    lastChanges: new Map(),
    lastActivityClassId: null,
  };
}

export class SessionStore {
  private readonly sessions = new Map<string, Session>();
  private readonly now: () => number;

  constructor(
    private readonly options: SessionStoreOptions,
    private readonly seed: ReadonlyMap<string, number | null>,
  ) {
    this.now = options.now ?? Date.now;
  }

  get size(): number {
    return this.sessions.size;
  }

  get idleMs(): number {
    return this.options.idleMs;
  }

  create(): Session {
    this.sweep();
    while (this.sessions.size >= this.options.maxSessions) this.evictLeastRecent();
    const now = this.now();
    const session: Session = {
      id: randomBytes(32).toString('base64url'),
      createdAt: now,
      lastSeenAt: now,
      expiresAt: now + this.options.maxAgeMs,
      data: createSessionData(this.seed),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  /** Devolve a sessão válida e renova o prazo de inatividade. */
  touch(id: string): Session | undefined {
    const session = this.sessions.get(id);
    if (!session) return undefined;
    if (this.isExpired(session)) {
      this.sessions.delete(id);
      return undefined;
    }
    session.lastSeenAt = this.now();
    return session;
  }

  destroy(id: string): void {
    this.sessions.delete(id);
  }

  /** Restaura os dados de exemplo apenas desta sessão. */
  reset(session: Session): void {
    session.data = createSessionData(this.seed);
  }

  idleExpiresAt(session: Session): number {
    return Math.min(session.lastSeenAt + this.options.idleMs, session.expiresAt);
  }

  isExpired(session: Session): boolean {
    const now = this.now();
    return now >= session.expiresAt || now - session.lastSeenAt >= this.options.idleMs;
  }

  /** Descarta sessões expiradas. Retorna quantas foram removidas. */
  sweep(): number {
    let removed = 0;
    for (const [id, session] of this.sessions) {
      if (this.isExpired(session)) {
        this.sessions.delete(id);
        removed++;
      }
    }
    return removed;
  }

  private evictLeastRecent(): void {
    let oldest: Session | undefined;
    for (const session of this.sessions.values()) {
      if (!oldest || session.lastSeenAt < oldest.lastSeenAt) oldest = session;
    }
    if (oldest) this.sessions.delete(oldest.id);
  }
}
