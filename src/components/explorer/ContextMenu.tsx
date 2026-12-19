// Menu flutuante (clique direito ou botão "⋯") com as ações de um item.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

export interface MenuItem {
  label: string
  /** Ícone opcional à esquerda do texto. */
  icon?: ReactNode
  onSelect(): void
  danger?: boolean
  /** Linha separadora antes deste item. */
  separator?: boolean
}

export function ContextMenu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose(): void }) {
  const ref = useRef<HTMLUListElement>(null)
  const [pos, setPos] = useState({ x, y })

  // Ajusta a posição para o menu não sair da tela.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    setPos({ x: Math.min(x, window.innerWidth - width - 8), y: Math.min(y, window.innerHeight - height - 8) })
    el.querySelector('button')?.focus()
  }, [x, y])

  // Fecha ao clicar fora, apertar Esc, rolar ou redimensionar.
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      // Setas para navegar entre os itens.
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const buttons = [...(ref.current?.querySelectorAll('button') ?? [])]
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
        buttons[(i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
      }
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onClose)
    window.addEventListener('scroll', onClose, true)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('scroll', onClose, true)
    }
  }, [onClose])

  return (
    <ul ref={ref} className="context-menu" role="menu" style={{ left: pos.x, top: pos.y }}>
      {items.map((item) => (
        <li key={item.label} role="none" className={item.separator ? 'separator' : ''}>
          <button
            role="menuitem"
            className={item.danger ? 'danger' : ''}
            onClick={() => {
              onClose()
              item.onSelect()
            }}
          >
            <span className="menu-icon" aria-hidden>
              {item.icon}
            </span>
            {item.label}
          </button>
        </li>
      ))}
    </ul>
  )
}
