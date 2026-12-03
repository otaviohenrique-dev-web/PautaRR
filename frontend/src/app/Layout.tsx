import { useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { ClipboardCheck, CircleHelp, House, LogIn, LogOut, Monitor, Moon, PenLine, Sun } from 'lucide-react';
import { BrandLockup } from '../components/Brand';
import { DemoBadge, Dialog, Notice, Spinner } from '../components/ui';
import { useAuth } from './auth';
import { useTheme, type ThemePreference } from './theme';

export function ThemeSelect({ id = 'tema' }: { id?: string }) {
  const { preference, setPreference } = useTheme();
  const Icon = preference === 'dark' ? Moon : preference === 'light' ? Sun : Monitor;
  return (
    <div className="theme-select">
      <label htmlFor={id} className="theme-select__label">
        <Icon aria-hidden="true" size={18} /> Tema
      </label>
      <select id={id} value={preference} onChange={(e) => setPreference(e.target.value as ThemePreference)}>
        <option value="auto">Automático</option>
        <option value="light">Claro</option>
        <option value="dark">Escuro</option>
      </select>
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') {
    return (
      <div className="boot">
        <Spinner label="Carregando a demonstração…" />
      </div>
    );
  }
  if (status === 'anonymous') {
    const back = `${location.pathname}${location.search}`;
    const target = back === '/' || back === '/inicio' ? '/entrar' : `/entrar?voltar=${encodeURIComponent(back)}`;
    return <Navigate to={target} replace />;
  }
  return <>{children}</>;
}

function SessionExpired() {
  const { expired, acknowledgeExpired } = useAuth();
  const [reviewing, setReviewing] = useState(false);
  if (!expired) return null;
  if (reviewing) {
    return (
      <Notice
        tone="danger"
        role="alert"
        className="session-banner no-print"
        title="Sua sessão terminou."
        actions={
          <button type="button" className="btn btn--primary btn--sm" onClick={acknowledgeExpired}>
            <LogIn aria-hidden="true" size={18} /> Entrar novamente
          </button>
        }
      >
        O que estava “Não salvo” não foi registrado. Anote as notas antes de entrar de novo.
      </Notice>
    );
  }
  return (
    <Dialog
      open
      onClose={() => setReviewing(true)}
      title="Sua sessão terminou"
      hideClose
      testId="session-expired"
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={() => setReviewing(true)}>
            Ver o que eu digitei
          </button>
          <button type="button" className="btn btn--primary" onClick={acknowledgeExpired} autoFocus>
            <LogIn aria-hidden="true" size={18} /> Entrar novamente
          </button>
        </>
      }
    >
      <p>
        A demonstração encerra a sessão depois de um tempo sem uso, ao sair ou quando o serviço reinicia. As notas que ainda não
        tinham sido confirmadas <strong>não foram salvas</strong>.
      </p>
      <p>Ao entrar de novo, os dados de exemplo podem voltar ao início.</p>
    </Dialog>
  );
}

const NAV = [
  { to: '/inicio', label: 'Início', icon: House },
  { to: '/lancar-notas', label: 'Lançar notas', icon: PenLine },
  { to: '/fechamento', label: 'Fechamento', icon: ClipboardCheck },
  { to: '/ajuda', label: 'Ajuda', icon: CircleHelp },
];

export function AppLayout() {
  const location = useLocation();
  const isReport = location.pathname.startsWith('/relatorios/');
  return (
    <div className={`app${isReport ? ' app--report' : ''}`}>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <header className="app-header no-print">
        <div className="app-header__top">
          <div className="container app-header__row">
            <Link to="/inicio" className="app-header__brand" aria-label="Pauta RR, notas e fechamento escolar — ir para o início">
              <BrandLockup variant="on-dark" />
            </Link>
            <span className="app-header__school">Escola Técnica Rezende Rammel</span>
            <DemoBadge className="app-header__badge" />
            <div className="app-header__actions">
              <ThemeSelect id="tema-topo" />
              <Link to="/sair" className="btn btn--on-dark btn--sm">
                <LogOut aria-hidden="true" size={18} /> Sair
              </Link>
            </div>
          </div>
        </div>
        <nav className="main-nav" aria-label="Menu principal">
          <ul className="container main-nav__list">
            {NAV.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} className="main-nav__link">
                  <Icon aria-hidden="true" size={22} />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <SessionExpired />
      <main id="conteudo" className="app-main container" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="app-footer no-print">
        <div className="container">
          <p>
            <strong>Pauta RR</strong> — demonstração para a Escola Técnica Rezende Rammel. Dados fictícios e critérios ilustrativos:
            não é o sistema oficial da escola.
          </p>
        </div>
      </footer>
    </div>
  );
}
