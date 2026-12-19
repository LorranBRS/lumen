---
tags: [calculo, calculo/limites]
materia: Cálculo I
---

# Limites

O limite descreve o valor de que $f(x)$ se aproxima quando $x$ tende a $a$:

$$
\lim_{x \to a} f(x) = L
$$

## Definição formal (ε-δ)

Para todo $\varepsilon > 0$ existe $\delta > 0$ tal que

$$
0 < |x - a| < \delta \implies |f(x) - L| < \varepsilon
$$

> [!example] Exemplo
> $\displaystyle \lim_{x \to 0} \frac{\sin x}{x} = 1$ — o **limite fundamental trigonométrico**.

## Limites laterais

O limite existe se, e somente se, os limites laterais existem e são iguais:

$$
\lim_{x \to a^-} f(x) = \lim_{x \to a^+} f(x)
$$

## Próximo assunto

A [[Derivadas|derivada]] é definida como um limite. #revisar
