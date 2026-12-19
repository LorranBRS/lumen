// Captura erros de renderização de um pedaço da tela (ex.: o editor não
// conseguiu ser baixado) e mostra uma mensagem no lugar, sem derrubar o app todo.

import { Component, type ReactNode } from 'react'

interface Props {
  /** O que mostrar quando der erro. Recebe o erro. */
  fallback(error: Error): ReactNode
  children: ReactNode
}

export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    return this.state.error ? this.props.fallback(this.state.error) : this.props.children
  }
}
