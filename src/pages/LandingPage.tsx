// Página inicial: explica o que é o Lumen e leva para a tela de entrada (token).
// Aparece para quem ainda não entrou; quem já entrou vai direto para os projetos
// (mas pode voltar aqui pelo endereço #/sobre).

import { Link } from 'react-router-dom'
import { ArrowRight, FileText, FolderGit2, Globe, Link as LinkIcon, PenLine, Search, ShieldCheck, Sparkles } from 'lucide-react'
import { Logo, ThemeToggle } from '../components/ui.tsx'
import { useAuth } from '../state/AuthContext.tsx'

const REPO_URL = 'https://github.com/LorranBRS/lumen'

/** Marca do GitHub (o lucide não traz ícones de marcas). */
function GitHubMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}

const FEATURES = [
  {
    icon: FileText,
    title: 'Markdown puro',
    text: 'Cada nota é um arquivo .md comum. Abre no Obsidian, no VS Code ou em qualquer editor, e gasta poucos tokens quando você usa as notas com uma IA.',
  },
  {
    icon: FolderGit2,
    title: 'No seu GitHub',
    text: 'As notas ficam num repositório seu (pode ser privado). Cada alteração vira um commit, então você tem o histórico de tudo.',
  },
  {
    icon: LinkIcon,
    title: 'Notas conectadas',
    text: 'Links entre notas com [[nome]], #tags, backlinks ("mencionada em"), fórmulas LaTeX e blocos de destaque, como no Obsidian.',
  },
  {
    icon: PenLine,
    title: 'Editor no navegador',
    text: 'Alterne entre ler e editar com Ctrl+E. Salva com Ctrl+S e também sozinho, sem perder o que você escreveu se a internet cair.',
  },
  {
    icon: Search,
    title: 'Busca rápida',
    text: 'Encontre qualquer palavra em todas as notas com Ctrl+Shift+F, ou abra uma nota pelo nome com Ctrl+O.',
  },
  {
    icon: Globe,
    title: 'Nada para instalar',
    text: 'Funciona no navegador do computador e do celular. Sem servidor, sem VPS, sem Docker e sem mensalidade.',
  },
]

/** Uma "foto" do app feita só com HTML e CSS (acompanha o tema claro/escuro). */
function AppPreview() {
  return (
    <div className="preview" aria-hidden>
      <div className="preview-bar">
        <span />
        <span />
        <span />
      </div>
      <div className="preview-body">
        <div className="preview-side">
          <div className="preview-folder">▾ Cálculo</div>
          <div className="preview-file">Derivadas</div>
          <div className="preview-file active">Limites</div>
          <div className="preview-folder">▸ Eletrônica</div>
          <div className="preview-file root">Bem-vindo</div>
        </div>
        <div className="preview-note">
          <div className="preview-title">Limites</div>
          <div className="preview-tags">
            <span>#cálculo</span>
          </div>
          <p>
            O limite descreve o valor de que <em>f(x)</em> se aproxima quando <em>x</em> tende a <em>a</em>. É a base das{' '}
            <span className="preview-link">derivadas</span>.
          </p>
          <div className="preview-callout">
            <strong>Dica</strong>
            <span>Revise antes da prova. #revisar</span>
          </div>
          <div className="preview-lines">
            <span style={{ width: '92%' }} />
            <span style={{ width: '78%' }} />
            <span style={{ width: '85%' }} />
          </div>
        </div>
      </div>
    </div>
  )
}

export function LandingPage() {
  const { state } = useAuth()
  const signedIn = state.status === 'signed-in'

  // Quem já entrou vê "Meus projetos" no lugar de "Entrar".
  const primary = signedIn ? (
    <Link to="/" className="button big">
      Ir para meus projetos <ArrowRight size={18} aria-hidden />
    </Link>
  ) : (
    <Link to="/entrar" className="button big">
      <GitHubMark /> Entrar com GitHub
    </Link>
  )

  return (
    <div className="landing">
      <header className="landing-top">
        <Link to="/sobre" className="landing-brand">
          <Logo size={28} />
          <span>Lumen</span>
        </Link>
        <nav className="landing-nav">
          <a
            className="icon-btn"
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="Código-fonte no GitHub"
            aria-label="Código-fonte no GitHub"
          >
            <GitHubMark size={17} />
          </a>
          <ThemeToggle />
          {!signedIn && (
            <Link to="/entrar" className="button secondary">
              Entrar
            </Link>
          )}
        </nav>
      </header>

      <main>
        <section className="hero">
          <span className="hero-badge">
            <Sparkles size={14} aria-hidden /> Gratuito e de código aberto
          </span>
          <h1>
            Suas notas em Markdown, <span className="hero-accent">no estilo do Obsidian</span>, direto no navegador.
          </h1>
          <p className="hero-text">
            O Lumen é um app de anotações em que cada nota é um arquivo <code>.md</code> guardado num repositório do{' '}
            <strong>seu próprio GitHub</strong>. Você escreve, organiza em pastas e conecta as notas com links, sem instalar nada.
          </p>
          <div className="hero-actions">
            {primary}
            <Link to="/demo" className="button secondary big">
              Ver demonstração
            </Link>
          </div>
          <p className="faint small">A demonstração não pede login: é só olhar e testar.</p>
          <AppPreview />
        </section>

        <section className="landing-section">
          <h2>O que dá para fazer</h2>
          <div className="feature-grid">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <article key={title} className="feature">
                <span className="feature-icon">
                  <Icon size={20} aria-hidden />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section">
          <h2>Como começar</h2>
          <ol className="start-steps">
            <li>
              <span className="step-num">1</span>
              <div>
                <h3>Entre com o GitHub</h3>
                <p>
                  Clique em <strong>Entrar com GitHub</strong>. Na próxima tela, um link cria um <em>token de acesso</em> (uma senha só para
                  o Lumen) já configurado. É só copiar e colar.
                </p>
              </div>
            </li>
            <li>
              <span className="step-num">2</span>
              <div>
                <h3>Crie ou abra um projeto</h3>
                <p>Cada projeto é um repositório no seu GitHub. Crie um novo ou abra um que você já tem, inclusive um vault do Obsidian.</p>
              </div>
            </li>
            <li>
              <span className="step-num">3</span>
              <div>
                <h3>Escreva</h3>
                <p>
                  Crie notas e pastas, edite e salve. Tudo vai para o seu repositório, e você pode abrir as mesmas notas em qualquer lugar.
                </p>
              </div>
            </li>
          </ol>
        </section>

        <section className="landing-section">
          <div className="trust">
            <ShieldCheck size={22} aria-hidden />
            <div>
              <h3>Seus dados continuam seus</h3>
              <p>
                O Lumen não tem servidor nem banco de dados. O token fica só no seu navegador e é enviado apenas ao próprio GitHub, em
                <code>api.github.com</code>. Você pode revogá-lo quando quiser nas configurações do GitHub.
              </p>
            </div>
          </div>
        </section>

        <section className="landing-cta">
          <h2>Pronto para começar?</h2>
          <div className="hero-actions">
            {primary}
            <Link to="/demo" className="button secondary big">
              Ver demonstração
            </Link>
          </div>
        </section>
      </main>

      <footer className="landing-footer faint small">
        <span>Lumen · licença MIT</span>
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
          Código-fonte no GitHub
        </a>
      </footer>
    </div>
  )
}
