// Painel de busca da barra lateral: campo de texto + lista de notas encontradas,
// cada uma com alguns trechos onde os termos aparecem (destacados).

import { useDeferredValue, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Search, X } from 'lucide-react'
import { useVaultData } from '../../state/VaultContext.tsx'
import { searchHighlight, searchQuery } from '../../state/search.ts'
import { buildSearchDoc } from '../../lib/vault/plaintext.ts'
import { isEmptyQuery, parseQuery, prepareDocs, search, type Range } from '../../lib/search/search.ts'

/** Quantos resultados mostrar de uma vez (o resto fica para quando a busca for refinada). */
const MAX_RESULTS = 100

/** Mostra `text` com os trechos de `ranges` dentro de <mark>. */
export function Highlighted({ text, ranges }: { text: string; ranges: Range[] }) {
  const parts: ReactNode[] = []
  let pos = 0
  ranges.forEach(([start, end], i) => {
    if (start > pos) parts.push(text.slice(pos, start))
    parts.push(<mark key={i}>{text.slice(start, end)}</mark>)
    pos = end
  })
  if (pos < text.length) parts.push(text.slice(pos))
  return <>{parts}</>
}

const EXAMPLES: [string, string][] = [
  ['limite derivada', 'notas com as duas palavras'],
  ['"regra da cadeia"', 'a frase exata'],
  ['-integral', 'notas sem a palavra'],
  ['tag:calculo', 'notas com a tag (ou #calculo)'],
  ['path:Eletronica', 'notas dentro da pasta'],
]

export function SearchPanel({ focusSignal }: { focusSignal: number }) {
  const { index, contents, routes } = useVaultData()
  const query = searchQuery.use()
  // useDeferredValue: o campo responde na hora e a lista atualiza logo em seguida,
  // sem travar a digitação em projetos grandes.
  const deferred = useDeferredValue(query)
  const inputRef = useRef<HTMLInputElement>(null)

  // Ctrl+Shift+F (ou clicar no ícone) coloca o cursor no campo e seleciona o texto.
  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [focusSignal])

  // Texto das notas já sem a sintaxe Markdown e normalizado. Só refaz quando as notas mudam.
  const docs = useMemo(() => prepareDocs(index.notes.map((note) => buildSearchDoc(note, contents.get(note.file) ?? ''))), [index, contents])
  const parsed = useMemo(() => parseQuery(deferred), [deferred])
  const results = useMemo(() => search(docs, parsed), [docs, parsed])
  const total = results.reduce((sum, r) => sum + r.matches, 0)
  const stale = query !== deferred

  return (
    <div className="panel search-panel">
      <div className="panel-title">Busca</div>
      <div className="search-box">
        <Search size={15} className="faint" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => searchQuery.set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && query) {
              e.stopPropagation()
              searchQuery.set('')
            }
          }}
          placeholder="Buscar nas notas…"
          aria-label="Buscar nas notas"
          spellCheck={false}
        />
        {query && (
          <button className="icon-btn sm" onClick={() => searchQuery.set('')} title="Limpar" aria-label="Limpar busca">
            <X size={14} />
          </button>
        )}
      </div>

      {isEmptyQuery(parsed) ? (
        <div className="search-help small">
          <p className="faint">Maiúsculas e acentos não importam. Exemplos:</p>
          <ul>
            {EXAMPLES.map(([example, meaning]) => (
              <li key={example}>
                <button className="link-button" onClick={() => searchQuery.set(example)}>
                  <code>{example}</code>
                </button>
                <span className="faint"> {meaning}</span>
              </li>
            ))}
          </ul>
          <p className="faint">
            Atalhos: <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> abre a busca, <kbd>Ctrl</kbd>+<kbd>O</kbd> abre uma nota pelo nome.
          </p>
        </div>
      ) : (
        <div className={`search-results ${stale ? 'stale' : ''}`} aria-live="polite">
          <p className="search-summary faint small">
            {results.length === 0
              ? 'Nenhuma nota encontrada.'
              : `${results.length} ${results.length === 1 ? 'nota' : 'notas'}` +
                (parsed.include.length > 0 ? ` · ${total} ${total === 1 ? 'ocorrência' : 'ocorrências'}` : '')}
          </p>
          <ul>
            {results.slice(0, MAX_RESULTS).map((r) => {
              const folder = r.id.includes('/') ? r.id.slice(0, r.id.lastIndexOf('/')) : ''
              return (
                <li key={r.id}>
                  <Link
                    to={routes.note(r.id)}
                    className="search-result"
                    onClick={() => searchHighlight.set({ noteId: r.id, query: deferred })}
                  >
                    <span className="result-title">
                      <FileText size={14} className="faint" aria-hidden />
                      <span className="result-name">
                        <Highlighted text={r.title} ranges={r.titleRanges} />
                      </span>
                      {folder && <span className="result-folder faint">{folder}</span>}
                      {r.matches > 0 && <span className="count">{r.matches}</span>}
                    </span>
                    {r.snippets.map((s, i) => (
                      <span key={i} className="result-snippet">
                        <Highlighted text={s.text} ranges={s.ranges} />
                      </span>
                    ))}
                  </Link>
                </li>
              )
            })}
          </ul>
          {results.length > MAX_RESULTS && (
            <p className="faint small pad">
              Mostrando {MAX_RESULTS} de {results.length}. Refine a busca para ver as outras.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
