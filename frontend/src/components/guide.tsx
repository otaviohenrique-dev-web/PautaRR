import { useCallback, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';

const GUIDE_KEY = 'pautarr.guia';
const GUIDE_EVENT = 'pautarr:guia';

function readGuide(): boolean {
  try {
    return localStorage.getItem(GUIDE_KEY) !== 'fechado';
  } catch {
    return true;
  }
}

function writeGuide(open: boolean): void {
  try {
    localStorage.setItem(GUIDE_KEY, open ? 'aberto' : 'fechado');
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
  window.dispatchEvent(new Event(GUIDE_EVENT));
}

function subscribe(notify: () => void) {
  window.addEventListener(GUIDE_EVENT, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(GUIDE_EVENT, notify);
    window.removeEventListener('storage', notify);
  };
}

/** Visibilidade do guia rápido (persistida neste navegador). */
export function useGuide() {
  const open = useSyncExternalStore(subscribe, readGuide, () => true);
  const show = useCallback(() => writeGuide(true), []);
  const hide = useCallback(() => writeGuide(false), []);
  return { open, show, hide };
}

const STEPS = [
  {
    title: '1. Encontre o que falta',
    text: 'O quadro “Onde agir agora” mostra quantas notas faltam e onde. Clique no botão azul para abrir só os alunos com nota em branco.',
  },
  {
    title: '2. Lance e confira',
    text: 'Digite a nota (pode usar vírgula ou ponto) e pressione Enter. A média é recalculada na hora. Use “Como foi calculada?” para ver a conta.',
  },
  {
    title: '3. Feche e imprima',
    text: 'Com todas as notas lançadas, abra Fechamento, leia os casos de “Revisar desempenho”, marque a ciência e simule o fechamento. Depois, imprima o relatório.',
  },
];

export function QuickGuide({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const current = STEPS[step] ?? STEPS[0]!;
  const last = step === STEPS.length - 1;
  return (
    <section className="guide no-print" aria-labelledby="guia-titulo" data-testid="quick-guide">
      <div className="guide__top">
        <p className="guide__eyebrow">
          Guia rápido · passo {step + 1} de {STEPS.length}
        </p>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
          <X aria-hidden="true" size={18} /> Fechar guia
        </button>
      </div>
      <ol className="guide__track" aria-hidden="true">
        {STEPS.map((s, i) => (
          <li key={s.title} className={i <= step ? 'is-active' : undefined} />
        ))}
      </ol>
      <h2 id="guia-titulo" className="guide__title" aria-live="polite">
        {current.title}
      </h2>
      <p className="guide__text">{current.text}</p>
      <div className="guide__actions">
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
          <ArrowLeft aria-hidden="true" size={18} /> Voltar
        </button>
        {last ? (
          <button type="button" className="btn btn--primary btn--sm" onClick={onClose}>
            Entendi, fechar guia
          </button>
        ) : (
          <button type="button" className="btn btn--primary btn--sm" onClick={() => setStep((s) => s + 1)}>
            Próximo <ArrowRight aria-hidden="true" size={18} />
          </button>
        )}
      </div>
      <p className="guide__hint">Você pode reabrir este guia a qualquer momento em Ajuda.</p>
    </section>
  );
}
