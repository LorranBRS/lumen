// Tipos compartilhados entre o build (Node) e o navegador.
// Pense nisso como o "protocolo" entre o plugin do Vite e a interface:
// o plugin GERA um VaultManifest, a interface CONSOME.

/** Metadados de uma nota (sem o conteúdo, que é carregado sob demanda). */
export interface NoteMeta {
  /** Caminho relativo ao vault, sem ".md". Ex.: "Calculo/Limites". É o ID da nota. */
  id: string
  /** Caminho do arquivo relativo ao vault. Ex.: "Calculo/Limites.md". */
  file: string
  /** Título exibido: frontmatter.title ou o nome do arquivo. */
  title: string
  /** Nomes alternativos (frontmatter.aliases), usados para resolver [[links]]. */
  aliases: string[]
  /** Tags do frontmatter + #tags do texto, sem o "#", em minúsculas. */
  tags: string[]
  /** Alvos brutos dos [[links]] encontrados no texto (antes de resolver). */
  links: string[]
  /** Frontmatter completo, para usos futuros (ex.: data da prova, matéria). */
  frontmatter: Record<string, unknown>
}

/**
 * Documento do índice de busca (search-index.json). Fica separado do manifesto
 * porque é bem maior (tem o texto das notas) e só é baixado quando alguém busca.
 * Na Etapa 3 o mesmo texto servirá de base para os embeddings.
 */
export interface SearchDoc {
  id: string
  title: string
  aliases: string[]
  tags: string[]
  /** Textos dos títulos de seção (## ...), que pesam mais na busca. */
  headings: string[]
  /** Conteúdo da nota em texto puro, sem a sintaxe Markdown. */
  text: string
}

/** Índice do vault inteiro, gerado no build como vault-manifest.json. */
export interface VaultManifest {
  generatedAt: string
  notes: NoteMeta[]
  /** Arquivos que não são notas (imagens, PDFs...), para resolver ![[embeds]]. */
  attachments: string[]
}
