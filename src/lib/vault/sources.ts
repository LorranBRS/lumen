// "Fontes" de vault: de onde vêm (e para onde vão) os arquivos de um projeto.
//
// A interface (o "contrato") é a mesma para todas as fontes, então o resto do
// app não precisa saber se as notas vêm do GitHub ou do modo demonstração.
// É o mesmo princípio de uma HAL em embarcados: o código de cima fala com a
// abstração, e cada "driver" implementa o acesso de verdade.

import { GitHubError, type GitHubClient, type GitTreeInput, type TreeEntry } from '../github/client.ts'
import { CONFIG_PATH, DEFAULT_CONFIG, type ProjectConfig } from '../project/projects.ts'

export interface VaultFileEntry {
  /** Caminho relativo à raiz do repositório, com "/". */
  path: string
  /** Identificador do conteúdo (SHA do Git). Muda quando o arquivo muda. */
  sha: string
  /** Permissões do arquivo no Git (normalmente "100644"). */
  mode?: string
}

/** Retrato dos arquivos do projeto num momento (inclui arquivos ocultos como .gitkeep). */
export interface VaultListing {
  files: VaultFileEntry[]
  /** Pastas existentes (inclusive vazias, que no Git só existem com um .gitkeep dentro). */
  folders: string[]
  /** true se o repositório é grande demais e o GitHub não listou tudo. */
  truncated: boolean
}

/** Uma mudança dentro de um commit. */
export type FileChange =
  | { kind: 'write'; path: string; content: string }
  /** Cria `path` com o mesmo conteúdo de um arquivo existente (sem baixar/reenviar). */
  | { kind: 'copy'; path: string; from: VaultFileEntry }
  | { kind: 'delete'; path: string }

export interface VaultSource {
  /** Identificador único do projeto (usado para guardar rascunhos no navegador). */
  id: string
  /** Nome exibido (ex.: "LorranBRS/minhas-notas"). */
  label: string
  /** true se as mudanças ficam gravadas de verdade (GitHub). A demonstração vive só na memória. */
  persistent: boolean
  /** Link para ver o repositório no GitHub, se houver. */
  externalUrl?: string
  /** Link para ver/editar um arquivo direto no GitHub. */
  editUrl?(path: string): string
  load(): Promise<VaultListing>
  readText(file: VaultFileEntry): Promise<string>
  /** URL que o <img> consegue exibir (em repositório privado, a imagem precisa ser baixada com o token). */
  attachmentUrl(file: VaultFileEntry): Promise<string>
  readConfig(): Promise<ProjectConfig>
  /** Grava várias mudanças como UM commit e devolve a nova listagem. */
  commit(changes: FileChange[], message: string): Promise<VaultListing>
}

/** Arquivo/pasta oculto (.git, .obsidian, .lumen, .gitkeep...): não aparece na interface. */
export const isHiddenPath = (path: string) => path.split('/').some((part) => part.startsWith('.'))

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
  pdf: 'application/pdf',
}

// Caches em memória, indexados pelo SHA: se o arquivo não mudou, não baixa de novo.
const textCache = new Map<string, string>()
const urlCache = new Map<string, string>()

/** Converte a árvore do Git na listagem que o Lumen usa. */
function toListing(entries: TreeEntry[], truncated: boolean): VaultListing {
  return {
    files: entries.filter((e) => e.type === 'blob').map(({ path, sha, mode }) => ({ path, sha, mode })),
    folders: entries.filter((e) => e.type === 'tree').map((e) => e.path),
    truncated,
  }
}

// ---------- GitHub ----------

export function gitHubSource(gh: GitHubClient, owner: string, repo: string): VaultSource {
  // Estado da branch: o commit em que estamos "em cima". Cada commit novo do Lumen
  // usa este como pai; se alguém mudar o repositório por fora, o GitHub recusa
  // (em vez de sobrescrever o trabalho da outra pessoa).
  let branch: string | null = null
  let head: { commitSha: string; treeSha: string } | null = null
  let listingPromise: Promise<VaultListing> | null = null

  async function fetchListing(): Promise<VaultListing> {
    branch ??= (await gh.getRepo(owner, repo)).default_branch
    head = await gh.getBranchHead(owner, repo, branch)
    if (!head) return { files: [], folders: [], truncated: false } // repositório vazio
    const { entries, truncated } = await gh.getTree(owner, repo, head.treeSha)
    return toListing(entries, truncated)
  }

  function load() {
    // Compartilha a mesma requisição entre quem pedir ao mesmo tempo (load e readConfig).
    listingPromise ??= fetchListing().catch((err: unknown) => {
      listingPromise = null // permite tentar de novo depois de um erro
      throw err
    })
    return listingPromise
  }

  const source: VaultSource = {
    id: `github:${owner}/${repo}`,
    label: `${owner}/${repo}`,
    persistent: true,
    externalUrl: `https://github.com/${owner}/${repo}`,
    editUrl: (path) => `https://github.com/${owner}/${repo}/edit/${branch ?? 'main'}/${path.split('/').map(encodeURIComponent).join('/')}`,
    load,

    async readText(file) {
      const cached = textCache.get(file.sha)
      if (cached !== undefined) return cached
      const text = new TextDecoder().decode(await gh.getBlob(owner, repo, file.sha))
      textCache.set(file.sha, text)
      return text
    },

    async attachmentUrl(file) {
      const cached = urlCache.get(file.sha)
      if (cached) return cached
      const bytes = await gh.getBlob(owner, repo, file.sha)
      const ext = file.path.split('.').pop()?.toLowerCase() ?? ''
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: MIME[ext] ?? 'application/octet-stream' }))
      urlCache.set(file.sha, url)
      return url
    },

    async readConfig() {
      const entry = (await load()).files.find((e) => e.path === CONFIG_PATH)
      if (!entry) return DEFAULT_CONFIG
      try {
        return { ...DEFAULT_CONFIG, ...(JSON.parse(await source.readText(entry)) as Partial<ProjectConfig>) }
      } catch {
        return DEFAULT_CONFIG
      }
    },

    async commit(changes, message) {
      await load()
      if (!branch) throw new Error('Branch desconhecida.')

      if (!head) {
        // Repositório vazio: a API Git não funciona sem um primeiro commit, então
        // criamos os arquivos um a um pela API de conteúdos.
        const writes = changes.filter((c): c is Extract<FileChange, { kind: 'write' }> => c.kind === 'write')
        if (writes.length !== changes.length) throw new Error('Repositório vazio: crie uma nota primeiro.')
        for (const w of writes) await gh.putTextFile(owner, repo, w.path, w.content, message)
      } else {
        const entries: GitTreeInput[] = changes.map((c) => {
          if (c.kind === 'write') return { path: c.path, mode: '100644', type: 'blob', content: c.content }
          if (c.kind === 'copy') return { path: c.path, mode: c.from.mode ?? '100644', type: 'blob', sha: c.from.sha }
          return { path: c.path, mode: '100644', type: 'blob', sha: null }
        })
        const tree = await gh.createTree(owner, repo, head.treeSha, entries)
        const commit = await gh.createCommit(owner, repo, message, tree, head.commitSha)
        try {
          await gh.updateBranch(owner, repo, branch, commit)
        } catch (err) {
          if (err instanceof GitHubError && err.status === 422)
            throw new Error('O repositório foi alterado em outro lugar. Recarregue a página para pegar a versão mais nova.')
          throw err
        }
      }

      listingPromise = null
      return load()
    },
  }
  return source
}

// ---------- Demonstração (notas de exemplo embutidas no site) ----------

// import.meta.glob é um recurso do Vite: inclui no build os arquivos que casam com o padrão.
const demoNotes = import.meta.glob('../../demo-vault/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const demoAssets = import.meta.glob('../../demo-vault/**/*.{png,jpg,jpeg,gif,webp,svg}', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>
const DEMO_PREFIX = '../../demo-vault/'

/**
 * Na demonstração as mudanças ficam só na memória do navegador (somem ao recarregar).
 * Serve para experimentar o Lumen sem conta.
 */
export function demoSource(): VaultSource {
  // sha -> conteúdo (texto ou URL do arquivo)
  const blobs = new Map<string, { text?: string; url?: string }>()
  // caminho -> sha
  const tree = new Map<string, string>()
  let counter = 0

  for (const [key, text] of Object.entries(demoNotes)) {
    blobs.set(key, { text })
    tree.set(key.slice(DEMO_PREFIX.length), key)
  }
  for (const [key, url] of Object.entries(demoAssets)) {
    blobs.set(key, { url })
    tree.set(key.slice(DEMO_PREFIX.length), key)
  }

  function listing(): VaultListing {
    const files = [...tree].map(([path, sha]) => ({ path, sha }))
    const folders = new Set<string>()
    for (const { path } of files) {
      const parts = path.split('/')
      for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join('/'))
    }
    return { files, folders: [...folders], truncated: false }
  }

  return {
    id: 'demo',
    label: 'Demonstração',
    persistent: false,
    async load() {
      return listing()
    },
    async readText(file) {
      return blobs.get(file.sha)?.text ?? ''
    },
    async attachmentUrl(file) {
      return blobs.get(file.sha)?.url ?? ''
    },
    async readConfig() {
      return DEFAULT_CONFIG
    },
    async commit(changes) {
      for (const c of changes) {
        if (c.kind === 'delete') tree.delete(c.path)
        else if (c.kind === 'copy') tree.set(c.path, c.from.sha)
        else {
          const sha = `demo-${++counter}`
          blobs.set(sha, { text: c.content })
          tree.set(c.path, sha)
        }
      }
      return listing()
    },
  }
}
