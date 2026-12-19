// Testes das operações do explorador. Rode com: npm test
// (usa o executor de testes nativo do Node, sem bibliotecas extras)

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseNote } from './parse.ts'
import { buildVaultIndex } from './resolve.ts'
import * as ops from './operations.ts'
import type { FileChange } from './sources.ts'

/** Monta um estado de vault a partir de {caminho: conteúdo}. */
function snapshot(files: Record<string, string>): ops.VaultSnapshot {
  const paths = Object.keys(files)
  const folders = new Set<string>()
  for (const p of paths) {
    const parts = p.split('/')
    for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join('/'))
  }
  const visibleNotes = paths.filter((p) => p.endsWith('.md') && !p.split('/').some((s) => s.startsWith('.')))
  return {
    listing: { files: paths.map((p) => ({ path: p, sha: 'sha:' + p })), folders: [...folders], truncated: false },
    contents: new Map(visibleNotes.map((p) => [p, files[p]])),
    index: buildVaultIndex({
      generatedAt: '',
      notes: visibleNotes.map((p) => parseNote(p, files[p])),
      attachments: paths.filter((p) => !p.endsWith('.md')),
    }),
  }
}

const writes = (plan: ops.OperationPlan) =>
  Object.fromEntries(
    plan.changes.filter((c): c is Extract<FileChange, { kind: 'write' }> => c.kind === 'write').map((c) => [c.path, c.content]),
  )
const summary = (plan: ops.OperationPlan) => plan.changes.map((c) => `${c.kind}:${c.path}`).sort()

const BASE = {
  'Calculo/Limites.md': '---\naliases: [Lim]\n---\nVer [[Derivadas]].',
  'Calculo/Derivadas.md':
    'Base: [[Limites]], [[Limites#Definição|def]], [[Lim]], [[Calculo/Limites]].\n```\n[[Limites]]\n```\n`[[Limites]]`\n| a | [[Limites\\|x]] |',
  'Home.md': 'Ir: [[Limites]] e ![[img/foto.png|100]]',
  'img/foto.png': '',
  'Vazia/.gitkeep': '',
}

test('renomear nota atualiza links por nome e por caminho, mas não alias nem código', () => {
  const plan = ops.planMove(snapshot(BASE), 'Calculo/Limites.md', 'Calculo/Limites e Continuidade.md', false)
  const w = writes(plan)
  assert.equal(
    w['Calculo/Derivadas.md'],
    'Base: [[Limites e Continuidade]], [[Limites e Continuidade#Definição|def]], [[Lim]], [[Calculo/Limites e Continuidade]].\n```\n[[Limites]]\n```\n`[[Limites]]`\n| a | [[Limites e Continuidade\\|x]] |',
  )
  assert.equal(w['Home.md'], 'Ir: [[Limites e Continuidade]] e ![[img/foto.png|100]]')
  assert.deepEqual(summary(plan), [
    'copy:Calculo/Limites e Continuidade.md',
    'delete:Calculo/Limites.md',
    'write:Calculo/Derivadas.md',
    'write:Home.md',
  ])
  assert.equal(plan.linksUpdated, 2)
})

test('mover pasta leva todos os arquivos e só reescreve links com caminho', () => {
  const plan = ops.planMove(snapshot(BASE), 'Calculo', 'Matematica/Calculo', true)
  const w = writes(plan)
  assert.ok(w['Matematica/Calculo/Derivadas.md'].includes('[[Matematica/Calculo/Limites]]'))
  assert.ok(w['Matematica/Calculo/Derivadas.md'].startsWith('Base: [[Limites]]'))
  assert.equal(w['Home.md'], undefined)
})

test('quando um nome curto passa a ser ambíguo, o link vira caminho completo', () => {
  const plan = ops.planMove(snapshot({ ...BASE, 'Outra/Rascunho.md': 'x' }), 'Outra/Rascunho.md', 'Outra/Limites.md', false)
  assert.equal(writes(plan)['Home.md'], 'Ir: [[Calculo/Limites]] e ![[img/foto.png|100]]')
})

test('renomear anexo atualiza o embed', () => {
  const plan = ops.planMove(snapshot(BASE), 'img/foto.png', 'img/circuito.png', false)
  assert.equal(writes(plan)['Home.md'], 'Ir: [[Limites]] e ![[img/circuito.png|100]]')
})

test('criar, duplicar, copiar e excluir', () => {
  const s = snapshot(BASE)
  assert.deepEqual(summary(ops.planCreateNote(s, 'Calculo', 'Integrais')), ['write:Calculo/Integrais.md'])
  assert.deepEqual(summary(ops.planCreateFolder(s, '', 'Fisica')), ['write:Fisica/.gitkeep'])
  assert.deepEqual(summary(ops.planDuplicate(s, 'Home.md', false)), ['copy:Home 1.md'])
  assert.deepEqual(summary(ops.planDuplicate(s, 'Calculo', true)), ['copy:Calculo 1/Derivadas.md', 'copy:Calculo 1/Limites.md'])
  assert.deepEqual(summary(ops.planCopy(s, 'Home.md', 'Vazia/Home.md', false)), ['copy:Vazia/Home.md'])
  assert.deepEqual(summary(ops.planDelete(s, 'Vazia', true)), ['delete:Vazia/.gitkeep'])
})

test('validações', () => {
  const s = snapshot(BASE)
  assert.throws(() => ops.planCreateNote(s, 'Calculo', 'limites'), /Já existe/)
  assert.throws(() => ops.planCreateNote(s, '', 'a/b'), /Não use/)
  assert.throws(() => ops.planCreateNote(s, '', '  '), /Digite/)
  assert.throws(() => ops.planMove(s, 'Calculo', 'Calculo/Sub', true), /dentro dela mesma/)
  assert.equal(ops.planMove(s, 'Home.md', 'home.md', false).changes.length, 2, 'mudar só maiúsculas é permitido')
})

test('editar nota: grava o texto novo e ignora quando nada mudou', () => {
  const snap = snapshot({ 'Nota.md': 'antes' })
  const plan = ops.planEditNote(snap, 'Nota.md', 'depois')
  assert.deepEqual(writes(plan), { 'Nota.md': 'depois' })
  assert.equal(plan.message, 'Lumen: edita "Nota"')
  assert.deepEqual(ops.planEditNote(snap, 'Nota.md', 'antes').changes, [])
  assert.throws(() => ops.planEditNote(snap, 'Sumiu.md', 'x'), ops.OperationError)
})
