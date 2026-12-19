// Operações do explorador de arquivos: criar, renomear, mover, copiar, duplicar, excluir.
//
// Cada função só PLANEJA: recebe o estado atual e devolve a lista de mudanças
// (FileChange[]) + a mensagem do commit. Quem executa é a fonte (source.commit).
// Separar "planejar" de "executar" deixa a lógica fácil de testar sem internet.

import type { FileChange, VaultFileEntry, VaultListing } from './sources.ts'
import type { VaultIndex } from './resolve.ts'
import { countLinkKeys, rewriteLinks } from './link-rewrite.ts'

export interface VaultSnapshot {
  listing: VaultListing
  /** Conteúdo das notas, por caminho. */
  contents: Map<string, string>
  index: VaultIndex
}

export interface OperationPlan {
  changes: FileChange[]
  message: string
  /** Caminho antigo -> novo de cada arquivo movido (para a interface acompanhar a nota aberta). */
  moved: Map<string, string>
  /** Arquivo criado, para abrir em seguida. */
  created?: string
  /** Quantas outras notas tiveram links atualizados. */
  linksUpdated: number
}

export class OperationError extends Error {}

// ---------- Nomes e caminhos ----------

const FORBIDDEN_CHARS = /[\\/:*?"<>|#^[\]]/

/** Valida um nome de nota/pasta (sem a extensão). Devolve a mensagem de erro ou null. */
export function validateName(name: string): string | null {
  const n = name.trim()
  if (!n) return 'Digite um nome.'
  if (n.startsWith('.')) return 'O nome não pode começar com ponto.'
  if (FORBIDDEN_CHARS.test(n)) return 'Não use estes caracteres: \\ / : * ? " < > | # ^ [ ]'
  if (n.length > 200) return 'Nome longo demais.'
  return null
}

export const joinPath = (folder: string, name: string) => (folder ? `${folder}/${name}` : name)
export const parentOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '')
export const baseName = (path: string) => path.split('/').pop() ?? path
export const isNotePath = (path: string) => /\.md$/i.test(path)

/** Separa "Nota.md" em ["Nota", ".md"]; pastas e arquivos sem extensão ficam com "". */
export function splitExtension(fileName: string): [string, string] {
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? [fileName.slice(0, dot), fileName.slice(dot)] : [fileName, '']
}

/** Todos os caminhos ocupados (arquivos e pastas), em minúsculas: o GitHub diferencia, mas Windows/Mac não. */
function occupied(listing: VaultListing): Set<string> {
  return new Set([...listing.files.map((f) => f.path), ...listing.folders].map((p) => p.toLowerCase()))
}

function assertFree(listing: VaultListing, path: string) {
  if (occupied(listing).has(path.toLowerCase())) throw new OperationError(`Já existe "${baseName(path)}" nesse local.`)
}

/** "Nota.md" -> "Nota 1.md", "Nota 2.md"... (o primeiro nome livre). */
export function uniquePath(listing: VaultListing, path: string): string {
  const taken = occupied(listing)
  if (!taken.has(path.toLowerCase())) return path
  const [stem, ext] = splitExtension(baseName(path))
  for (let i = 1; ; i++) {
    const candidate = joinPath(parentOf(path), `${stem} ${i}${ext}`)
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
}

/** Arquivos afetados: o próprio arquivo, ou tudo dentro da pasta (inclusive ocultos como .gitkeep). */
function filesUnder(listing: VaultListing, path: string, isFolder: boolean): VaultFileEntry[] {
  if (!isFolder) {
    const file = listing.files.find((f) => f.path === path)
    if (!file) throw new OperationError(`"${path}" não existe mais.`)
    return [file]
  }
  return listing.files.filter((f) => f.path.startsWith(path + '/'))
}

const label = (path: string) => `"${isNotePath(path) ? baseName(path).slice(0, -3) : baseName(path)}"`

// ---------- Criar ----------

export function planCreateNote(snap: VaultSnapshot, folder: string, name: string): OperationPlan {
  const error = validateName(name)
  if (error) throw new OperationError(error)
  const path = joinPath(folder, `${name.trim()}.md`)
  assertFree(snap.listing, path)
  return {
    changes: [{ kind: 'write', path, content: '' }],
    message: `Lumen: cria nota ${label(path)}`,
    moved: new Map(),
    created: path,
    linksUpdated: 0,
  }
}

export function planCreateFolder(snap: VaultSnapshot, parent: string, name: string): OperationPlan {
  const error = validateName(name)
  if (error) throw new OperationError(error)
  const path = joinPath(parent, name.trim())
  assertFree(snap.listing, path)
  // O Git não guarda pastas vazias; um arquivo oculto ".gitkeep" mantém a pasta existindo.
  return {
    changes: [{ kind: 'write', path: `${path}/.gitkeep`, content: '' }],
    message: `Lumen: cria pasta "${baseName(path)}"`,
    moved: new Map(),
    linksUpdated: 0,
  }
}

// ---------- Editar ----------

/**
 * Grava o novo texto de uma nota. Se o texto não mudou, o plano vem sem mudanças
 * (quem chama pode pular o commit).
 */
export function planEditNote(snap: VaultSnapshot, path: string, content: string): OperationPlan {
  if (!snap.listing.files.some((f) => f.path === path)) throw new OperationError(`"${path}" não existe mais.`)
  const unchanged = snap.contents.get(path) === content
  return {
    changes: unchanged ? [] : [{ kind: 'write', path, content }],
    message: `Lumen: edita ${label(path)}`,
    moved: new Map(),
    linksUpdated: 0,
  }
}

// ---------- Renomear / mover ----------

/**
 * Move (ou renomeia, que é mover dentro da mesma pasta) um arquivo ou pasta de `from` para `to`,
 * atualizando os [[links]] de todas as notas que apontavam para o que mudou.
 */
export function planMove(snap: VaultSnapshot, from: string, to: string, isFolder: boolean): OperationPlan {
  if (from === to) throw new OperationError('O destino é igual à origem.')
  if (isFolder && (to + '/').startsWith(from + '/')) throw new OperationError('Não dá para mover uma pasta para dentro dela mesma.')
  // Permite mudar só maiúsculas/minúsculas ("nota" -> "Nota").
  if (from.toLowerCase() !== to.toLowerCase()) assertFree(snap.listing, to)

  const files = filesUnder(snap.listing, from, isFolder)
  const mapping = new Map(files.map((f) => [f.path, isFolder ? to + f.path.slice(from.length) : to]))

  const allPathsAfter = snap.listing.files.map((f) => mapping.get(f.path) ?? f.path)
  const ctx = {
    index: snap.index,
    mapping,
    keyCountBefore: countLinkKeys(snap.listing.files.map((f) => f.path)),
    keyCountAfter: countLinkKeys(allPathsAfter),
  }

  // Notas cujo conteúdo muda por causa dos links (caminho FINAL -> conteúdo novo).
  const rewritten = new Map<string, string>()
  for (const note of snap.index.notes) {
    const raw = snap.contents.get(note.file)
    if (raw === undefined) continue
    const updated = rewriteLinks(raw, note.id, ctx)
    if (updated !== raw) rewritten.set(mapping.get(note.file) ?? note.file, updated)
  }

  const changes: FileChange[] = []
  for (const file of files) {
    const target = mapping.get(file.path)!
    const newContent = rewritten.get(target)
    changes.push(
      newContent !== undefined ? { kind: 'write', path: target, content: newContent } : { kind: 'copy', path: target, from: file },
    )
    changes.push({ kind: 'delete', path: file.path })
  }
  const movedTargets = new Set(mapping.values())
  let linksUpdated = 0
  for (const [path, content] of rewritten) {
    if (movedTargets.has(path)) continue
    changes.push({ kind: 'write', path, content })
    linksUpdated++
  }

  const sameFolder = parentOf(from) === parentOf(to)
  const verb = sameFolder ? `renomeia ${label(from)} para ${label(to)}` : `move ${label(from)} para "${parentOf(to) || '/'}"`
  const suffix = linksUpdated ? ` (atualiza links em ${linksUpdated} ${linksUpdated === 1 ? 'nota' : 'notas'})` : ''
  return { changes, message: `Lumen: ${verb}${suffix}`, moved: mapping, linksUpdated }
}

// ---------- Copiar / duplicar ----------

/** Copia um arquivo ou pasta para `to` (os links da cópia ficam como estão). */
export function planCopy(snap: VaultSnapshot, from: string, to: string, isFolder: boolean): OperationPlan {
  if (isFolder && (to + '/').startsWith(from + '/')) throw new OperationError('Não dá para copiar uma pasta para dentro dela mesma.')
  assertFree(snap.listing, to)
  const files = filesUnder(snap.listing, from, isFolder)
  const changes: FileChange[] = files.map((f) => ({ kind: 'copy', path: isFolder ? to + f.path.slice(from.length) : to, from: f }))
  return {
    changes,
    message: `Lumen: copia ${label(from)} para ${label(to)}`,
    moved: new Map(),
    created: isFolder ? undefined : to,
    linksUpdated: 0,
  }
}

/** Duplica ao lado do original: "Nota.md" -> "Nota 1.md". */
export function planDuplicate(snap: VaultSnapshot, path: string, isFolder: boolean): OperationPlan {
  return planCopy(snap, path, uniquePath(snap.listing, path), isFolder)
}

// ---------- Excluir ----------

export function planDelete(snap: VaultSnapshot, path: string, isFolder: boolean): OperationPlan {
  const files = filesUnder(snap.listing, path, isFolder)
  if (files.length === 0) throw new OperationError('Nada para excluir.')
  return {
    changes: files.map((f) => ({ kind: 'delete', path: f.path })),
    message: `Lumen: exclui ${isFolder ? 'pasta' : ''} ${label(path)}`.replace('  ', ' '),
    moved: new Map(),
    linksUpdated: 0,
  }
}
