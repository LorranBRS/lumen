import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Configuração do Vite (o "compilador + servidor de desenvolvimento" do frontend).
export default defineConfig({
  // base './' = todos os caminhos do site ficam RELATIVOS.
  // Assim o mesmo build funciona em https://usuario.github.io/qualquer-nome-de-repo/
  // sem configurar nada. Isso só é possível porque usamos HashRouter
  // (as rotas ficam depois do '#', então o caminho real nunca muda).
  base: './',
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Separa as bibliotecas grandes (Markdown, KaTeX) do código do Lumen:
        // quando só o Lumen muda, o navegador reaproveita o cache das bibliotecas.
        manualChunks(id: string) {
          if (/node_modules[\\/](katex|micromark|mdast|hast|remark|rehype|unified|react-markdown)/.test(id)) return 'markdown'
          // O editor fica num pacote próprio, baixado só quando alguém abre o modo edição.
          if (/node_modules[\\/](@codemirror|@lezer|@marijn|crelt|style-mod|w3c-keyname)/.test(id)) return 'editor'
          if (id.includes('node_modules')) return 'vendor'
        },
      },
    },
  },
})
