// Tela de projetos: lista os vaults do usuário, cria novos, renomeia, duplica
// e permite abrir qualquer repositório existente.

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.tsx'
import { describeError, type GitHubClient, type GitHubRepo, type GitHubUser } from '../lib/github/client.ts'
import {
  createProject,
  duplicateProject,
  isLumenProject,
  markAsProject,
  renameProject,
  toRepoName,
  validateRepoName,
} from '../lib/project/projects.ts'
import { Modal } from '../components/Modal.tsx'
import { BookOpen, Copy, ExternalLink, FolderGit2, Globe, Lock, LogOut, Pencil, Plus, Search, Sparkles, X } from 'lucide-react'
import { Logo, ThemeToggle } from '../components/ui.tsx'

const projectPath = (repo: GitHubRepo) => `/p/${repo.owner.login}/${repo.name}`

/** "há 3 dias", "há 2 horas"... */
function timeAgo(iso: string): string {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000
  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 31536000],
    ['month', 2592000],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]
  for (const [unit, size] of units) if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit)
  return 'agora'
}

type Dialog = { kind: 'create' } | { kind: 'rename'; repo: GitHubRepo } | { kind: 'duplicate'; repo: GitHubRepo } | null

export function ProjectsPage() {
  const { state, signOut } = useAuth()
  if (state.status !== 'signed-in') return null
  return <ProjectsView gh={state.gh} user={state.user} scopeWarning={state.scopeWarning} onSignOut={signOut} />
}

function ProjectsView({
  gh,
  user,
  scopeWarning,
  onSignOut,
}: {
  gh: GitHubClient
  user: GitHubUser
  scopeWarning: string | null
  onSignOut(): void
}) {
  const navigate = useNavigate()
  const [repos, setRepos] = useState<GitHubRepo[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [filter, setFilter] = useState('')

  const load = useCallback(() => {
    setLoadError(null)
    gh.listRepos()
      .then(setRepos)
      .catch((err: unknown) => setLoadError(describeError(err)))
  }, [gh])

  useEffect(() => {
    document.title = 'Projetos · Lumen'
    load()
  }, [load])

  const projects = useMemo(() => (repos ?? []).filter(isLumenProject), [repos])
  const others = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return (repos ?? []).filter((r) => !isLumenProject(r) && (!q || r.full_name.toLowerCase().includes(q)))
  }, [repos, filter])

  /** Substitui (ou adiciona no topo) um repositório na lista, sem recarregar tudo. */
  const upsert = (repo: GitHubRepo, replaceId = repo.id) =>
    setRepos((list) => [repo, ...(list ?? []).filter((r) => r.id !== replaceId && r.id !== repo.id)])

  async function addToProjects(repo: GitHubRepo) {
    try {
      upsert(await markAsProject(gh, repo))
      setNotice(`"${repo.name}" agora aparece nos seus projetos.`)
    } catch (err) {
      setNotice(describeError(err))
    }
  }

  return (
    <div className="projects-page">
      <header className="topbar">
        <span className="brand">
          <Logo size={26} /> Lumen
        </span>
        <span className="topbar-right">
          <ThemeToggle />
          <span className="account">
            <img src={user.avatar_url} alt="" width={26} height={26} />
            <span>{user.login}</span>
          </span>
          <button className="icon-btn" onClick={onSignOut} title="Sair" aria-label="Sair">
            <LogOut size={17} />
          </button>
        </span>
      </header>

      <main className="projects-main">
        {scopeWarning && <p className="banner warning">{scopeWarning}</p>}
        {notice && (
          <p className="banner" role="status">
            {notice}{' '}
            <button className="icon-btn sm" onClick={() => setNotice(null)} aria-label="Fechar aviso">
              <X size={14} />
            </button>
          </p>
        )}

        <section>
          <div className="section-header">
            <div>
              <h1>Seus projetos</h1>
              <p className="muted small">Cada projeto é um repositório no seu GitHub.</p>
            </div>
            <button className="button" onClick={() => setDialog({ kind: 'create' })}>
              <Plus size={16} aria-hidden /> Novo projeto
            </button>
          </div>

          {loadError && (
            <p className="error">
              {loadError}{' '}
              <button className="link-button" onClick={load}>
                Tentar de novo
              </button>
            </p>
          )}
          {!repos && !loadError && <p className="muted">Carregando seus repositórios…</p>}
          {repos && projects.length === 0 && (
            <div className="empty-state">
              <BookOpen size={32} aria-hidden />
              <p>Você ainda não tem projetos Lumen.</p>
              <p className="muted small">Crie um novo ou abra um repositório que você já tem logo abaixo.</p>
            </div>
          )}

          <ul className="project-grid">
            {projects.map((repo) => (
              <li key={repo.id} className="card project-card">
                <Link to={projectPath(repo)} className="project-open">
                  <span className="project-icon" style={{ '--hue': hueOf(repo.name) } as CSSProperties} aria-hidden>
                    {repo.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="project-title">{repo.name}</span>
                  <span className="faint small">{repo.owner.login}</span>
                  {repo.description && <span className="project-desc small">{repo.description}</span>}
                  <span className="project-meta small muted">
                    <Visibility isPrivate={repo.private} />
                    atualizado {timeAgo(repo.pushed_at ?? repo.updated_at)}
                  </span>
                </Link>
                <div className="project-actions">
                  <button
                    className="icon-btn sm"
                    onClick={() => setDialog({ kind: 'rename', repo })}
                    disabled={repo.permissions?.admin === false}
                    title="Renomear"
                    aria-label={`Renomear ${repo.name}`}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon-btn sm"
                    onClick={() => setDialog({ kind: 'duplicate', repo })}
                    title="Duplicar"
                    aria-label={`Duplicar ${repo.name}`}
                  >
                    <Copy size={15} />
                  </button>
                  <a
                    className="icon-btn sm"
                    href={repo.html_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir no GitHub"
                    aria-label={`Abrir ${repo.name} no GitHub`}
                  >
                    <ExternalLink size={15} />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {repos && (
          <section className="other-repos">
            <h2>
              <FolderGit2 size={18} aria-hidden /> Abrir um repositório existente
            </h2>
            <p className="muted small">
              Qualquer repositório com arquivos <code>.md</code> funciona, inclusive um vault do Obsidian.
            </p>
            <div className="search-input">
              <Search size={16} aria-hidden />
              <input
                type="search"
                placeholder="Filtrar repositórios…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                aria-label="Filtrar repositórios"
              />
            </div>
            <ul className="repo-list">
              {others.slice(0, 50).map((repo) => (
                <li key={repo.id}>
                  <span className="repo-name">
                    {repo.full_name} <Visibility isPrivate={repo.private} />
                  </span>
                  <span className="repo-actions">
                    <button className="link-button small" onClick={() => addToProjects(repo)} disabled={repo.permissions?.admin === false}>
                      Adicionar aos projetos
                    </button>
                    <Link className="button secondary small-button" to={projectPath(repo)}>
                      Abrir
                    </Link>
                  </span>
                </li>
              ))}
              {others.length === 0 && <li className="muted small">Nenhum repositório encontrado.</li>}
            </ul>
          </section>
        )}

        <Link to="/demo" className="demo-link">
          <Sparkles size={16} aria-hidden /> Ver o projeto de demonstração
        </Link>
      </main>

      {dialog?.kind === 'create' && (
        <CreateDialog
          gh={gh}
          owner={user.login}
          onClose={() => setDialog(null)}
          onCreated={(repo) => {
            upsert(repo)
            navigate(projectPath(repo))
          }}
        />
      )}
      {dialog?.kind === 'rename' && (
        <RenameDialog
          gh={gh}
          repo={dialog.repo}
          onClose={() => setDialog(null)}
          onRenamed={(repo) => {
            upsert(repo, dialog.repo.id)
            setDialog(null)
            setNotice(`Projeto renomeado para "${repo.name}".`)
          }}
        />
      )}
      {dialog?.kind === 'duplicate' && (
        <DuplicateDialog
          gh={gh}
          repo={dialog.repo}
          owner={user.login}
          onClose={() => setDialog(null)}
          onDuplicated={(repo) => {
            upsert(repo)
            setDialog(null)
            setNotice(`Cópia "${repo.name}" criada. O GitHub pode levar alguns segundos para copiar os arquivos.`)
          }}
        />
      )}
    </div>
  )
}

// ---------- Peças ----------

/** Cor estável (0–360) derivada do nome: cada projeto ganha sua cor de ícone. */
function hueOf(name: string): number {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360
  return h
}

function Visibility({ isPrivate }: { isPrivate: boolean }) {
  return (
    <span className={`badge ${isPrivate ? '' : 'public'}`}>
      {isPrivate ? <Lock size={11} aria-hidden /> : <Globe size={11} aria-hidden />}
      {isPrivate ? 'Privado' : 'Público'}
    </span>
  )
}

// ---------- Diálogos ----------

/** Campo de nome com prévia do nome final do repositório. */
function NameField({ owner, value, onChange, label }: { owner: string; value: string; onChange(v: string): void; label: string }) {
  const repoName = toRepoName(value)
  return (
    <label className="field">
      <span>{label}</span>
      <input autoFocus value={value} onChange={(e) => onChange(e.target.value)} maxLength={100} />
      {value && (
        <span className="muted small">
          Repositório: <code>{`${owner}/${repoName || '…'}`}</code>
        </span>
      )}
    </label>
  )
}

function VisibilityField({ isPrivate, onChange }: { isPrivate: boolean; onChange(v: boolean): void }) {
  return (
    <fieldset className="field">
      <legend>Visibilidade</legend>
      <label className="checkbox">
        <input type="radio" checked={isPrivate} onChange={() => onChange(true)} /> Privado — só você vê (recomendado)
      </label>
      <label className="checkbox">
        <input type="radio" checked={!isPrivate} onChange={() => onChange(false)} /> Público — qualquer pessoa pode ver
      </label>
    </fieldset>
  )
}

function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(describeError(err))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

function CreateDialog({
  gh,
  owner,
  onClose,
  onCreated,
}: {
  gh: GitHubClient
  owner: string
  onClose(): void
  onCreated(repo: GitHubRepo): void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isPrivate, setIsPrivate] = useState(true)
  const { busy, error, setError, run } = useAction()

  return (
    <Modal
      title="Novo projeto"
      submitLabel="Criar projeto"
      busy={busy}
      error={error}
      submitDisabled={!name.trim()}
      onClose={onClose}
      onSubmit={() => {
        const repoName = toRepoName(name)
        const invalid = validateRepoName(repoName)
        if (invalid) return setError(invalid)
        run(async () => onCreated(await createProject(gh, { name: repoName, description, private: isPrivate })))
      }}
    >
      <p className="muted small">Será criado um repositório no seu GitHub com uma nota de boas-vindas.</p>
      <NameField owner={owner} value={name} onChange={setName} label="Nome" />
      <label className="field">
        <span>Descrição (opcional)</span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={350} />
      </label>
      <VisibilityField isPrivate={isPrivate} onChange={setIsPrivate} />
    </Modal>
  )
}

function RenameDialog({
  gh,
  repo,
  onClose,
  onRenamed,
}: {
  gh: GitHubClient
  repo: GitHubRepo
  onClose(): void
  onRenamed(repo: GitHubRepo): void
}) {
  const [name, setName] = useState(repo.name)
  const { busy, error, setError, run } = useAction()
  const repoName = toRepoName(name)

  return (
    <Modal
      title={`Renomear "${repo.name}"`}
      submitLabel="Renomear"
      busy={busy}
      error={error}
      submitDisabled={!repoName || repoName === repo.name}
      onClose={onClose}
      onSubmit={() => {
        const invalid = validateRepoName(repoName)
        if (invalid) return setError(invalid)
        run(async () => onRenamed(await renameProject(gh, repo, repoName)))
      }}
    >
      <NameField owner={repo.owner.login} value={name} onChange={setName} label="Novo nome" />
      <p className="muted small">O GitHub redireciona os links antigos para o nome novo.</p>
    </Modal>
  )
}

function DuplicateDialog({
  gh,
  repo,
  owner,
  onClose,
  onDuplicated,
}: {
  gh: GitHubClient
  repo: GitHubRepo
  owner: string
  onClose(): void
  onDuplicated(repo: GitHubRepo): void
}) {
  const [name, setName] = useState(`${repo.name}-copia`)
  const [isPrivate, setIsPrivate] = useState(repo.private)
  const { busy, error, setError, run } = useAction()

  return (
    <Modal
      title={`Duplicar "${repo.name}"`}
      submitLabel="Duplicar"
      busy={busy}
      error={error}
      submitDisabled={!name.trim()}
      onClose={onClose}
      onSubmit={() => {
        const repoName = toRepoName(name)
        const invalid = validateRepoName(repoName)
        if (invalid) return setError(invalid)
        run(async () => onDuplicated(await duplicateProject(gh, repo, { owner, name: repoName, private: isPrivate })))
      }}
    >
      <p className="muted small">
        Cria um repositório novo com todas as notas atuais (sem o histórico de commits). Para isso o GitHub exige que o original seja
        marcado como <em>template</em>; o Lumen faz isso automaticamente.
      </p>
      <NameField owner={owner} value={name} onChange={setName} label="Nome da cópia" />
      <VisibilityField isPrivate={isPrivate} onChange={setIsPrivate} />
    </Modal>
  )
}
