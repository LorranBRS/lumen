// Tela de entrada: o usuário cria um token pessoal no GitHub e cola aqui.

import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.tsx'
import { ArrowLeft, ArrowRight, ExternalLink, KeyRound, LoaderCircle, ShieldCheck } from 'lucide-react'
import { Logo, ThemeToggle } from '../components/ui.tsx'

// O link já abre a página do GitHub com o escopo "repo" marcado e o nome "Lumen".
const CLASSIC_TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=repo&description=Lumen'
const FINE_GRAINED_URL = 'https://github.com/settings/personal-access-tokens/new'

export function LoginPage() {
  const { state, signIn } = useAuth()
  const [token, setToken] = useState('')
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(state.status === 'anonymous' ? (state.error ?? null) : null)

  async function onSubmit(event: FormEvent) {
    event.preventDefault() // impede o navegador de recarregar a página ao enviar o formulário
    setBusy(true)
    setError(await signIn(token, remember))
    setBusy(false)
  }

  return (
    <div className="auth-page">
      <Link to="/" className="auth-back">
        <ArrowLeft size={16} aria-hidden /> Voltar
      </Link>
      <div className="auth-corner">
        <ThemeToggle />
      </div>
      <div className="card auth-card">
        <div className="auth-brand">
          <Logo size={40} />
          <h1>Lumen</h1>
        </div>
        <p className="auth-tagline">Entre com um token de acesso do GitHub. Leva um minuto e você só faz isso uma vez por dispositivo.</p>

        <ol className="steps">
          <li>
            <span className="step-num">1</span>
            <div className="step-body">
              <strong>Crie um token de acesso no GitHub</strong>
              <p className="muted small">
                O link abre o GitHub com tudo preenchido. Escolha a validade, clique em <em>Generate token</em> e copie o código.
              </p>
              <a className="button secondary" href={CLASSIC_TOKEN_URL} target="_blank" rel="noopener noreferrer">
                <KeyRound size={16} aria-hidden /> Criar token no GitHub <ExternalLink size={14} aria-hidden />
              </a>
              <details className="small">
                <summary>Prefere um token fine-grained (mais restrito)?</summary>
                <p>
                  Abra{' '}
                  <a href={FINE_GRAINED_URL} target="_blank" rel="noopener noreferrer">
                    esta página
                  </a>{' '}
                  e configure:
                </p>
                <ul>
                  <li>
                    <em>Repository access</em>: <strong>All repositories</strong>
                  </li>
                  <li>
                    <em>Administration</em>: Read and write (criar, renomear e duplicar projetos)
                  </li>
                  <li>
                    <em>Contents</em>: Read and write (ler e salvar notas)
                  </li>
                  <li>
                    <em>Metadata</em>: Read-only
                  </li>
                </ul>
              </details>
            </div>
          </li>
          <li>
            <span className="step-num">2</span>
            <div className="step-body">
              <strong>Cole o token aqui</strong>
              <form onSubmit={onSubmit} className="login-form">
                <input
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="ghp_…  ou  github_pat_…"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="Token pessoal do GitHub"
                />
                <label className="checkbox small">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                  Lembrar neste dispositivo
                </label>
                {error && <p className="error small">{error}</p>}
                <button className="button" type="submit" disabled={busy || !token.trim()}>
                  {busy ? (
                    <>
                      <LoaderCircle size={16} className="spin" aria-hidden /> Verificando…
                    </>
                  ) : (
                    'Entrar'
                  )}
                </button>
              </form>
            </div>
          </li>
        </ol>

        <p className="security-note small">
          <ShieldCheck size={16} aria-hidden className="security-icon" />
          <span>
            O token fica só no seu navegador e é enviado apenas para <code>api.github.com</code>. O Lumen não tem servidor. Você pode
            revogar o token quando quiser em <em>GitHub → Settings → Developer settings</em>.
          </span>
        </p>
      </div>

      <Link to="/demo" className="demo-link">
        Ver uma demonstração sem entrar <ArrowRight size={16} aria-hidden />
      </Link>
    </div>
  )
}
