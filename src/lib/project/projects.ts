// Regras de "projeto Lumen" (= um repositório GitHub usado como vault).
//
// Como o Lumen reconhece um projeto seu:
//  - o repositório tem o tópico "lumen-vault" (aparece na página do repo no GitHub);
//  - e um arquivo .lumen/config.json com as preferências do vault.

import type { GitHubClient, GitHubRepo } from '../github/client.ts'

export const LUMEN_TOPIC = 'lumen-vault'
export const CONFIG_PATH = '.lumen/config.json'

export interface ProjectConfig {
  version: 1
  /** Nota mostrada ao abrir o projeto. */
  homeNote: string
}

export const DEFAULT_CONFIG: ProjectConfig = { version: 1, homeNote: 'Bem-vindo' }

export const isLumenProject = (repo: GitHubRepo) => repo.topics?.includes(LUMEN_TOPIC) ?? false

/**
 * Converte um nome livre num nome válido de repositório GitHub:
 * "Anotações de Cálculo" -> "Anotacoes-de-Calculo"
 */
export function toRepoName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // remove acentos
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9._-]/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 100)
}

export function validateRepoName(name: string): string | null {
  if (!name) return 'Dê um nome ao projeto.'
  if (name === '.' || name === '..') return 'Nome inválido.'
  if (!/^[A-Za-z0-9._-]+$/.test(name)) return 'Use só letras, números, ".", "-" e "_".'
  return null
}

const WELCOME_NOTE = `---
tags: [lumen]
---

Este é o seu novo vault **Lumen**. Cada nota é um arquivo Markdown (\`.md\`) guardado no seu repositório do GitHub.

> [!tip] Como funciona
> - Links entre notas: \`[[Nome da nota]]\`
> - Tags: \`#estudo\` ou no frontmatter
> - Fórmulas: \`$E = mc^2$\`

Você também pode editar estas notas pelo próprio GitHub ou abrindo o repositório no Obsidian.
`

/** Cria um repositório novo já preparado como projeto Lumen. */
export async function createProject(
  gh: GitHubClient,
  input: { name: string; description: string; private: boolean },
): Promise<GitHubRepo> {
  const repo = await gh.createRepo({
    name: input.name,
    description: input.description || 'Vault de notas Lumen',
    private: input.private,
  })
  const owner = repo.owner.login
  // O primeiro arquivo cria o primeiro commit (o repositório nasce vazio).
  await gh.putTextFile(owner, repo.name, 'Bem-vindo.md', WELCOME_NOTE, 'Lumen: cria nota de boas-vindas')
  await gh.putTextFile(owner, repo.name, CONFIG_PATH, JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n', 'Lumen: configuração do vault')
  await gh.replaceTopics(owner, repo.name, [LUMEN_TOPIC])
  return { ...repo, topics: [LUMEN_TOPIC] }
}

/** Marca um repositório existente como projeto Lumen (adiciona o tópico, mantendo os outros). */
export async function markAsProject(gh: GitHubClient, repo: GitHubRepo): Promise<GitHubRepo> {
  const topics = [...new Set([...(repo.topics ?? []), LUMEN_TOPIC])]
  await gh.replaceTopics(repo.owner.login, repo.name, topics)
  return { ...repo, topics }
}

export async function renameProject(gh: GitHubClient, repo: GitHubRepo, newName: string): Promise<GitHubRepo> {
  const updated = await gh.updateRepo(repo.owner.login, repo.name, { name: newName })
  return { ...updated, topics: repo.topics }
}

/**
 * Duplica um projeto: o GitHub copia todos os arquivos para um repositório novo.
 * Para isso o original precisa estar marcado como "template" (exigência do GitHub).
 * A cópia acontece em segundo plano no GitHub e pode levar alguns segundos.
 */
export async function duplicateProject(
  gh: GitHubClient,
  repo: GitHubRepo,
  input: { owner: string; name: string; private: boolean },
): Promise<GitHubRepo> {
  if (!repo.is_template) await gh.updateRepo(repo.owner.login, repo.name, { is_template: true })
  const copy = await gh.generateFromTemplate(repo.owner.login, repo.name, {
    owner: input.owner,
    name: input.name,
    private: input.private,
    description: repo.description ?? undefined,
  })
  await gh.replaceTopics(copy.owner.login, copy.name, [LUMEN_TOPIC])
  return { ...copy, topics: [LUMEN_TOPIC] }
}
