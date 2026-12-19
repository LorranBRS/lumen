// Resolução de [[links]] seguindo as regras do Obsidian:
//  - [[Limites]]          -> procura uma nota chamada "Limites" em QUALQUER pasta
//  - [[Calculo/Limites]]  -> procura pelo caminho (ou pelo final do caminho)
//  - comparação sem diferenciar maiúsculas/minúsculas
//  - se houver mais de uma nota com o mesmo nome, prefere a da mesma pasta
//    e, depois, a de caminho mais curto
//  - também aceita os "aliases" definidos no frontmatter

import type { NoteMeta, VaultManifest } from './types.ts'

export interface Backlink {
  /** Nota que contém o link. */
  from: NoteMeta
}

export interface VaultIndex {
  manifest: VaultManifest
  notes: NoteMeta[]
  byId: Map<string, NoteMeta>
  /** Resolve o alvo de um [[link]] para o id de uma nota (ou null se não existir). */
  resolveNote(target: string, fromId?: string): string | null
  /** Resolve o alvo de um ![[embed]] para um anexo (imagem, PDF...). */
  resolveAttachment(target: string, fromId?: string): string | null
  /** Notas que apontam para a nota informada. */
  backlinks(id: string): NoteMeta[]
  /** Todas as tags com a contagem de notas. */
  tags: Array<{ tag: string; count: number }>
}

const lower = (s: string) => s.toLowerCase()
const folderOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '')
const basenameOf = (path: string) => path.split('/').pop() ?? path

/** Normaliza o texto do link: tira "./", "/" inicial e a extensão ".md". */
function cleanTarget(target: string): string {
  return target.trim().replace(/^\.?\//, '').replace(/\.md$/i, '')
}

/** Escolhe o melhor candidato quando vários casam com o mesmo nome. */
function pickBest(candidates: string[], fromId?: string): string | null {
  if (candidates.length === 0) return null
  if (candidates.length === 1) return candidates[0]
  const fromFolder = fromId ? folderOf(fromId) : null
  const sameFolder = candidates.find((c) => folderOf(c) === fromFolder)
  if (sameFolder) return sameFolder
  return [...candidates].sort((a, b) => a.length - b.length || a.localeCompare(b))[0]
}

/** Agrupa valores por chave, ex.: nome do arquivo -> [caminhos]. */
function multiMap(entries: Array<[string, string]>): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const [key, value] of entries) {
    const list = map.get(key)
    if (list) list.push(value)
    else map.set(key, [value])
  }
  return map
}

/** Busca por caminho exato ou por "final de caminho" (ex.: "Calculo/Limites"). */
function findByPath(paths: string[], target: string): string[] {
  const t = lower(target)
  const exact = paths.filter((p) => lower(p) === t)
  if (exact.length) return exact
  return paths.filter((p) => lower(p).endsWith('/' + t))
}

/** Monta as estruturas de consulta a partir do manifesto (roda uma vez, no carregamento). */
export function buildVaultIndex(manifest: VaultManifest): VaultIndex {
  const notes = [...manifest.notes].sort((a, b) => a.id.localeCompare(b.id, 'pt-BR'))
  const byId = new Map(notes.map((n) => [n.id, n]))
  const ids = notes.map((n) => n.id)

  const byName = multiMap(notes.map((n) => [lower(basenameOf(n.id)), n.id]))
  const byAlias = multiMap(notes.flatMap((n) => n.aliases.map((a): [string, string] => [lower(a), n.id])))
  const attachmentsByName = multiMap(manifest.attachments.map((a) => [lower(basenameOf(a)), a]))

  function resolveNote(target: string, fromId?: string): string | null {
    const t = cleanTarget(target)
    if (!t) return null
    if (t.includes('/')) return pickBest(findByPath(ids, t), fromId)
    return pickBest(byName.get(lower(t)) ?? [], fromId) ?? pickBest(byAlias.get(lower(t)) ?? [], fromId)
  }

  function resolveAttachment(target: string, fromId?: string): string | null {
    const t = target.trim().replace(/^\.?\//, '')
    if (!t) return null
    if (t.includes('/')) return pickBest(findByPath(manifest.attachments, t), fromId)
    return pickBest(attachmentsByName.get(lower(t)) ?? [], fromId)
  }

  // Backlinks: para cada nota, resolvemos seus links e invertemos a direção.
  const backlinkMap = new Map<string, Set<string>>()
  for (const note of notes) {
    for (const target of note.links) {
      const resolved = resolveNote(target, note.id)
      if (!resolved || resolved === note.id) continue
      if (!backlinkMap.has(resolved)) backlinkMap.set(resolved, new Set())
      backlinkMap.get(resolved)!.add(note.id)
    }
  }

  const tagCount = new Map<string, number>()
  for (const note of notes) for (const tag of note.tags) tagCount.set(tag, (tagCount.get(tag) ?? 0) + 1)
  const tags = [...tagCount].map(([tag, count]) => ({ tag, count })).sort((a, b) => a.tag.localeCompare(b.tag, 'pt-BR'))

  return {
    manifest,
    notes,
    byId,
    resolveNote,
    resolveAttachment,
    backlinks: (id) => [...(backlinkMap.get(id) ?? [])].map((b) => byId.get(b)!).filter(Boolean),
    tags,
  }
}
