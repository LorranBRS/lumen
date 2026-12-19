// Editor de Markdown baseado no CodeMirror 6 (o mesmo motor usado pelo Obsidian).
//
// Este arquivo é carregado sob demanda (React.lazy): quem só lê notas não baixa
// o editor. Recursos:
//  - realce de Markdown (títulos maiores, negrito, código, citações...)
//  - [[links]] e #tags destacados, com sugestões enquanto você digita
//  - listas continuam sozinhas ao apertar Enter
//  - atalhos: Ctrl+S salva, Ctrl+B negrito, Ctrl+I itálico, Ctrl+F busca, Ctrl+Z desfaz

import { useEffect, useRef } from 'react'
import { EditorSelection, EditorState, type Extension } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  drawSelection,
  dropCursor,
  keymap,
  placeholder,
  type Command,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { tags as t } from '@lezer/highlight'
import type { MarkdownConfig } from '@lezer/markdown'

export interface LinkTarget {
  /** Texto que vai dentro de [[ ]] (nome curto, ou caminho se houver nomes repetidos). */
  link: string
  /** Pasta, mostrada ao lado da sugestão. */
  folder: string
}

export interface MarkdownEditorProps {
  initialText: string
  onChange(text: string): void
  onSave(): void
  /** Notas e tags do projeto, para as sugestões. É função para sempre pegar a lista atual. */
  suggestions(): { notes: LinkTarget[]; tags: string[] }
  autoFocus?: boolean
}

// ---------- Aparência ----------

/** Cores do realce, usando as variáveis do tema (funciona no claro e no escuro). */
const highlightStyle = HighlightStyle.define([
  { tag: t.heading1, fontSize: '1.6em', fontWeight: '750', letterSpacing: '-0.02em' },
  { tag: t.heading2, fontSize: '1.35em', fontWeight: '700' },
  { tag: t.heading3, fontSize: '1.15em', fontWeight: '650' },
  { tag: [t.heading4, t.heading5, t.heading6], fontWeight: '650' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: [t.link, t.url], color: 'var(--accent-text)' },
  { tag: t.monospace, fontFamily: 'var(--font-mono)', fontSize: '0.9em', color: 'var(--text)' },
  { tag: t.quote, color: 'var(--text-muted)' },
  // Marcas de sintaxe (#, **, `, >, -) ficam discretas.
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: 'var(--text-faint)' },
  { tag: t.list, color: 'var(--text)' },
])

/** Textos do CodeMirror (painel Ctrl+F) em português. */
const phrases = EditorState.phrases.of({
  Find: 'Buscar',
  Replace: 'Substituir',
  next: 'próximo',
  previous: 'anterior',
  all: 'todos',
  'match case': 'maiúsculas',
  regexp: 'regex',
  'by word': 'palavra inteira',
  replace: 'substituir',
  'replace all': 'substituir todos',
  close: 'fechar',
  'current match': 'ocorrência atual',
  'on line': 'na linha',
  'replaced match on line $': 'substituído na linha $',
  'replaced $ matches': '$ ocorrências substituídas',
  'Go to line': 'Ir para a linha',
  go: 'ir',
})

const theme = EditorView.theme({
  '&': { color: 'var(--text)', backgroundColor: 'transparent', fontSize: '1.04rem' },
  '&.cm-focused': { outline: 'none' },
  // A rolagem é a da página (o editor cresce com o texto).
  '.cm-scroller': { overflow: 'visible', fontFamily: 'var(--font-ui)', lineHeight: '1.75' },
  '.cm-content': { padding: '0 0 30vh', caretColor: 'var(--accent)' },
  '.cm-line': { padding: '0' },
  '.cm-cursor, .cm-dropCursor': { borderLeft: '2px solid var(--accent)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'color-mix(in srgb, var(--accent) 28%, transparent) !important',
  },
  '.cm-selectionMatch': { backgroundColor: 'color-mix(in srgb, var(--accent) 14%, transparent)' },
  '.cm-placeholder': { color: 'var(--text-faint)' },
  '.cm-wikilink': { color: 'var(--accent-text)' },
  '.cm-hashtag': { color: 'var(--accent-text)', backgroundColor: 'var(--accent-soft)', borderRadius: '4px', padding: '0 2px' },
  // Lista de sugestões
  '.cm-tooltip': {
    border: '1px solid var(--border)',
    borderRadius: '8px',
    backgroundColor: 'var(--bg-elevated)',
    boxShadow: 'var(--shadow-lg)',
    overflow: 'hidden',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-ui)', maxHeight: '16em', padding: '4px' },
  '.cm-tooltip-autocomplete > ul > li': { padding: '4px 8px !important', borderRadius: '5px', lineHeight: '1.5' },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'var(--bg-active)', color: 'var(--accent-text)' },
  '.cm-completionDetail': { marginLeft: '10px', color: 'var(--text-faint)', fontStyle: 'normal', fontSize: '0.85em' },
  '.cm-completionIcon': { display: 'none' },
  // Painel de busca (Ctrl+F)
  '.cm-panels': { backgroundColor: 'var(--bg-side)', color: 'var(--text)', borderColor: 'var(--border)' },
  '.cm-panels-top': { position: 'sticky', top: 'var(--header-height)', borderBottom: '1px solid var(--border)' },
  '.cm-search': { fontFamily: 'var(--font-ui)', fontSize: '0.88rem', padding: '8px' },
  '.cm-search input, .cm-search button': { height: '30px', borderRadius: '6px', font: 'inherit' },
  '.cm-search input[type=checkbox]': { height: 'auto' },
  '.cm-textfield': { width: 'auto', border: '1px solid var(--border-strong)', backgroundColor: 'var(--bg-input)', color: 'var(--text)' },
  '.cm-button': {
    backgroundImage: 'none',
    backgroundColor: 'var(--bg-elevated)',
    border: '1px solid var(--border-strong)',
    color: 'var(--text)',
  },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb, var(--warning) 30%, transparent)' },
  '.cm-searchMatch-selected': { backgroundColor: 'color-mix(in srgb, var(--warning) 55%, transparent)' },
})

/**
 * Frontmatter YAML no começo da nota (entre linhas "---"). Sem isto, o Markdown padrão
 * leria "tags: x" seguido de "---" como um título. Fica em cor discreta.
 */
const frontmatter: MarkdownConfig = {
  defineNodes: [{ name: 'Frontmatter', block: true, style: t.meta }],
  parseBlock: [
    {
      name: 'Frontmatter',
      before: 'HorizontalRule',
      parse(cx, line) {
        if (cx.lineStart !== 0 || !/^---\s*$/.test(line.text)) return false
        const start = cx.lineStart
        let end = start + line.text.length
        while (cx.nextLine()) {
          end = cx.lineStart + line.text.length
          if (/^(---|\.\.\.)\s*$/.test(line.text)) {
            cx.nextLine()
            break
          }
        }
        cx.addElement(cx.elt('Frontmatter', start, end))
        return true
      },
    },
  ],
}

/** Destaca [[links]] e #tags (o Markdown padrão não conhece essas sintaxes do Obsidian). */
function obsidianSyntax(): Extension {
  const decorator = new MatchDecorator({
    regexp: /!?\[\[[^\]\n]+\]\]|(?<=^|\s)#[\p{L}\p{N}_/-]*[\p{L}_/-][\p{L}\p{N}_/-]*/gu,
    decoration: (match) => Decoration.mark({ class: match[0].includes('[[') ? 'cm-wikilink' : 'cm-hashtag' }),
  })
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = decorator.createDeco(view)
      }
      update(update: ViewUpdate) {
        this.decorations = decorator.updateDeco(update, this.decorations)
      }
    },
    { decorations: (plugin) => plugin.decorations },
  )
}

// ---------- Sugestões ----------

function completionsFrom(getSuggestions: MarkdownEditorProps['suggestions']) {
  return (context: CompletionContext): CompletionResult | null => {
    // [[nome… → sugere notas
    const link = context.matchBefore(/\[\[[^\][|#\n]*/)
    if (link) {
      const options: Completion[] = getSuggestions().notes.map((note) => ({
        label: note.link,
        detail: note.folder,
        // Se o "]]" já está logo depois do cursor (o editor fecha colchetes sozinho), só pula ele.
        apply: (view, completion, from, to) => {
          const closed = view.state.sliceDoc(to, to + 2) === ']]'
          const insert = completion.label + (closed ? '' : ']]')
          view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + completion.label.length + 2 } })
        },
      }))
      return { from: link.from + 2, options, validFor: /^[^\][|#\n]*$/ }
    }
    // #tag… → sugere tags existentes
    const tag = context.matchBefore(/(?:^|\s)#[\p{L}\p{N}_/-]*/u)
    if (tag) {
      const from = tag.from + tag.text.indexOf('#') + 1
      if (from === context.pos && !context.explicit) return null // só "#": pode ser um título
      return { from, options: getSuggestions().tags.map((name) => ({ label: name })), validFor: /^[\p{L}\p{N}_/-]*$/u }
    }
    return null
  }
}

// ---------- Comandos ----------

/** Envolve a seleção com um marcador (ex.: ** para negrito). Sem seleção, deixa o cursor no meio. */
const wrapWith =
  (marker: string): Command =>
  (view) => {
    view.dispatch(
      view.state.changeByRange((range) => ({
        changes: [
          { from: range.from, insert: marker },
          { from: range.to, insert: marker },
        ],
        range: EditorSelection.range(range.from + marker.length, range.to + marker.length),
      })),
    )
    return true
  }

// ---------- Componente ----------

export default function MarkdownEditor({ initialText, onChange, onSave, suggestions, autoFocus }: MarkdownEditorProps) {
  const host = useRef<HTMLDivElement>(null)
  // As funções mudam a cada renderização; o editor (criado uma vez) chama sempre a mais nova.
  const callbacks = useRef({ onChange, onSave, suggestions })
  callbacks.current = { onChange, onSave, suggestions }

  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: initialText,
        extensions: [
          history(),
          drawSelection(),
          dropCursor(),
          indentOnInput(),
          closeBrackets(),
          highlightSelectionMatches(),
          search({ top: true }),
          phrases,
          EditorView.lineWrapping,
          EditorState.allowMultipleSelections.of(true),
          markdown({ base: markdownLanguage, extensions: [frontmatter] }), // inclui tabelas, tarefas e ~~riscado~~ (GFM)
          syntaxHighlighting(highlightStyle),
          obsidianSyntax(),
          theme,
          placeholder('Comece a escrever… Use [[ para criar links entre notas.'),
          autocompletion({ override: [completionsFrom(() => callbacks.current.suggestions())], icons: false }),
          keymap.of([
            {
              key: 'Mod-s',
              preventDefault: true,
              run: () => {
                callbacks.current.onSave()
                return true
              },
            },
            { key: 'Mod-b', run: wrapWith('**') },
            { key: 'Mod-i', run: wrapWith('*') },
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...defaultKeymap,
            indentWithTab,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) callbacks.current.onChange(update.state.doc.toString())
          }),
          EditorView.contentAttributes.of({ 'aria-label': 'Texto da nota', spellcheck: 'true', autocorrect: 'on' }),
        ],
      }),
    })
    if (autoFocus) view.focus()
    return () => view.destroy()
    // O editor é criado uma única vez; para trocar o texto, quem usa troca a `key` do componente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={host} className="markdown-editor" />
}
