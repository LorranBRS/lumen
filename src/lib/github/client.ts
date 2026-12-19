// Cliente mínimo da API REST do GitHub, feito com fetch puro.
//
// O navegador conversa DIRETO com api.github.com (o GitHub libera CORS na API),
// então não existe servidor do Lumen no meio: o token só vai para o GitHub.
//
// Documentação: https://docs.github.com/rest

const API = 'https://api.github.com'

export interface GitHubUser {
  login: string
  name: string | null
  avatar_url: string
  html_url: string
}

export interface GitHubRepo {
  id: number
  name: string
  full_name: string
  owner: { login: string }
  description: string | null
  private: boolean
  is_template: boolean
  html_url: string
  default_branch: string
  updated_at: string
  pushed_at: string | null
  topics?: string[]
  permissions?: { admin: boolean; push: boolean; pull: boolean }
}

export interface TreeEntry {
  path: string
  type: 'blob' | 'tree' | 'commit'
  sha: string
  size?: number
}

/** Erro da API com o código HTTP, para a interface decidir o que mostrar. */
export class GitHubError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Traduz erros comuns do GitHub para mensagens que fazem sentido para o usuário. */
export function describeError(err: unknown): string {
  if (err instanceof GitHubError) {
    switch (err.status) {
      case 401:
        return 'Token inválido ou expirado. Gere um novo token e entre de novo.'
      case 403:
        return /rate limit/i.test(err.message)
          ? 'Limite de requisições do GitHub atingido. Aguarde alguns minutos.'
          : 'O token não tem permissão para esta ação.'
      case 404:
        return 'Não encontrado, ou o token não tem acesso a este repositório.'
      case 422:
        return /already exists/i.test(err.message) ? 'Já existe um repositório com esse nome.' : `Dados inválidos: ${err.message}`
      default:
        return `Erro do GitHub (${err.status}): ${err.message}`
    }
  }
  if (err instanceof TypeError) return 'Sem conexão com o GitHub. Verifique sua internet.'
  return String(err)
}

// ---------- Conversões texto <-> base64 (a API usa base64 para conteúdo de arquivos) ----------

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  // Em blocos, para não estourar o limite de argumentos de String.fromCharCode.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64.replace(/\s/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export const textToBase64 = (text: string) => bytesToBase64(new TextEncoder().encode(text))

// ---------- Cliente ----------

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
}

export class GitHubClient {
  private readonly token: string

  constructor(token: string) {
    this.token = token
  }

  /** Faz uma requisição e devolve o JSON + cabeçalhos. Lança GitHubError se der erro. */
  async request<T>(path: string, { method = 'GET', body }: RequestOptions = {}): Promise<{ data: T; headers: Headers }> {
    const res = await fetch(path.startsWith('http') ? path : API + path, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    })
    if (!res.ok) {
      let message = res.statusText
      try {
        const json = (await res.json()) as { message?: string; errors?: Array<{ message?: string }> }
        message = [json.message, ...(json.errors ?? []).map((e) => e.message)].filter(Boolean).join(' — ') || message
      } catch {
        /* resposta sem JSON */
      }
      throw new GitHubError(res.status, message)
    }
    const data = res.status === 204 ? (undefined as T) : ((await res.json()) as T)
    return { data, headers: res.headers }
  }

  async json<T>(path: string, options?: RequestOptions): Promise<T> {
    return (await this.request<T>(path, options)).data
  }

  /** Percorre todas as páginas de uma listagem (o GitHub devolve no máximo 100 por página). */
  async paginate<T>(path: string, maxPages = 10): Promise<T[]> {
    const items: T[] = []
    let url: string | null = path
    for (let page = 0; url && page < maxPages; page++) {
      const { data, headers }: { data: T[]; headers: Headers } = await this.request<T[]>(url)
      items.push(...data)
      url = /<([^>]+)>;\s*rel="next"/.exec(headers.get('Link') ?? '')?.[1] ?? null
    }
    return items
  }

  // ----- Usuário -----

  /** Valida o token. `scopes` só existe para tokens clássicos (fine-grained não informa). */
  async getUser(): Promise<{ user: GitHubUser; scopes: string[] | null }> {
    const { data, headers } = await this.request<GitHubUser>('/user')
    const header = headers.get('X-OAuth-Scopes')
    return { user: data, scopes: header === null ? null : header.split(',').map((s) => s.trim()).filter(Boolean) }
  }

  // ----- Repositórios -----

  listRepos(): Promise<GitHubRepo[]> {
    return this.paginate<GitHubRepo>('/user/repos?per_page=100&sort=updated')
  }

  getRepo(owner: string, repo: string): Promise<GitHubRepo> {
    return this.json(`/repos/${owner}/${repo}`)
  }

  createRepo(input: { name: string; description?: string; private: boolean }): Promise<GitHubRepo> {
    return this.json('/user/repos', { method: 'POST', body: { ...input, auto_init: false, has_wiki: false } })
  }

  updateRepo(owner: string, repo: string, changes: { name?: string; description?: string; is_template?: boolean }): Promise<GitHubRepo> {
    return this.json(`/repos/${owner}/${repo}`, { method: 'PATCH', body: changes })
  }

  /** Cria um repositório novo copiando os arquivos de um repositório-template. */
  generateFromTemplate(
    owner: string,
    repo: string,
    input: { owner: string; name: string; description?: string; private: boolean },
  ): Promise<GitHubRepo> {
    return this.json(`/repos/${owner}/${repo}/generate`, { method: 'POST', body: { ...input, include_all_branches: false } })
  }

  replaceTopics(owner: string, repo: string, names: string[]): Promise<{ names: string[] }> {
    return this.json(`/repos/${owner}/${repo}/topics`, { method: 'PUT', body: { names } })
  }

  // ----- Arquivos -----

  /** Lista TODOS os arquivos do repositório numa única chamada (árvore recursiva). */
  async getTree(owner: string, repo: string, ref: string): Promise<{ entries: TreeEntry[]; truncated: boolean }> {
    try {
      const data = await this.json<{ tree: TreeEntry[]; truncated: boolean }>(
        `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
      )
      return { entries: data.tree, truncated: data.truncated }
    } catch (err) {
      // 409 = repositório vazio (sem nenhum commit ainda); 404 = branch ainda não existe.
      if (err instanceof GitHubError && (err.status === 409 || err.status === 404)) return { entries: [], truncated: false }
      throw err
    }
  }

  /** Conteúdo bruto de um arquivo, pelo SHA do "blob" (vem da árvore). */
  async getBlob(owner: string, repo: string, sha: string): Promise<Uint8Array> {
    const data = await this.json<{ content: string; encoding: string }>(`/repos/${owner}/${repo}/git/blobs/${sha}`)
    if (data.encoding !== 'base64') return new TextEncoder().encode(data.content)
    return base64ToBytes(data.content)
  }

  /** Cria ou atualiza um arquivo de texto (gera um commit). Funciona até em repositório vazio. */
  putTextFile(owner: string, repo: string, path: string, text: string, message: string, sha?: string) {
    return this.json(`/repos/${owner}/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'PUT',
      body: { message, content: textToBase64(text), ...(sha ? { sha } : {}) },
    })
  }
}
