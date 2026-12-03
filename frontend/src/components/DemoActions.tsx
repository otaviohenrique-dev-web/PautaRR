import { useState } from 'react';
import { RotateCcw, LockOpen } from 'lucide-react';
import type { ClosingReviewDTO, OverviewDTO, SessionDTO } from '@shared/api-types';
import { api } from '../lib/api';
import { ConfirmDialog } from './ui';

/** "Reiniciar demonstração": confirma e explica o efeito; afeta só a sessão atual. */
export function ResetDemoButton({
  onDone,
  className = 'btn btn--secondary',
}: {
  onDone: (overview: OverviewDTO) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <RotateCcw aria-hidden="true" size={18} /> Reiniciar demonstração
      </button>
      <ConfirmDialog
        open={open}
        title="Reiniciar a demonstração?"
        confirmLabel="Sim, reiniciar demonstração"
        tone="danger"
        testId="confirm-reset"
        onCancel={() => setOpen(false)}
        onConfirm={async () => {
          const result = await api<{ overview: OverviewDTO; session: SessionDTO }>('/demo/reiniciar', { method: 'POST' });
          setOpen(false);
          onDone(result.overview);
        }}
      >
        <p>
          Todas as notas, o histórico de alterações e os fechamentos simulados <strong>desta sessão</strong> voltam ao exemplo
          inicial. Isso não pode ser desfeito.
        </p>
        <p>Outras pessoas que estejam usando a demonstração não são afetadas.</p>
      </ConfirmDialog>
    </>
  );
}

/** "Reabrir simulação" de uma turma com fechamento simulado. */
export function ReopenDialog({
  classId,
  classLabel,
  open,
  onCancel,
  onDone,
}: {
  classId: string;
  classLabel: string;
  open: boolean;
  onCancel: () => void;
  onDone: (review: ClosingReviewDTO) => void;
}) {
  return (
    <ConfirmDialog
      open={open}
      title={`Reabrir a simulação da turma ${classLabel}?`}
      confirmLabel="Sim, reabrir simulação"
      testId="confirm-reopen"
      onCancel={onCancel}
      onConfirm={async () => {
        const review = await api<ClosingReviewDTO>(`/turmas/${encodeURIComponent(classId)}/fechamento`, { method: 'DELETE' });
        onDone(review);
      }}
    >
      <p>O fechamento simulado é desfeito e a turma volta a aceitar alterações de notas.</p>
      <p>As notas e o histórico continuam como estão. Para concluir de novo, será preciso simular o fechamento outra vez.</p>
    </ConfirmDialog>
  );
}

export function ReopenButton({ onClick, className = 'btn btn--secondary' }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" className={className} onClick={onClick}>
      <LockOpen aria-hidden="true" size={18} /> Reabrir simulação
    </button>
  );
}
