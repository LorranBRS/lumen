// Rotas internas de um vault. Cada projeto tem um prefixo próprio
// (ex.: "/p/LorranBRS/minhas-notas" ou "/demo"), então as rotas são
// criadas por uma "fábrica" que recebe esse prefixo.

/** Codifica cada pedaço do caminho (espaços, acentos...) mantendo as barras. */
export const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/')

export interface VaultRoutes {
  /** Prefixo do projeto, ex.: "/p/dono/repo". */
  base: string
  home: string
  note(id: string, heading?: string | null): string
  tag(tag: string): string
  /** Anexo (imagem, PDF...). */
  file(path: string): string
  /** Nota que ainda não existe (link quebrado). */
  missing(target: string): string
}

export function makeRoutes(base: string): VaultRoutes {
  return {
    base,
    home: base || '/',
    note(id, heading) {
      const path = `${base}/note/${encodePath(id)}`
      return heading ? `${path}?h=${encodeURIComponent(heading)}` : path
    },
    tag: (tag) => `${base}/tag/${encodePath(tag)}`,
    file: (path) => `${base}/file/${encodePath(path)}`,
    missing: (target) => `${base}/missing/${encodeURIComponent(target)}`,
  }
}
