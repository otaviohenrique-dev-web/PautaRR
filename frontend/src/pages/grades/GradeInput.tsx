import { useId, type KeyboardEvent } from 'react';
import { CircleAlert, CircleCheck, LoaderCircle, RefreshCw } from 'lucide-react';
import type { GradeCellDTO } from '@shared/api-types';
import { formatTenths } from '@shared/rules';
import { formatTime, gradeInputText } from '../../lib/format';
import type { CellState } from './useGradeEditor';

export type MoveDirection = 'next' | 'prev';

interface GradeInputProps {
  studentName: string;
  term: number;
  server: GradeCellDTO;
  cell: CellState;
  locked: boolean;
  large?: boolean;
  inputRef: (el: HTMLInputElement | null) => void;
  onDraft: (text: string) => void;
  onCommit: (text: string) => boolean;
  onRetry: () => void;
  onRevert: () => void;
  onMove: (direction: MoveDirection) => void;
}

/**
 * Campo de nota editável. Enter salva e vai para o próximo aluno; Tab segue a
 * ordem normal (e também salva); Shift+Enter e as setas ↑/↓ navegam; Esc
 * desfaz o que foi digitado e ainda não foi salvo.
 */
export function GradeInput({
  studentName,
  term,
  server,
  cell,
  locked,
  large = false,
  inputRef,
  onDraft,
  onCommit,
  onRetry,
  onRevert,
  onMove,
}: GradeInputProps) {
  const statusId = useId();
  const status = cell.status;
  const registered = server.value;
  const correction = server.lastChange && server.lastChange.before !== null && server.lastChange.before !== server.lastChange.after;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (locked) return;
    const text = event.currentTarget.value;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (onCommit(text)) onMove(event.shiftKey ? 'prev' : 'next');
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (onCommit(text)) onMove(event.key === 'ArrowDown' ? 'next' : 'prev');
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onRevert();
    }
  };

  return (
    <div className={`grade-input grade-input--${status}${large ? ' grade-input--large' : ''}${cell.draft === '' ? ' is-empty' : ''}`}>
      <input
        ref={inputRef}
        className="grade-input__field num"
        type="text"
        inputMode="decimal"
        enterKeyHint="next"
        autoComplete="off"
        spellCheck={false}
        aria-label={`Nota do ${term}º bimestre de ${studentName}`}
        aria-describedby={statusId}
        aria-invalid={status === 'invalid' || undefined}
        readOnly={locked}
        aria-readonly={locked || undefined}
        value={cell.draft}
        placeholder={locked ? '' : 'em branco'}
        onChange={(e) => onDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          if (!locked) onCommit(e.currentTarget.value);
        }}
        data-testid={`grade-input-${studentName}`}
      />
      <div id={statusId} className="grade-input__status" data-testid={`grade-status-${studentName}`}>
        {status === 'saving' && (
          <span className="save-state save-state--saving">
            <LoaderCircle className="spin" aria-hidden="true" size={16} /> Salvando…
          </span>
        )}
        {status === 'saved' && cell.savedAt && (
          <span className="save-state save-state--saved">
            <CircleCheck aria-hidden="true" size={16} /> Salvo às {formatTime(cell.savedAt)}
          </span>
        )}
        {(status === 'invalid' || status === 'error' || status === 'expired') && cell.message && (
          <span className="save-state save-state--error" role="alert">
            <CircleAlert aria-hidden="true" size={16} /> {cell.message}
          </span>
        )}
        {status === 'error' && (
          <button type="button" className="btn btn--secondary btn--sm save-state__retry" onClick={onRetry}>
            <RefreshCw aria-hidden="true" size={16} /> Tentar novamente
          </button>
        )}
        {status === 'dirty' && <span className="save-state">Não salva ainda · Enter para salvar</span>}
        {(status === 'dirty' || status === 'invalid' || status === 'error') && registered !== null && cell.draft !== gradeInputText(registered) && (
          <span className="save-state save-state--muted">Registrada: {formatTenths(registered)} · Esc volta</span>
        )}
        {(status === 'idle' || status === 'saved') && correction && server.lastChange && (
          <span className="save-state save-state--muted" data-testid={`grade-before-${studentName}`}>
            Antes: {formatTenths(server.lastChange.before)}
          </span>
        )}
        {locked && <span className="save-state save-state--muted">Bloqueada (fechamento simulado)</span>}
      </div>
    </div>
  );
}
