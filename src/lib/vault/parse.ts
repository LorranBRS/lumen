// Parser de notas no formato do Obsidian.
// Funções PURAS (sem DOM e sem APIs do Node): rodam tanto no build quanto no navegador.

import { parse as parseYaml } from 'yaml'
import type { NoteMeta } from './types.ts'

/**
 * [[alvo]], [[alvo|apelido]], [[alvo#seção]] e ![[embed]].
 * Grupo 1 = "!" (se for embed); grupo 2 = conteúdo entre os colchetes.
 */
export const WIKILINK_RE = /(!?)\[\[([^[\]\n]+?)\]\]/g

/**
 * #tag no texto. Precisa estar no início ou depois de espaço/parêntese
 * (assim "url#ancora" não vira tag) e ter pelo menos um caractere não numérico
 * (no Obsidian "#123" não é tag). \p{L} aceita letras acentuadas.
 */
export const TAG_RE = /(^|[\s(])#([\p{L}\p{N}_\-/]*[\p{L}_\-/][\p{L}\p{N}_\-/]*)/gu

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

/** Separa o bloco YAML do topo (frontmatter) do corpo da nota. */
export function splitFrontmatter(raw: string): { data: Record<string, unknown>; body: string } {
  const text = raw.replace(/^﻿/, '') // remove BOM, comum em arquivos salvos no Windows
  const match = FRONTMATTER_RE.exec(text)
  if (!match) return { data: {}, body: text }

  let data: Record<string, unknown> = {}
  try {
    const parsed = parseYaml(match[1])
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      data = parsed as Record<string, unknown>
    }
  } catch {
    // YAML inválido: ignoramos o frontmatter em vez de quebrar o site inteiro.
  }
  return { data, body: text.slice(match[0].length) }
}

export interface WikiLink {
  /** Nome/caminho da nota ou arquivo. Ex.: "Limites" ou "Calculo/Limites". */
  target: string
  /** Seção ou bloco depois do "#". Ex.: "Definição" ou "^abc123". */
  heading: string | null
  /** Texto depois do "|". */
  alias: string | null
  /** true para ![[...]] */
  embed: boolean
}

/** Interpreta o conteúdo de dentro de [[...]]. */
export function parseWikiLinkInner(inner: string, embed = false): WikiLink {
  // Em tabelas o Obsidian escreve [[nota\|apelido]]; tratamos "\|" como "|".
  const cleaned = inner.replace(/\\\|/g, '|')
  const pipe = cleaned.indexOf('|')
  const left = pipe >= 0 ? cleaned.slice(0, pipe) : cleaned
  const alias = pipe >= 0 ? cleaned.slice(pipe + 1).trim() || null : null
  const hash = left.indexOf('#')
  const target = (hash >= 0 ? left.slice(0, hash) : left).trim()
  const heading = hash >= 0 ? left.slice(hash + 1).trim() || null : null
  return { target, heading, alias, embed }
}

/**
 * Remove blocos de código e código inline, para não achar links/tags
 * "falsos" dentro de exemplos de código.
 */
function stripCode(body: string): string {
  return body
    .replace(/(^|\n)(```|~~~)[\s\S]*?(\n\2|$)/g, '\n')
    .replace(/`[^`\n]*`/g, '')
}

export function extractWikiLinks(body: string): WikiLink[] {
  const result: WikiLink[] = []
  for (const m of stripCode(body).matchAll(WIKILINK_RE)) {
    const link = parseWikiLinkInner(m[2], m[1] === '!')
    if (link.target) result.push(link)
  }
  return result
}

export function normalizeTag(tag: string): string {
  return tag.trim().replace(/^#/, '').toLowerCase()
}

/** Tags do texto (#tag). */
export function extractInlineTags(body: string): string[] {
  const tags: string[] = []
  // Títulos markdown ("# Título") têm espaço depois do "#", então não casam com TAG_RE.
  for (const m of stripCode(body).matchAll(TAG_RE)) tags.push(normalizeTag(m[2]))
  return tags
}

/** Converte um campo do frontmatter que pode ser lista ou string ("a, b" / "a b") em lista. */
function toStringList(value: unknown, separator: RegExp): string[] {
  if (Array.isArray(value)) return value.filter((v) => v != null).map((v) => String(v).trim()).filter(Boolean)
  if (typeof value === 'string') return value.split(separator).map((v) => v.trim()).filter(Boolean)
  return []
}

/**
 * Lê uma nota e devolve seus metadados.
 * @param file caminho relativo ao vault, com "/" (ex.: "Calculo/Limites.md")
 * @param raw conteúdo bruto do arquivo
 */
export function parseNote(file: string, raw: string): NoteMeta {
  const { data, body } = splitFrontmatter(raw)
  const id = file.replace(/\.md$/i, '')
  const basename = id.split('/').pop() ?? id

  const frontmatterTags = [
    ...toStringList(data.tags, /[,\s]+/),
    ...toStringList(data.tag, /[,\s]+/),
  ].map(normalizeTag)

  const tags = [...new Set([...frontmatterTags, ...extractInlineTags(body)])].filter(Boolean).sort()
  const links = [...new Set(extractWikiLinks(body).map((l) => l.target))]
  const aliases = [...toStringList(data.aliases, /,/), ...toStringList(data.alias, /,/)]
  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : basename

  return { id, file, title, aliases, tags, links, frontmatter: data }
}
