import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  ClipboardCheck,
  Info,
  LoaderCircle,
  Lock,
  TriangleAlert,
  X,
} from 'lucide-react';

/* ---------------- Diálogo (elemento <dialog> nativo) ---------------- */

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg';
  /** Esconde o botão "Fechar" do topo (ex.: confirmação com botões próprios). */
  hideClose?: boolean;
  testId?: string;
}

export function Dialog({ open, onClose, title, children, footer, size = 'md', hideClose = false, testId }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog dialog--${size}`}
      aria-labelledby={titleId}
      data-testid={testId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        const target = returnFocus.current;
        if (target && document.contains(target)) target.focus();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="dialog__inner">
          <div className="dialog__header">
            <h2 id={titleId} className="dialog__title">
              {title}
            </h2>
            {!hideClose && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
                <X aria-hidden="true" size={18} /> Fechar
              </button>
            )}
          </div>
          <div className="dialog__body">{children}</div>
          {footer && <div className="dialog__footer">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
  testId?: string;
}

/** Confirmação com explicação do efeito. Mostra erro sem fechar. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancelar',
  tone = 'primary',
  onConfirm,
  onCancel,
  testId,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setBusy(false);
      setError(null);
    }
  }, [open]);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível concluir. Tente novamente.');
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onCancel()}
      title={title}
      hideClose
      testId={testId}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onCancel} disabled={busy} autoFocus>
            {cancelLabel}
          </button>
          <button type="button" className={`btn ${tone === 'danger' ? 'btn--danger' : 'btn--primary'}`} onClick={confirm} disabled={busy}>
            {busy && <LoaderCircle className="spin" aria-hidden="true" size={18} />}
            {confirmLabel}
          </button>
        </>
      }
    >
      {children}
      {error && (
        <p className="field-error" role="alert">
          <CircleAlert aria-hidden="true" size={18} /> {error}
        </p>
      )}
    </Dialog>
  );
}

/* ---------------- Avisos e etiquetas ---------------- */

type NoticeTone = 'info' | 'success' | 'warning' | 'danger';

const NOTICE_ICONS: Record<NoticeTone, typeof Info> = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
};

export function Notice({
  tone = 'info',
  title,
  children,
  actions,
  role,
  className,
  testId,
}: {
  tone?: NoticeTone;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  role?: 'status' | 'alert';
  className?: string;
  testId?: string;
}) {
  const Icon = NOTICE_ICONS[tone];
  return (
    <div className={`notice notice--${tone}${className ? ` ${className}` : ''}`} role={role} data-testid={testId}>
      <Icon className="notice__icon" aria-hidden="true" size={22} />
      <div className="notice__content">
        {title && <p className="notice__title">{title}</p>}
        {children && <div className="notice__text">{children}</div>}
        {actions && <div className="notice__actions">{actions}</div>}
      </div>
    </div>
  );
}

export type ChipTone = 'pending' | 'review' | 'ok' | 'ready' | 'closed' | 'info';

const CHIP_ICONS: Record<ChipTone, typeof Info> = {
  pending: CircleDashed,
  review: TriangleAlert,
  ok: CircleCheck,
  ready: ClipboardCheck,
  closed: Lock,
  info: Info,
};

export function StatusChip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  const Icon = CHIP_ICONS[tone];
  return (
    <span className={`chip chip--${tone}`}>
      <Icon aria-hidden="true" size={16} />
      <span>{children}</span>
    </span>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  return <span className={`demo-badge${className ? ` ${className}` : ''}`}>Demonstração • Dados fictícios</span>;
}

export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <p className="loading" role="status">
      <LoaderCircle className="spin" aria-hidden="true" size={22} /> {label}
    </p>
  );
}

export function PageHeader({ title, subtitle, aside }: { title: string; subtitle?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {aside && <div className="page-header__aside">{aside}</div>}
    </div>
  );
}
