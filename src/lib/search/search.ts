// Busca textual nas notas, 100% no navegador (sem servidor e sem índice pré-gerado).
//
// Como as notas do projeto já estão na memória (o Lumen baixa todas ao abrir),
// basta procurar substrings no texto de cada uma. Para até alguns milhares de
// notas isso leva poucos milissegundos, então não vale a pena manter um índice
// invertido. O trabalho pesado (tirar acentos, passar para minúsculas) é feito
// uma vez só em `prepareDocs` e reaproveitado a cada tecla digitada.
//
// Sintaxe da consulta (parecida com a do Obsidian):
//   limite derivada     -> notas com AS DUAS palavras (em qualquer ordem)
//   "regra da cadeia"   -> a frase exata
//   -integral           -> notas SEM a palavra
//   tag:calculo  #calculo -> notas com a tag (inclui subtags: calculo/limites)
//   path:Eletronica     -> notas cujo caminho contém o texto
// Maiúsculas e acentos são ignorados: "calculo" encontra "Cálculo".

import type { SearchDoc } from '../vault/types.ts'

// ---------- Normalização ----------

const MARKS = /\p{M}/gu

/** Texto em minúsculas e sem acentos (usado para comparar). */
export function fold(text: string): string {
  return text.normalize('NFD').replace(MARKS, '').toLowerCase()
}

/**
 * Igual a `fold`, mas também devolve, para cada caractere do resultado, a posição
 * dele no texto original. Serve para destacar o trecho certo no texto com acentos.
 */
export function foldWithMap(text: string): { folded: string; map: number[] } {
  let folded = ''
  const map: number[] = []
  let i = 0
  for (const char of text) {
    const piece = fold(char)
    for (let k = 0; k < piece.length; k++) map.push(i)
    folded += piece
    i += char.length
  }
  map.push(text.length)
  return { folded, map }
}

// ---------- Consulta ----------

export interface SearchQuery {
  /** Palavras ou frases que precisam aparecer (já normalizadas). */
  include: string[]
  /** Palavras ou frases que NÃO podem aparecer. */
  exclude: string[]
  /** Tags exigidas / proibidas (sem "#"). */
  tags: string[]
  excludeTags: string[]
  /** Pedaços de caminho exigidos / proibidos. */
  paths: string[]
  excludePaths: string[]
}

/** true se a consulta não tem nenhum critério (nada a buscar). */
export const isEmptyQuery = (q: SearchQuery) =>
  q.include.length + q.exclude.length + q.tags.length + q.excludeTags.length + q.paths.length + q.excludePaths.length === 0

/** Lê o texto digitado e separa os critérios. */
export function parseQuery(input: string): SearchQuery {
  const q: SearchQuery = { include: [], exclude: [], tags: [], excludeTags: [], paths: [], excludePaths: [] }
  // Cada pedaço: [-][tag:|path:|#]("frase" ou palavra). Aspas sem fechar valem até o fim.
  const TOKEN = /(-?)(tag:|path:|#)?(?:"([^"]*)"?|(\S+))/gi
  for (const m of input.matchAll(TOKEN)) {
    const negate = m[1] === '-'
    const prefix = (m[2] ?? '').toLowerCase()
    const value = fold((m[3] ?? m[4] ?? '').trim())
    if (!value) continue
    if (prefix === 'tag:' || prefix === '#') (negate ? q.excludeTags : q.tags).push(value.replace(/^#/, ''))
    else if (prefix === 'path:') (negate ? q.excludePaths : q.paths).push(value)
    else (negate ? q.exclude : q.include).push(value)
  }
  return q
}

// ---------- Documentos preparados ----------

export interface PreparedDoc {
  doc: SearchDoc
  title: string
  aliases: string[]
  headings: string[]
  tags: string[]
  path: string
  /** Título, apelidos, tags e texto juntos: onde as palavras são procuradas. */
  haystack: string
  /** Só o texto (para contar ocorrências). */
  text: string
}

/** Normaliza os documentos uma vez, para as buscas seguintes serem rápidas. */
export function prepareDocs(docs: SearchDoc[]): PreparedDoc[] {
  return docs.map((doc) => {
    const title = fold(doc.title)
    const aliases = doc.aliases.map(fold)
    const tags = doc.tags.map(fold)
    const text = fold(doc.text)
    return {
      doc,
      title,
      aliases,
      headings: doc.headings.map(fold),
      tags,
      path: fold(doc.id),
      haystack: [title, ...aliases, tags.map((t) => '#' + t).join(' '), text].join('\n'),
      text,
    }
  })
}

// ---------- Busca ----------

export type Range = [start: number, end: number]

export interface Snippet {
  /** Linha da nota (encurtada se for longa). */
  text: string
  /** Trechos a destacar dentro de `text`. */
  ranges: Range[]
}

export interface SearchResult {
  id: string
  title: string
  /** Trechos a destacar no título. */
  titleRanges: Range[]
  score: number
  /** Quantas vezes os termos aparecem no texto da nota. */
  matches: number
  /** Algumas linhas com os termos, para mostrar na lista de resultados. */
  snippets: Snippet[]
}

function countOccurrences(haystack: string, needle: string, cap = Infinity): number {
  let count = 0
  for (let at = haystack.indexOf(needle); at !== -1 && count < cap; at = haystack.indexOf(needle, at + needle.length)) count++
  return count
}

/** Pontuação de um documento: título pesa mais que apelidos, que pesam mais que títulos de seção e texto. */
function scoreDoc(p: PreparedDoc, terms: string[]): number {
  let score = 0
  for (const t of terms) {
    if (p.title === t) score += 30
    else if (p.title.startsWith(t)) score += 15
    else if (p.title.includes(t)) score += 10
    if (p.aliases.some((a) => a.includes(t))) score += 6
    if (p.headings.some((h) => h.includes(t))) score += 4
    score += Math.min(countOccurrences(p.text, t, 10), 10)
  }
  return score
}

function hasTag(p: PreparedDoc, tag: string): boolean {
  return p.tags.some((t) => t === tag || t.startsWith(tag + '/'))
}

/** true se a nota atende a todos os filtros da consulta. */
function matchesDoc(p: PreparedDoc, q: SearchQuery): boolean {
  return (
    q.include.every((t) => p.haystack.includes(t)) &&
    !q.exclude.some((t) => p.haystack.includes(t)) &&
    q.tags.every((t) => hasTag(p, t)) &&
    !q.excludeTags.some((t) => hasTag(p, t)) &&
    q.paths.every((t) => p.path.includes(t)) &&
    !q.excludePaths.some((t) => p.path.includes(t))
  )
}

/** Junta trechos que se sobrepõem ou encostam, em ordem. */
function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0])
  const out: Range[] = []
  for (const r of sorted) {
    const last = out[out.length - 1]
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1])
    else out.push([r[0], r[1]])
  }
  return out
}

/**
 * Onde os termos aparecem num texto ORIGINAL (com acentos e maiúsculas).
 * Devolve posições no texto original, prontas para destacar.
 */
export function findRanges(text: string, terms: string[]): Range[] {
  if (terms.length === 0 || !text) return []
  const { folded, map } = foldWithMap(text)
  const ranges: Range[] = []
  for (const t of terms) {
    for (let at = folded.indexOf(t); at !== -1; at = folded.indexOf(t, at + t.length)) {
      ranges.push([map[at], map[at + t.length]])
    }
  }
  return mergeRanges(ranges)
}

const SNIPPET_BEFORE = 40
const SNIPPET_LENGTH = 160

/** Encurta uma linha longa em volta do primeiro destaque. */
function cutSnippet(line: string, ranges: Range[]): Snippet {
  if (line.length <= SNIPPET_LENGTH) return { text: line, ranges }
  let start = Math.max(0, ranges[0][0] - SNIPPET_BEFORE)
  // Não corta palavra ao meio: avança até o próximo espaço.
  if (start > 0) {
    const space = line.indexOf(' ', start)
    if (space !== -1 && space < ranges[0][0]) start = space + 1
  }
  const end = Math.min(line.length, start + SNIPPET_LENGTH)
  const prefix = start > 0 ? '…' : ''
  const suffix = end < line.length ? '…' : ''
  const shift = prefix.length - start
  return {
    text: prefix + line.slice(start, end) + suffix,
    ranges: ranges.filter(([s]) => s < end).map(([s, e]): Range => [s + shift, Math.min(e, end) + shift]),
  }
}

function makeSnippets(text: string, title: string, terms: string[], max: number): Snippet[] {
  if (terms.length === 0) return []
  const foldedTitle = fold(title)
  const snippets: Snippet[] = []
  for (const rawLine of text.split('\n')) {
    if (snippets.length >= max) break
    const line = rawLine.trim()
    const folded = fold(line)
    if (folded === foldedTitle) continue // o "# Título" repetido não ajuda: o título já aparece no resultado
    if (!terms.some((t) => folded.includes(t))) continue // teste rápido antes do cálculo das posições
    const ranges = findRanges(line, terms)
    if (ranges.length > 0) snippets.push(cutSnippet(line, ranges))
  }
  return snippets
}

export interface SearchOptions {
  /** Máximo de trechos por nota. Padrão: 3. */
  maxSnippets?: number
}

/** Executa a busca e devolve as notas encontradas, da mais relevante para a menos. */
export function search(docs: PreparedDoc[], query: SearchQuery, options: SearchOptions = {}): SearchResult[] {
  if (isEmptyQuery(query)) return []
  const maxSnippets = options.maxSnippets ?? 3
  const results: SearchResult[] = []
  for (const p of docs) {
    if (!matchesDoc(p, query)) continue
    results.push({
      id: p.doc.id,
      title: p.doc.title,
      titleRanges: findRanges(p.doc.title, query.include),
      score: scoreDoc(p, query.include),
      matches: query.include.reduce((sum, t) => sum + countOccurrences(p.text, t), 0),
      snippets: makeSnippets(p.doc.text, p.doc.title, query.include, maxSnippets),
    })
  }
  return results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'pt-BR'))
}

// ---------- Abrir nota rápida (por nome) ----------

export interface TitleCandidate {
  id: string
  title: string
  aliases: string[]
}

export interface TitleMatch {
  id: string
  title: string
  /** Apelido que casou com o texto (quando não foi o título). */
  alias?: string
  /** Trechos a destacar no título (ou no apelido, se houver). */
  ranges: Range[]
  score: number
}

/**
 * Nota de 0 a 100 de quanto `name` combina com `input` (já normalizado):
 * igual > começa com > uma palavra começa com > contém > letras na ordem.
 */
function nameScore(name: string, input: string): { score: number; ranges: Range[] } | null {
  const { folded, map } = foldWithMap(name)
  const span = (at: number): Range[] => [[map[at], map[at + input.length]]]
  if (folded === input) return { score: 100, ranges: span(0) }
  if (folded.startsWith(input)) return { score: 80, ranges: span(0) }
  const word = folded.search(new RegExp(`(^|[\\s/_\\-(])${input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
  if (word !== -1) {
    const at = folded.indexOf(input, word)
    return { score: 60, ranges: span(at) }
  }
  const at = folded.indexOf(input)
  if (at !== -1) return { score: 40, ranges: span(at) }
  // Letras na ordem, com buracos: "clc" encontra "Cálculo". Menos buracos = melhor.
  const ranges: Range[] = []
  let pos = 0
  let gaps = 0
  for (const char of input) {
    if (char === ' ') continue
    const found = folded.indexOf(char, pos)
    if (found === -1) return null
    if (found > pos && ranges.length > 0) gaps++
    ranges.push([map[found], map[found + 1]])
    pos = found + 1
  }
  return { score: Math.max(1, 20 - gaps * 3), ranges: mergeRanges(ranges) }
}

/** Ordena as notas pelo quanto o nome combina com o texto digitado. */
export function rankTitles(candidates: TitleCandidate[], input: string, limit = 30): TitleMatch[] {
  const q = fold(input.trim())
  if (!q) {
    return [...candidates]
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
      .slice(0, limit)
      .map((c) => ({ id: c.id, title: c.title, ranges: [], score: 0 }))
  }
  const matches: TitleMatch[] = []
  for (const c of candidates) {
    let best: TitleMatch | null = null
    const byTitle = nameScore(c.title, q)
    if (byTitle) best = { id: c.id, title: c.title, ranges: byTitle.ranges, score: byTitle.score + 1 } // +1: título ganha do apelido no empate
    for (const alias of c.aliases) {
      const byAlias = nameScore(alias, q)
      if (byAlias && (!best || byAlias.score > best.score))
        best = { id: c.id, title: c.title, alias, ranges: byAlias.ranges, score: byAlias.score }
    }
    // Também procura no caminho ("calc/lim" encontra "Calculo/Limites").
    if (!best && q.includes('/')) {
      const byPath = nameScore(c.id, q)
      if (byPath) best = { id: c.id, title: c.title, ranges: [], score: byPath.score / 2 }
    }
    if (best) matches.push(best)
  }
  return matches
    .sort((a, b) => b.score - a.score || a.title.length - b.title.length || a.title.localeCompare(b.title, 'pt-BR'))
    .slice(0, limit)
}
