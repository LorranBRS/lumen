# ◐ Lumen

**Uma alternativa ao Obsidian que roda 100% no navegador, com as suas notas guardadas no seu próprio GitHub.**

Sem instalar nada, sem VPS, sem Docker. Você entra com sua conta do GitHub, escolhe ou cria um projeto, e cada nota é um arquivo Markdown (`.md`) no seu repositório.

> 🚧 **Em desenvolvimento.** Etapa 4 de 6 concluída: login, projetos, explorador de arquivos, editor e busca. A busca semântica e o chat com as notas vêm a seguir (veja o [roteiro](#roteiro)).

## Por que Markdown?

Texto puro é leve, portável (abre no Obsidian, no VS Code, no próprio GitHub) e **gasta poucos tokens** quando você usa suas notas com uma IA. O Lumen nasce para ser um bom lugar para escrever conhecimento que humanos e IAs vão ler.

## Como funciona

```
 Site do Lumen (estático, no GitHub Pages)
   1. Entrar com token pessoal do GitHub
   2. Escolher um projeto (ou criar um novo)
   3. Navegar e organizar as notas, no estilo Obsidian
        │  API do GitHub, direto do navegador
        ▼
 Seu repositório no GitHub  ← cada nota é um arquivo .md
```

- **Não existe servidor do Lumen.** O navegador fala direto com `api.github.com`.
- **Seus projetos podem ser privados.** O Lumen lê o repositório com o seu token, então ninguém mais vê as notas.
- **Compatível com Obsidian:** `[[links]]`, frontmatter YAML, `#tags`, callouts `> [!tip]`, imagens `![[figura.png]]` e fórmulas LaTeX. Dá para abrir o mesmo repositório no Obsidian.

## Usando

1. Abra o Lumen, clique em **Entrar com GitHub** e depois em **Criar token no GitHub**. O link já vem com o escopo `repo` marcado. Escolha a validade, clique em *Generate token* e copie o código.
2. Cole o token no Lumen e clique em **Entrar**.
3. Crie um **novo projeto** (um repositório privado é criado no seu GitHub com uma nota de boas-vindas) ou **abra um repositório que você já tem**, inclusive um vault do Obsidian.

Na tela de projetos você também pode **renomear** e **duplicar** projetos.

### Organizando as notas

No explorador (barra lateral) você cria notas e pastas, e pelo botão **⋯** ou com o botão direito em um item você pode **renomear, mover, duplicar, copiar, excluir**, copiar o `[[link]]` ou abrir no GitHub. Também dá para **arrastar** arquivos e pastas para outra pasta.

- **Cada operação vira um commit** no seu repositório, com uma mensagem descritiva (ex.: `Lumen: renomeia "Limites" para "Limites e Continuidade" (atualiza links em 3 notas)`). Operações com vários arquivos entram num único commit, então nada fica pela metade.
- **Renomear ou mover atualiza os `[[links]]`** das outras notas, mantendo `#seção` e `|apelido`. Links dentro de blocos de código não são tocados.
- Clicar num link para uma nota que não existe mostra o botão **Criar**.
- Se o repositório mudou em outro lugar (ex.: você editou pelo GitHub), o Lumen recusa sobrescrever e pede para recarregar.
- Na demonstração as operações funcionam, mas ficam só na memória.

### Escrevendo

Cada nota tem dois modos: **Ler** (Markdown renderizado) e **Editar** (texto puro, com cores para títulos, `[[links]]` e `#tags`). Alterne pelo botão no topo ou com **Ctrl+E**; o Lumen lembra do último modo usado.

- **Ctrl+S** salva (um commit `Lumen: edita "Nota"`). Também salva sozinho 30 segundos depois da última alteração e ao trocar de nota.
- Enquanto não salva, o texto fica guardado como **rascunho** no navegador e uma bolinha aparece ao lado da nota no explorador. Se a aba fechar sem salvar, o rascunho volta quando você reabrir a nota.
- Se a nota mudou no GitHub enquanto você tinha um rascunho, o Lumen mostra a versão nova e pergunta se você quer **usar o rascunho** ou **descartar**. Nada é sobrescrito sem você pedir.
- Ao digitar `[[` aparecem sugestões de notas; ao digitar `#`, de tags.
- Atalhos: **Ctrl+B** negrito, **Ctrl+I** itálico, **Ctrl+F** buscar na nota, **Ctrl+Z** desfazer.

### Buscando

- **Ctrl+Shift+F** (ou a lupa na barra à esquerda) abre a busca em todas as notas. Maiúsculas e acentos não importam: `calculo` encontra "Cálculo".
- Várias palavras: a nota precisa ter todas. `"frase exata"` entre aspas, `-palavra` para excluir, `tag:calculo` (ou `#calculo`) e `path:Pasta` para filtrar.
- Cada resultado mostra os trechos com os termos destacados. Ao abrir a nota, os termos continuam destacados no texto.
- **Ctrl+O** abre uma nota pelo nome (aceita apelidos e letras soltas, como `drv` para "Derivadas"). Se a nota não existe, dá para criá-la ali mesmo.
- Tudo roda no navegador, sobre as notas já carregadas: nada é enviado a outro servidor.

O botão de tema (monitor, sol ou lua) na barra à esquerda alterna entre o tema do sistema, claro e escuro.

Quer só olhar? Use a **demonstração**, que não pede login.

### Sobre o token

- O token fica **só no seu navegador** (`localStorage` se você marcar "Lembrar neste dispositivo", senão `sessionStorage`) e é enviado **apenas** para `api.github.com`.
- Você pode revogá-lo a qualquer momento em *GitHub → Settings → Developer settings → Personal access tokens*.
- Prefere um token mais restrito? Use um *fine-grained token* com acesso a **All repositories** e as permissões **Administration: Read and write**, **Contents: Read and write** e **Metadata: Read-only**.

### Como o Lumen reconhece um projeto

Um projeto Lumen é um repositório com o tópico **`lumen-vault`** e um arquivo **`.lumen/config.json`**:

```json
{ "version": 1, "homeNote": "Bem-vindo" }
```

`homeNote` é a nota mostrada ao abrir o projeto.

## Roteiro

- [x] **1. Login e projetos**: entrar com token, listar, criar, renomear, duplicar e abrir projetos; ler notas com `[[links]]`, backlinks, tags e LaTeX.
- [x] **2. Explorador de arquivos**: nova nota e pasta, renomear (atualizando os `[[links]]`), mover, duplicar, copiar e excluir. Cada operação vira um commit.
- [x] **3. Editor Markdown**: modos leitura/edição, salvar com Ctrl+S ou automático (commit), rascunhos locais, sugestões de `[[links]]` e `#tags`.
- [x] **4. Busca textual**: busca em todas as notas (sem acento/maiúsculas, frases, exclusões, filtros de tag e pasta) com trechos destacados, e abrir nota pelo nome (Ctrl+O).
- [ ] **5. Busca semântica e chat com as notas**, com fontes citadas (LLM no navegador via WebLLM ou API própria).
- [ ] **6. Contexto compacto para IA** (economia de tokens), grafo de conexões e outros extras.

## Estrutura do código

```
.github/workflows/deploy.yml   # publica o site no GitHub Pages a cada push
src/
  lib/github/client.ts         # cliente da API do GitHub (fetch puro)
  lib/project/projects.ts      # criar, renomear, duplicar e reconhecer projetos
  lib/vault/                   # fontes de notas (GitHub/demo), parser, [[links]]
  lib/vault/operations.ts      # planeja renomear/mover/copiar/excluir (com testes)
  lib/vault/link-rewrite.ts    # reescreve [[links]] quando um arquivo muda de lugar
  lib/markdown/                # plugins de Markdown: [[links]], #tags, callouts
  lib/search/search.ts         # busca textual e por nome (com testes)
  state/                       # sessão (token), projeto aberto, tema, modo e rascunhos
  pages/                       # Página inicial, Login, Projetos, Nota, Tag...
  components/                  # layout, barra lateral, visualização, modal
  components/ui.tsx            # peças pequenas reaproveitadas (logo, cabeçalho, botões)
  components/explorer/         # explorador de arquivos, menu de contexto, diálogos
  components/editor/           # editor (CodeMirror 6), carregado só quando usado
  components/search/           # painel de busca, abrir nota rápida, destaque na nota
  demo-vault/                  # notas da demonstração
  styles/global.css            # tema claro/escuro
```

## Desenvolvimento

Requer Node.js 22.18+ (os testes rodam TypeScript direto no Node).

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # testes das operações de arquivo
npm run build     # gera o site em dist/
```

Para publicar seu próprio Lumen: faça um fork, vá em **Settings → Pages → Source: GitHub Actions**, e o workflow publica a cada push na `main`.

## Licença

[MIT](LICENSE)
