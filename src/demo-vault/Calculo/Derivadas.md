---
tags: [calculo]
materia: Cálculo I
---

# Derivadas

A derivada mede a taxa de variação instantânea. É definida a partir de um [[Limites|limite]]:

$$
f'(x) = \lim_{h \to 0} \frac{f(x+h) - f(x)}{h}
$$

## Regras básicas

| Função | Derivada |
| --- | --- |
| $c$ | $0$ |
| $x^n$ | $n\,x^{n-1}$ |
| $\sin x$ | $\cos x$ |
| $e^x$ | $e^x$ |

> [!warning] Cuidado
> Regra da cadeia: $(f \circ g)'(x) = f'(g(x))\cdot g'(x)$. Esquecer o $g'(x)$ é o erro mais comum.

## Aplicação em circuitos

Em um capacitor, a corrente é a derivada da tensão: $i(t) = C\,\dfrac{dv}{dt}$. Compare com a [[Lei de Ohm]], que é algébrica.
