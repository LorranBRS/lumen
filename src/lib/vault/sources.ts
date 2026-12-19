// "Fontes" de vault: de onde vêm os arquivos de um projeto.
//
// A interface (o "contrato") é a mesma para todas as fontes, então o resto do
// app não precisa saber se as notas vêm do GitHub ou do modo demonstração.
// É o mesmo princípio de uma HAL em embarcados: o código de cima fala com a
// abstração, e cada "driver" implementa o acesso de verdade.

import type { GitHubClient } from '../github/client.ts'
import { CONFIG_PATH, DEFAULT_CONFIG, type ProjectConfig } from '../project/projects.ts'

export interface VaultFileEntry {
  /** Caminho relativo à raiz do vault, com "/". */
  path: string
  /** Identificador do conteúdo (SHA do Git). Muda quando o arquivo muda. */
  sha: string
}

export interface VaultSource {
  /** Nome exibido (ex.: "LorranBRS/minhas-notas"). */
  label: string
  /** Link para ver o repositório no GitHub, se houver. */
  externalUrl?: string
  /** Lista os arquivos visíveis (ignora pastas ocultas como .git, .obsidian, .lumen). */
  listFiles(): Promise<{ files: VaultFileEntry[]; truncated: boolean }>
  readText(file: VaultFileEntry): Promise<string>
  /** URL que o <img> consegue exibir (em repositório privado, a imagem precisa ser baixada com o token). */
  attachmentUrl(file: VaultFileEntry): Promise<string>
  readConfig(): Promise<ProjectConfig>
}

const isHidden = (path: string) => path.split('/').some((part) => part.startsWith('.'))

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
}

// Caches em memória, indexados pelo SHA: se o arquivo não mudou, não baixa de novo.
const textCache = new Map<string, string>()
const urlCache = new Map<string, string>()

// ---------- GitHub ----------

export function gitHubSource(gh: GitHubClient, owner: string, repo: string): VaultSource {
  // A árvore é pedida uma vez só e compartilhada (listFiles e readConfig usam a mesma).
  let treePromise: ReturnType<typeof fetchTree> | null = null

  async function fetchTree() {
    const info = await gh.getRepo(owner, repo)
    return gh.getTree(owner, repo, info.default_branch)
  }

  function loadTree() {
    treePromise ??= fetchTree().catch((err: unknown) => {
      treePromise = null // permite tentar de novo depois de um erro
      throw err
    })
    return treePromise
  }

  return {
    label: `${owner}/${repo}`,
    externalUrl: `https://github.com/${owner}/${repo}`,

    async listFiles() {
      const { entries, truncated } = await loadTree()
      const files = entries.filter((e) => e.type === 'blob' && !isHidden(e.path)).map(({ path, sha }) => ({ path, sha }))
      return { files, truncated }
    },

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
      const entry = (await loadTree()).entries.find((e) => e.path === CONFIG_PATH)
      if (!entry) return DEFAULT_CONFIG
      try {
        return { ...DEFAULT_CONFIG, ...(JSON.parse(await this.readText(entry)) as Partial<ProjectConfig>) }
      } catch {
        return DEFAULT_CONFIG
      }
    },
  }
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

export function demoSource(): VaultSource {
  const strip = (key: string) => key.slice(DEMO_PREFIX.length)
  return {
    label: 'Demonstração',
    async listFiles() {
      const files = [...Object.keys(demoNotes), ...Object.keys(demoAssets)].map((key) => ({ path: strip(key), sha: key }))
      return { files, truncated: false }
    },
    async readText(file) {
      return demoNotes[file.sha] ?? ''
    },
    async attachmentUrl(file) {
      return demoAssets[file.sha] ?? ''
    },
    async readConfig() {
      return DEFAULT_CONFIG
    },
  }
}
