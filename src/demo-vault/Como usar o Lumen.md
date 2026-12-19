---
tags: [lumen, guia]
aliases: [Guia, Sintaxe]
---

# Sintaxe suportada

## Links entre notas

| Você escreve | Resultado |
| --- | --- |
| `[[Limites]]` | [[Limites]] |
| `[[Limites\|apelido]]` | [[Limites\|apelido]] |
| `[[Derivadas#Regras básicas]]` | [[Derivadas#Regras básicas]] |
| `[[Nota que não existe]]` | [[Nota que não existe]] |

Links para notas que ainda não existem aparecem tracejados, como no Obsidian.

## Tags

Use tags no frontmatter (`tags: [calculo]`) ou no texto, assim: #revisar. Tags aninhadas também funcionam: #calculo/limites.

## Fórmulas (LaTeX)

Inline: $E = mc^2$. Em bloco:

$$
\int_a^b f(x)\,dx = F(b) - F(a)
$$

## Callouts

> [!note] Nota
> Bloco de destaque padrão.

> [!warning] Cai na prova!
> Use `> [!tipo] Título` para criar callouts: `note`, `tip`, `warning`, `danger`, `example`, `question`, `quote`.

## Imagens

Imagens dentro do vault são embutidas com `![[arquivo.svg]]`:

![[divisor-de-tensao.svg|320]]

## Listas de tarefas

- [x] Montar o vault
- [ ] Revisar [[Limites]]
- [ ] Fazer exercícios de [[Derivadas]]

## Código

```c
// Tags e [[links]] dentro de código são ignorados: #isto-nao-e-tag
int main(void) { return 0; }
```
