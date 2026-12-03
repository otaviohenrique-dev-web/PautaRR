import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router';
import { CircleAlert, Eye, EyeOff, LoaderCircle, LogIn, Sparkles } from 'lucide-react';
import { useAuth } from '../app/auth';
import { BrandSymbol } from '../components/Brand';
import { DemoBadge, Notice } from '../components/ui';
import { ApiError, errorMessage } from '../lib/api';
import { useDocumentTitle } from '../lib/hooks';

function safeReturnPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/inicio';
  if (raw.startsWith('/entrar') || raw.startsWith('/sair')) return '/inicio';
  return raw;
}

export function LoginPage() {
  useDocumentTitle('Entrar');
  const { status, config, configError, login } = useAuth();
  const [params] = useSearchParams();
  const location = useLocation();
  const loggedOut = Boolean((location.state as { loggedOut?: boolean } | null)?.loggedOut);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'form' | 'demo' | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  if (status === 'authenticated') return <Navigate to={safeReturnPath(params.get('voltar'))} replace />;

  const authenticate = async (mail: string, pass: string, source: 'form' | 'demo') => {
    setBusy(source);
    setError(null);
    try {
      await login(mail, pass);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'invalid_credentials') {
        setError('E-mail ou senha incorretos. Confira os dados da conta de demonstração abaixo.');
      } else {
        setError(errorMessage(e));
      }
      setBusy(null);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('Preencha o e-mail e a senha.');
      return;
    }
    void authenticate(email, password, 'form');
  };

  /** Acesso rápido: preenche o formulário com a conta pública e usa o mesmo processo de entrada. */
  const enterDemo = () => {
    if (!config?.demoAccount) return;
    setEmail(config.demoAccount.email);
    setPassword(config.demoAccount.password);
    void authenticate(config.demoAccount.email, config.demoAccount.password, 'demo');
  };

  const demoOff = config !== null && !config.demoMode;

  return (
    <div className="login">
      <div className="login__inner">
        <section className="login__brand" aria-labelledby="login-produto">
          <BrandSymbol variant="on-dark" size={88} className="login__symbol" />
          <h1 id="login-produto" className="login__product">
            Pauta RR
          </h1>
          <p className="login__descriptor">Notas e fechamento escolar</p>
          <p className="login__tagline">Do lançamento à média anual, com cada nota explicada.</p>
          <p className="login__school">
            Demonstração para a <strong>Escola Técnica Rezende Rammel</strong>
          </p>
          <DemoBadge className="demo-badge--on-dark" />
        </section>

        <section className="login__card" aria-labelledby="login-titulo">
          <h2 id="login-titulo" className="login__title">
            Entrar
          </h2>
          {loggedOut && (
            <Notice tone="success" role="status">
              Você saiu. A cópia dos dados desta sessão foi descartada.
            </Notice>
          )}
          {demoOff && (
            <Notice tone="warning" title="Acesso de demonstração desativado">
              Este ambiente está com o modo de demonstração desligado.
            </Notice>
          )}
          {configError && (
            <Notice tone="danger" title="Servidor indisponível">
              Não foi possível falar com o servidor. Se a demonstração estava parada, ela pode levar cerca de um minuto para
              acordar. Atualize a página em instantes.
            </Notice>
          )}

          <form className="form" onSubmit={onSubmit} noValidate aria-describedby={error ? errorId : undefined}>
            <div className="field">
              <label htmlFor={emailId} className="field__label">
                E-mail
              </label>
              <input
                id={emailId}
                className="input"
                type="email"
                inputMode="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={error ? true : undefined}
              />
            </div>
            <div className="field">
              <label htmlFor={passwordId} className="field__label">
                Senha
              </label>
              <div className="password">
                <input
                  id={passwordId}
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={error ? true : undefined}
                />
                <button
                  type="button"
                  className="btn btn--ghost btn--sm password__toggle"
                  aria-pressed={showPassword}
                  aria-controls={passwordId}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                  {showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                </button>
              </div>
            </div>
            {error && (
              <p id={errorId} ref={errorRef} tabIndex={-1} className="field-error" role="alert">
                <CircleAlert aria-hidden="true" size={18} /> {error}
              </p>
            )}
            <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy !== null || demoOff}>
              {busy === 'form' ? <LoaderCircle className="spin" aria-hidden="true" size={20} /> : <LogIn aria-hidden="true" size={20} />}
              Entrar
            </button>
          </form>

          {config?.demoAccount && (
            <div className="demo-access">
              <h3 className="demo-access__title">Conta pública de demonstração</h3>
              <p className="demo-access__text">Qualquer visitante pode usar. Os dados são fictícios e cada pessoa recebe uma cópia própria.</p>
              <dl className="demo-access__creds">
                <div>
                  <dt>E-mail</dt>
                  <dd>{config.demoAccount.email}</dd>
                </div>
                <div>
                  <dt>Senha</dt>
                  <dd>{config.demoAccount.password}</dd>
                </div>
              </dl>
              <button type="button" className="btn btn--accent btn--lg btn--block" onClick={enterDemo} disabled={busy !== null}>
                {busy === 'demo' ? <LoaderCircle className="spin" aria-hidden="true" size={20} /> : <Sparkles aria-hidden="true" size={20} />}
                Entrar na demonstração
              </button>
            </div>
          )}
          <p className="login__footnote">
            Não digite dados reais de alunos. Esta demonstração não é o sistema oficial da escola e não tem cadastro nem recuperação
            de senha.
          </p>
        </section>
      </div>
    </div>
  );
}

export function LogoutPage() {
  const { logout } = useAuth();
  const [done, setDone] = useState(false);
  useDocumentTitle('Saindo');
  useEffect(() => {
    let active = true;
    void logout().finally(() => {
      if (active) setDone(true);
    });
    return () => {
      active = false;
    };
  }, [logout]);
  if (!done) {
    return (
      <div className="boot">
        <p className="loading" role="status">
          <LoaderCircle className="spin" aria-hidden="true" size={22} /> Saindo…
        </p>
      </div>
    );
  }
  return <Navigate to="/entrar" replace state={{ loggedOut: true }} />;
}
