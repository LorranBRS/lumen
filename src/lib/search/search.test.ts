// Testes da busca textual. Rodar com: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findRanges, fold, foldWithMap, parseQuery, prepareDocs, rankTitles, search } from './search.ts'
import type { SearchDoc } from '../vault/types.ts'

const doc = (id: string, text: string, extra: Partial<SearchDoc> = {}): SearchDoc => ({
  id,
  title: id.split('/').pop()!,
  aliases: [],
  tags: [],
  headings: [],
  text,
  ...extra,
})

const docs = prepareDocs([
  doc('Calculo/Limites', 'O limite descreve o valor de f(x).\nLimites laterais existem.', {
    tags: ['calculo/limites'],
    headings: ['Limites laterais'],
  }),
  doc('Calculo/Derivadas', 'A derivada é definida a partir de um limite.\nRegra da cadeia: derive por fora.', {
    tags: ['calculo'],
    aliases: ['Derivada'],
  }),
  doc('Eletronica/Lei de Ohm', 'V = R · I. Útil para resistores.', { tags: ['eletronica'] }),
])

const ids = (q: string) => search(docs, parseQuery(q)).map((r) => r.id)

test('normalização: ignora maiúsculas e acentos e guarda as posições originais', () => {
  assert.equal(fold('Cálculo ÚTIL'), 'calculo util')
  const { folded, map } = foldWithMap('Aé')
  assert.equal(folded, 'ae')
  assert.deepEqual(map, [0, 1, 2])
  assert.deepEqual(findRanges('Útil e útil', ['util']), [
    [0, 4],
    [7, 11],
  ])
})

test('consulta: palavras, frases, exclusões, tags e caminhos', () => {
  assert.deepEqual(parseQuery('Limite "regra da Cadeia" -integral tag:Cálculo #ohm path:Eletrônica -path:x -tag:y'), {
    include: ['limite', 'regra da cadeia'],
    exclude: ['integral'],
    tags: ['calculo', 'ohm'],
    excludeTags: ['y'],
    paths: ['eletronica'],
    excludePaths: ['x'],
  })
  assert.deepEqual(parseQuery('"sem fechar').include, ['sem fechar'])
})

test('busca: todas as palavras precisam aparecer, sem acento', () => {
  assert.deepEqual(ids('limite'), ['Calculo/Limites', 'Calculo/Derivadas']) // título vem antes
  assert.deepEqual(ids('limite derivada'), ['Calculo/Derivadas'])
  assert.deepEqual(ids('UTIL'), ['Eletronica/Lei de Ohm'])
  assert.deepEqual(ids('"regra da cadeia"'), ['Calculo/Derivadas'])
  assert.deepEqual(ids('"cadeia regra"'), [])
  assert.deepEqual(ids('limite -derivada'), ['Calculo/Limites'])
  assert.deepEqual(ids(''), [])
})

test('busca: filtros de tag (com subtags) e de caminho', () => {
  assert.deepEqual(ids('tag:calculo').sort(), ['Calculo/Derivadas', 'Calculo/Limites'])
  assert.deepEqual(ids('#calculo/limites'), ['Calculo/Limites'])
  assert.deepEqual(ids('path:eletronica'), ['Eletronica/Lei de Ohm'])
  assert.deepEqual(ids('limite -tag:calculo/limites'), ['Calculo/Derivadas'])
})

test('busca: trechos destacam o termo no texto original', () => {
  const [r] = search(docs, parseQuery('util'))
  assert.equal(r.snippets.length, 1)
  const s = r.snippets[0]
  assert.equal(s.text.slice(s.ranges[0][0], s.ranges[0][1]), 'Útil')
  assert.equal(r.matches, 1)

  // Linha longa: corta em volta do termo e ajusta as posições.
  const long = prepareDocs([doc('Longa', 'palavra '.repeat(40) + 'ALVO no fim ' + 'resto '.repeat(40))])
  const [hit] = search(long, parseQuery('alvo'))
  const cut = hit.snippets[0]
  assert.ok(cut.text.startsWith('…') && cut.text.endsWith('…'))
  assert.equal(cut.text.slice(cut.ranges[0][0], cut.ranges[0][1]), 'ALVO')
})

test('abrir nota rápida: ordena por nome, aceita apelidos e letras na ordem', () => {
  const candidates = [
    { id: 'Calculo/Limites', title: 'Limites', aliases: [] },
    { id: 'Calculo/Derivadas', title: 'Derivadas', aliases: ['Taxa de variação'] },
    { id: 'Bem-vindo', title: 'Bem-vindo', aliases: [] },
  ]
  assert.deepEqual(
    rankTitles(candidates, '').map((m) => m.title),
    ['Bem-vindo', 'Derivadas', 'Limites'],
  )
  assert.equal(rankTitles(candidates, 'lim')[0].id, 'Calculo/Limites')
  const byAlias = rankTitles(candidates, 'variacao')[0]
  assert.equal(byAlias.alias, 'Taxa de variação')
  assert.equal(rankTitles(candidates, 'drv')[0].id, 'Calculo/Derivadas')
  assert.equal(rankTitles(candidates, 'xyz').length, 0)
  assert.equal(rankTitles(candidates, 'calculo/lim')[0].id, 'Calculo/Limites')
})

test('texto puro: links com apelido e tabelas viram texto legível', async () => {
  const { markdownToPlainText } = await import('../vault/plaintext.ts')
  assert.equal(markdownToPlainText('Veja o [[Limites|limite]].').text, 'Veja o limite.')
  assert.equal(markdownToPlainText('| [[Limites\\|apelido]] | b |').text.trim(), 'apelido b')
})
